//! Secret redaction for command output (mise `redactions` parity).
//!
//! A manifest may declare name globs whose variable VALUES must never appear
//! in surfaced output (hook/task/launch streams, GUI panels):
//!
//! ```toml
//! redactions = ["*_TOKEN", "SECRET_*", "PASSWORD"]
//! ```
//!
//! Patterns match variable NAMES (case-sensitive, `*` wildcards); the
//! collected VALUES are then masked wherever they occur in captured output.
//! Redactions do not execute anything and are therefore NOT part of the
//! manifest security hash (same rationale as `[alias]`).

/// Replacement marker for masked values.
pub const REDACTED_MARKER: &str = "[redacted]";

/// Simple `*` glob match on a variable name (no `?`/classes — mirrors mise's
/// redaction keys). An empty pattern matches nothing.
pub fn pattern_matches(pattern: &str, key: &str) -> bool {
    if pattern.is_empty() {
        return false;
    }
    glob_match(pattern.as_bytes(), key.as_bytes())
}

/// Backtracking `*`-glob matcher (var names are short, recursion is cheap).
fn glob_match(pattern: &[u8], key: &[u8]) -> bool {
    match pattern.first() {
        None => key.is_empty(),
        Some(b'*') => (0..=key.len()).any(|skip| glob_match(&pattern[1..], &key[skip..])),
        Some(ch) => key.first() == Some(ch) && glob_match(&pattern[1..], &key[1..]),
    }
}

/// Masks the values of redacted variables in captured output.
#[derive(Debug, Clone, Default)]
pub struct Redactor {
    /// The secret values to scrub, longest first so overlapping values mask
    /// their longest form.
    values: Vec<String>,
}

impl Redactor {
    /// Build a redactor from name globs and `(name, value)` pairs. Values
    /// shorter than 3 characters are skipped — masking one- or two-character
    /// fragments would shred unrelated output.
    pub fn new<'a>(
        patterns: &[String],
        env_pairs: impl IntoIterator<Item = (&'a str, &'a str)>,
    ) -> Self {
        let mut values: Vec<String> = Vec::new();
        if patterns.is_empty() {
            return Redactor { values };
        }
        for (key, value) in env_pairs {
            if value.len() < 3 {
                continue;
            }
            if patterns.iter().any(|pattern| pattern_matches(pattern, key))
                && !values.iter().any(|existing| existing == value)
            {
                values.push(value.to_string());
            }
        }
        values.sort_by_key(|value| std::cmp::Reverse(value.len()));
        Redactor { values }
    }

    pub fn is_empty(&self) -> bool {
        self.values.is_empty()
    }

    /// Replace every occurrence of a secret value with [`REDACTED_MARKER`].
    pub fn mask(&self, text: &str) -> String {
        let mut out = text.to_string();
        for value in &self.values {
            if out.contains(value.as_str()) {
                out = out.replace(value.as_str(), REDACTED_MARKER);
            }
        }
        out
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn glob_semantics() {
        assert!(pattern_matches("PASSWORD", "PASSWORD"));
        assert!(!pattern_matches("PASSWORD", "MY_PASSWORD"));
        assert!(pattern_matches("*_TOKEN", "API_TOKEN"));
        assert!(!pattern_matches("*_TOKEN", "TOKEN_VALUE"));
        assert!(pattern_matches("SECRET_*", "SECRET_KEY"));
        assert!(!pattern_matches("SECRET_*", "MY_SECRET_KEY"));
        assert!(pattern_matches("*SECRET*", "MY_SECRET_KEY"));
        assert!(pattern_matches("*", "ANYTHING"));
        assert!(!pattern_matches("", "ANYTHING"));
        assert!(pattern_matches("A*B*C", "AxxBxxC"));
        assert!(!pattern_matches("A*B*C", "AxxBxx"));
        // Backtracking: the tail segment may match a LATER occurrence.
        assert!(pattern_matches("*ABC", "xABCyABC"));
        assert!(!pattern_matches("*ABC", "xABCy"));
    }

    #[test]
    fn masks_matching_values_only() {
        let patterns = vec!["*_TOKEN".to_string(), "SECRET_*".to_string()];
        let redactor = Redactor::new(
            &patterns,
            [
                ("API_TOKEN", "tok-12345"),
                ("SECRET_KEY", "s3cr3t-value"),
                ("PLAIN", "visible"),
                ("SHORT_TOKEN", "ab"), // too short — never masked
            ],
        );
        let masked = redactor.mask("token=tok-12345 key=s3cr3t-value plain=visible ab");
        assert_eq!(
            masked,
            format!(
                "token={m} key={m} plain=visible ab",
                m = REDACTED_MARKER
            )
        );
    }

    #[test]
    fn longest_value_masks_first() {
        let patterns = vec!["*".to_string()];
        let redactor = Redactor::new(&patterns, [("A", "abc"), ("B", "abcdef")]);
        assert_eq!(redactor.mask("abcdef"), REDACTED_MARKER);
    }

    #[test]
    fn empty_patterns_mask_nothing() {
        let redactor = Redactor::new(&[], [("API_TOKEN", "tok-12345")]);
        assert!(redactor.is_empty());
        assert_eq!(redactor.mask("tok-12345"), "tok-12345");
    }
}
