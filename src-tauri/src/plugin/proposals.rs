//! Stable / Proposed API tiering for host functions (VS Code `enabledApiProposals`
//! style).
//!
//! A host function may be marked `stability: "proposed"` in
//! `plugin-sdk-ts/host-contract.json` and grouped under a named *proposal*. A
//! plugin must opt into that proposal via `plugin.enabled_api_proposals` before
//! it may call the function; otherwise the host rejects the call.
//!
//! `PROPOSED_API` is the Rust source of truth for which functions are proposed,
//! kept in parity with the contract by `scripts/check-contract-lib.mjs`. It is
//! intentionally EMPTY until an experimental host API ships — the tier is ready
//! infrastructure, exercised by the unit tests below and the contract validator.
//! New experimental APIs land here as `proposed` first, then graduate to stable.

/// `(host_fn_name, proposal_name)` pairs. `cognia_experimental_ping` is the
/// initial member: it exercises the proposed-tier enforcement + contract parity
/// end-to-end. New experimental APIs land here as `proposed` first.
pub const PROPOSED_API: &[(&str, &str)] = &[("cognia_experimental_ping", "experimental-ping")];

/// The proposal a function belongs to, if it is proposed.
pub fn proposal_for(fn_name: &str) -> Option<&'static str> {
    PROPOSED_API
        .iter()
        .find(|(name, _)| *name == fn_name)
        .map(|(_, proposal)| *proposal)
}

/// All distinct proposal names, sorted.
pub fn known_proposals() -> Vec<&'static str> {
    let mut names: Vec<&'static str> = PROPOSED_API.iter().map(|(_, p)| *p).collect();
    names.sort_unstable();
    names.dedup();
    names
}

/// Whether a plugin's opt-in list enables `proposal`.
pub fn is_opted_in(enabled_proposals: &[String], proposal: &str) -> bool {
    enabled_proposals.iter().any(|p| p == proposal)
}

/// Gate a host-function call: `Ok` if the function is not proposed, or the plugin
/// opted into its proposal; otherwise an error message describing the required
/// opt-in. Callers pass the current plugin's `enabled_api_proposals`.
pub fn enforce(enabled_proposals: &[String], fn_name: &str) -> Result<(), String> {
    match proposal_for(fn_name) {
        None => Ok(()),
        Some(proposal) if is_opted_in(enabled_proposals, proposal) => Ok(()),
        Some(proposal) => Err(format!(
            "host function '{}' requires opting into the '{}' API proposal (add it to plugin.enabled_api_proposals)",
            fn_name, proposal
        )),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn non_proposed_function_always_allowed() {
        // A non-proposed function passes regardless of opt-in.
        assert!(enforce(&[], "cognia_config_get").is_ok());
        assert!(enforce(&["some-proposal".to_string()], "cognia_config_get").is_ok());
        assert_eq!(proposal_for("cognia_config_get"), None);
    }

    #[test]
    fn proposed_function_requires_opt_in() {
        assert_eq!(
            proposal_for("cognia_experimental_ping"),
            Some("experimental-ping")
        );
        // Not opted in → rejected.
        assert!(enforce(&[], "cognia_experimental_ping").is_err());
        assert!(enforce(&["other".to_string()], "cognia_experimental_ping").is_err());
        // Opted in → allowed.
        assert!(enforce(&["experimental-ping".to_string()], "cognia_experimental_ping").is_ok());
        assert_eq!(known_proposals(), vec!["experimental-ping"]);
    }

    #[test]
    fn opt_in_logic() {
        let enabled = vec!["experimental-x".to_string(), "experimental-y".to_string()];
        assert!(is_opted_in(&enabled, "experimental-x"));
        assert!(!is_opted_in(&enabled, "experimental-z"));
        assert!(!is_opted_in(&[], "experimental-x"));
    }

    #[test]
    fn proposed_api_table_is_internally_consistent() {
        // Every proposed entry must name a non-empty function and proposal, and no
        // function may be listed twice.
        let mut seen = std::collections::HashSet::new();
        for (fn_name, proposal) in PROPOSED_API {
            assert!(!fn_name.is_empty() && !proposal.is_empty());
            assert!(seen.insert(*fn_name), "duplicate proposed function {}", fn_name);
        }
    }
}
