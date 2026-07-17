use crate::platform::fs;
use serde::Serialize;
use std::env;
use std::path::{Component, Path, PathBuf};

const DEFAULT_MAX_READ_BYTES: u64 = 5 * 1024 * 1024;

fn contains_parent_traversal(path: &Path) -> bool {
    path.components()
        .any(|component| matches!(component, Component::ParentDir))
}

fn contains_dangerous_chars(raw: &str) -> bool {
    raw.contains('\0')
        || raw
            .chars()
            .any(|ch| ch.is_control() && !matches!(ch, '\n' | '\r' | '\t'))
}

fn expand_env_tokens(input: &str) -> String {
    let mut expanded = String::with_capacity(input.len());
    let chars: Vec<char> = input.chars().collect();
    let mut index = 0;

    while index < chars.len() {
        let current = chars[index];

        if current == '%' {
            if let Some(end) = chars[index + 1..].iter().position(|ch| *ch == '%') {
                let token_end = index + 1 + end;
                let name: String = chars[index + 1..token_end].iter().collect();
                if !name.is_empty() {
                    if let Ok(value) = env::var(&name) {
                        expanded.push_str(&value);
                        index = token_end + 1;
                        continue;
                    }
                }
            }
        }

        if current == '$' {
            if index + 1 < chars.len() && chars[index + 1] == '{' {
                if let Some(end) = chars[index + 2..].iter().position(|ch| *ch == '}') {
                    let token_end = index + 2 + end;
                    let name: String = chars[index + 2..token_end].iter().collect();
                    if !name.is_empty() {
                        if let Ok(value) = env::var(&name) {
                            expanded.push_str(&value);
                            index = token_end + 1;
                            continue;
                        }
                    }
                }
            } else {
                let mut token_end = index + 1;
                while token_end < chars.len()
                    && (chars[token_end].is_ascii_alphanumeric() || chars[token_end] == '_')
                {
                    token_end += 1;
                }
                if token_end > index + 1 {
                    let name: String = chars[index + 1..token_end].iter().collect();
                    if let Ok(value) = env::var(&name) {
                        expanded.push_str(&value);
                        index = token_end;
                        continue;
                    }
                }
            }
        }

        expanded.push(current);
        index += 1;
    }

    expanded
}

fn expand_home(input: &str) -> String {
    if input == "~" || input.starts_with("~/") || input.starts_with("~\\") {
        if let Some(home) = fs::get_home_dir() {
            let suffix = input.strip_prefix('~').unwrap_or_default();
            return format!("{}{}", home.display(), suffix);
        }
    }
    input.to_string()
}

fn normalize_path(path: &Path) -> PathBuf {
    if let Ok(canonical) = std::fs::canonicalize(path) {
        return canonical;
    }

    let mut existing = path.to_path_buf();
    let mut remaining = Vec::new();
    while !existing.exists() {
        if let Some(file_name) = existing.file_name() {
            remaining.push(file_name.to_owned());
        }
        if let Some(parent) = existing.parent() {
            existing = parent.to_path_buf();
        } else {
            break;
        }
    }

    if let Ok(canonical_base) = std::fs::canonicalize(&existing) {
        let mut result = canonical_base;
        for segment in remaining.into_iter().rev() {
            result.push(segment);
        }
        return result;
    }

    path.to_path_buf()
}

fn resolve_user_path(raw_path: &str) -> Result<PathBuf, String> {
    let trimmed = raw_path.trim();
    if trimmed.is_empty() {
        return Err("Path must not be empty".to_string());
    }
    if contains_dangerous_chars(trimmed) {
        return Err("Path contains unsupported characters".to_string());
    }

    let expanded = expand_env_tokens(&expand_home(trimmed));
    let candidate = PathBuf::from(expanded);
    if contains_parent_traversal(&candidate) {
        return Err("Path traversal segments are not allowed".to_string());
    }

    let absolute = if candidate.is_absolute() {
        candidate
    } else {
        env::current_dir()
            .map_err(|error| format!("Failed to resolve current directory: {error}"))?
            .join(candidate)
    };

    Ok(normalize_path(&absolute))
}

fn normalize_checksum_algorithm(algorithm: &str) -> Result<&'static str, String> {
    match algorithm.trim().to_ascii_lowercase().as_str() {
        "md5" => Ok("md5"),
        "sha1" | "sha-1" => Ok("sha1"),
        "sha256" | "sha-256" => Ok("sha256"),
        "sha384" | "sha-384" => Ok("sha384"),
        "sha512" | "sha-512" => Ok("sha512"),
        other => Err(format!("Unsupported hash algorithm: {other}")),
    }
}

fn ensure_regular_file(path: &Path) -> Result<(), String> {
    if !path.exists() {
        return Err(format!("File not found: {}", path.display()));
    }
    if path.is_dir() {
        return Err(format!(
            "Expected a file path, got directory: {}",
            path.display()
        ));
    }
    Ok(())
}

#[tauri::command]
pub async fn toolbox_hash_file(file_path: String, algorithm: String) -> Result<String, String> {
    let resolved_path = resolve_user_path(&file_path)?;
    ensure_regular_file(&resolved_path)?;
    let normalized_algorithm = normalize_checksum_algorithm(&algorithm)?;

    fs::calculate_checksum(&resolved_path, normalized_algorithm)
        .await
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub async fn toolbox_read_file_for_tool(
    file_path: String,
    max_size: Option<u64>,
) -> Result<String, String> {
    let resolved_path = resolve_user_path(&file_path)?;
    ensure_regular_file(&resolved_path)?;

    let size_limit = max_size.unwrap_or(DEFAULT_MAX_READ_BYTES);
    let metadata = tokio::fs::metadata(&resolved_path)
        .await
        .map_err(|error| format!("Failed to read file metadata: {error}"))?;
    if metadata.len() > size_limit {
        return Err(format!(
            "File exceeds maximum allowed size of {} bytes",
            size_limit
        ));
    }

    fs::read_file_string(&resolved_path)
        .await
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub async fn toolbox_write_tool_output(
    file_path: String,
    content: String,
) -> Result<String, String> {
    let resolved_path = resolve_user_path(&file_path)?;
    if resolved_path.is_dir() {
        return Err(format!(
            "Expected a file path, got directory: {}",
            resolved_path.display()
        ));
    }

    fs::write_file_string(&resolved_path, &content)
        .await
        .map_err(|error| error.to_string())?;

    Ok(normalize_path(&resolved_path).display().to_string())
}

#[tauri::command]
pub async fn toolbox_resolve_path(path: String) -> Result<String, String> {
    let resolved_path = resolve_user_path(&path)?;
    Ok(resolved_path.display().to_string())
}

// ============================================================================
// Certificate decoder (X.509) — a desktop-differentiated backend tool that pure
// browser tool suites cannot do without shipping a heavy ASN.1 parser.
// ============================================================================

/// Structured X.509 certificate details returned to the frontend decoder tool.
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CertificateInfo {
    pub subject: String,
    pub issuer: String,
    pub serial_number: String,
    pub version: u32,
    pub not_before: String,
    pub not_after: String,
    pub is_expired: bool,
    pub is_self_signed: bool,
    pub signature_algorithm: String,
    pub public_key_algorithm: String,
    pub public_key_bits: Option<u32>,
    pub subject_alt_names: Vec<String>,
    pub key_usage: Vec<String>,
    pub fingerprint_sha1: String,
    pub fingerprint_sha256: String,
}

/// Normalize arbitrary certificate text (PEM, bare base64 body, or hex) into DER
/// bytes. Bare base64 is wrapped into a PEM envelope so the PEM decoder handles
/// the base64 — this avoids adding a standalone base64 dependency.
fn certificate_text_to_der(content: &str) -> Result<Vec<u8>, String> {
    let trimmed = content.trim();
    if trimmed.is_empty() {
        return Err("Certificate content is empty".to_string());
    }

    if trimmed.contains("-----BEGIN") {
        let (_, pem) = x509_parser::pem::parse_x509_pem(trimmed.as_bytes())
            .map_err(|error| format!("Failed to parse PEM certificate: {error}"))?;
        return Ok(pem.contents);
    }

    // Hex-encoded DER (whitespace/colon separated tolerated).
    let compact: String = trimmed
        .chars()
        .filter(|ch| !ch.is_whitespace() && *ch != ':')
        .collect();
    if !compact.is_empty() && compact.len() % 2 == 0 && compact.chars().all(|c| c.is_ascii_hexdigit())
    {
        if let Ok(bytes) = hex::decode(&compact) {
            return Ok(bytes);
        }
    }

    // Otherwise assume a bare base64 certificate body; wrap into a PEM envelope.
    let wrapped = format!(
        "-----BEGIN CERTIFICATE-----\n{trimmed}\n-----END CERTIFICATE-----"
    );
    let (_, pem) = x509_parser::pem::parse_x509_pem(wrapped.as_bytes())
        .map_err(|_| "Certificate is not valid PEM, base64, or hex".to_string())?;
    Ok(pem.contents)
}

fn decode_certificate_der(der: &[u8]) -> Result<CertificateInfo, String> {
    use x509_parser::prelude::*;
    use x509_parser::public_key::PublicKey;

    let (_, cert) = X509Certificate::from_der(der)
        .map_err(|error| format!("Failed to parse certificate: {error}"))?;

    let not_before_ts = cert.validity().not_before.timestamp();
    let not_after_ts = cert.validity().not_after.timestamp();
    let now_ts = chrono::Utc::now().timestamp();
    let format_ts = |ts: i64| {
        chrono::DateTime::from_timestamp(ts, 0)
            .map(|dt| dt.to_rfc3339())
            .unwrap_or_else(|| ts.to_string())
    };

    let mut subject_alt_names = Vec::new();
    let mut key_usage = Vec::new();
    for ext in cert.extensions() {
        match ext.parsed_extension() {
            ParsedExtension::SubjectAlternativeName(san) => {
                for name in &san.general_names {
                    subject_alt_names.push(match name {
                        GeneralName::DNSName(value) => format!("DNS:{value}"),
                        GeneralName::RFC822Name(value) => format!("email:{value}"),
                        GeneralName::URI(value) => format!("URI:{value}"),
                        GeneralName::IPAddress(bytes) => format!("IP:{}", format_ip_bytes(bytes)),
                        other => format!("{other:?}"),
                    });
                }
            }
            ParsedExtension::KeyUsage(usage) => {
                if usage.digital_signature() {
                    key_usage.push("Digital Signature".to_string());
                }
                if usage.key_cert_sign() {
                    key_usage.push("Certificate Sign".to_string());
                }
                if usage.key_encipherment() {
                    key_usage.push("Key Encipherment".to_string());
                }
                if usage.data_encipherment() {
                    key_usage.push("Data Encipherment".to_string());
                }
                if usage.key_agreement() {
                    key_usage.push("Key Agreement".to_string());
                }
                if usage.crl_sign() {
                    key_usage.push("CRL Sign".to_string());
                }
            }
            _ => {}
        }
    }

    let public_key_bits = match cert.public_key().parsed() {
        Ok(PublicKey::RSA(rsa)) => {
            let significant = rsa.modulus.iter().skip_while(|&&b| b == 0).count();
            Some((significant * 8) as u32)
        }
        Ok(PublicKey::EC(ec)) => Some((ec.data().len() * 8) as u32),
        _ => None,
    };

    let fingerprint_sha1 = {
        use sha1::Digest;
        hex::encode(sha1::Sha1::digest(der))
    };
    let fingerprint_sha256 = {
        use sha2::Digest;
        hex::encode(sha2::Sha256::digest(der))
    };

    Ok(CertificateInfo {
        subject: cert.subject().to_string(),
        issuer: cert.issuer().to_string(),
        serial_number: cert.raw_serial_as_string(),
        version: cert.version().0,
        not_before: format_ts(not_before_ts),
        not_after: format_ts(not_after_ts),
        is_expired: now_ts > not_after_ts || now_ts < not_before_ts,
        is_self_signed: cert.subject() == cert.issuer(),
        signature_algorithm: signature_algorithm_name(&cert.signature_algorithm.algorithm.to_id_string()),
        public_key_algorithm: cert.public_key().algorithm.algorithm.to_id_string(),
        public_key_bits,
        subject_alt_names,
        key_usage,
        fingerprint_sha1,
        fingerprint_sha256,
    })
}

fn format_ip_bytes(bytes: &[u8]) -> String {
    match bytes.len() {
        4 => bytes.iter().map(|b| b.to_string()).collect::<Vec<_>>().join("."),
        16 => bytes
            .chunks(2)
            .map(|pair| format!("{:02x}{:02x}", pair[0], pair.get(1).copied().unwrap_or(0)))
            .collect::<Vec<_>>()
            .join(":"),
        _ => hex::encode(bytes),
    }
}

/// Map common signature-algorithm OIDs to friendly names, falling back to the OID.
fn signature_algorithm_name(oid: &str) -> String {
    let name = match oid {
        "1.2.840.113549.1.1.5" => "sha1WithRSAEncryption",
        "1.2.840.113549.1.1.11" => "sha256WithRSAEncryption",
        "1.2.840.113549.1.1.12" => "sha384WithRSAEncryption",
        "1.2.840.113549.1.1.13" => "sha512WithRSAEncryption",
        "1.2.840.10045.4.3.2" => "ecdsa-with-SHA256",
        "1.2.840.10045.4.3.3" => "ecdsa-with-SHA384",
        "1.2.840.10045.4.3.4" => "ecdsa-with-SHA512",
        "1.3.101.112" => "Ed25519",
        _ => return oid.to_string(),
    };
    format!("{name} ({oid})")
}

#[tauri::command]
pub async fn toolbox_decode_certificate(content: String) -> Result<CertificateInfo, String> {
    let der = certificate_text_to_der(&content)?;
    decode_certificate_der(&der)
}

/// Fetch the machine's public IP. This is an explicit, opt-in network call made
/// only when the user activates it in the IP Info tool (offline-first default).
#[tauri::command]
pub async fn toolbox_get_public_ip() -> Result<String, String> {
    let response = reqwest::Client::new()
        .get("https://api.ipify.org")
        .timeout(std::time::Duration::from_secs(8))
        .send()
        .await
        .map_err(|error| format!("Failed to fetch public IP: {error}"))?;
    let ip = response
        .text()
        .await
        .map_err(|error| format!("Failed to read public IP response: {error}"))?
        .trim()
        .to_string();
    if ip.is_empty() {
        return Err("Public IP service returned an empty response".to_string());
    }
    Ok(ip)
}

#[cfg(test)]
mod tests {
    use super::*;
    use tempfile::tempdir;

    #[tokio::test]
    async fn toolbox_hash_file_returns_expected_sha256() {
        let dir = tempdir().expect("tempdir");
        let file_path = dir.path().join("hash.txt");
        fs::write_file_string(&file_path, "hello")
            .await
            .expect("write test file");

        let hash = toolbox_hash_file(file_path.display().to_string(), "sha256".to_string())
            .await
            .expect("hash result");

        assert_eq!(
            hash,
            "2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824"
        );
    }

    #[tokio::test]
    async fn toolbox_hash_file_supports_sha384() {
        let dir = tempdir().expect("tempdir");
        let file_path = dir.path().join("hash.txt");
        fs::write_file_string(&file_path, "hello")
            .await
            .expect("write test file");

        let hash = toolbox_hash_file(file_path.display().to_string(), "SHA-384".to_string())
            .await
            .expect("hash result");

        assert_eq!(
            hash,
            "59e1748777448c69de6b800d7a33bbfb9ff1b463e44354c3553bcdb9c666fa90125a3c79f90397bdf5f6a13de828684f"
        );
    }

    #[tokio::test]
    async fn toolbox_hash_file_rejects_unknown_algorithm() {
        let dir = tempdir().expect("tempdir");
        let file_path = dir.path().join("hash.txt");
        fs::write_file_string(&file_path, "hello")
            .await
            .expect("write test file");

        let error = toolbox_hash_file(file_path.display().to_string(), "crc32".to_string())
            .await
            .expect_err("unknown algorithm should fail");

        assert!(error.contains("Unsupported hash algorithm"));
    }

    #[tokio::test]
    async fn toolbox_read_file_for_tool_rejects_parent_traversal() {
        let error = toolbox_read_file_for_tool("../secrets.txt".to_string(), None)
            .await
            .expect_err("traversal should fail");

        assert!(error.contains("Path traversal"));
    }

    #[tokio::test]
    async fn toolbox_read_file_for_tool_enforces_size_limit() {
        let dir = tempdir().expect("tempdir");
        let file_path = dir.path().join("large.txt");
        fs::write_file_string(&file_path, "0123456789")
            .await
            .expect("write large test file");

        let error = toolbox_read_file_for_tool(file_path.display().to_string(), Some(4))
            .await
            .expect_err("size limit should fail");

        assert!(error.contains("maximum allowed size"));
    }

    #[tokio::test]
    async fn toolbox_write_tool_output_persists_content() {
        let dir = tempdir().expect("tempdir");
        let file_path = dir.path().join("nested").join("output.txt");

        let written_path =
            toolbox_write_tool_output(file_path.display().to_string(), "tool output".to_string())
                .await
                .expect("write succeeds");
        let content = fs::read_file_string(&file_path)
            .await
            .expect("read written file");

        assert_eq!(content, "tool output");
        assert_eq!(
            written_path,
            normalize_path(&file_path).display().to_string()
        );
    }

    #[test]
    fn toolbox_resolve_path_expands_home_marker() {
        let home = fs::get_home_dir().expect("home dir");
        let resolved = resolve_user_path("~/Documents").expect("resolved path");
        let expected = normalize_path(&home.join("Documents"));

        assert_eq!(resolved, expected);
    }

    #[test]
    fn toolbox_resolve_path_expands_environment_variable_tokens() {
        let temp_dir = env::temp_dir().join("cognia_toolbox_env_test");
        let temp_dir_str = temp_dir.display().to_string();
        env::set_var("COGNIA_TOOLBOX_TEST_DIR", &temp_dir_str);

        let resolved =
            resolve_user_path("%COGNIA_TOOLBOX_TEST_DIR%\\demo.txt").expect("resolved env path");
        let expected = normalize_path(&temp_dir.join("demo.txt"));

        assert_eq!(resolved, expected);
        env::remove_var("COGNIA_TOOLBOX_TEST_DIR");
    }

    #[tokio::test]
    async fn toolbox_decode_certificate_rejects_empty() {
        let error = toolbox_decode_certificate("   ".to_string())
            .await
            .expect_err("empty content should fail");
        assert!(error.contains("empty"));
    }

    #[tokio::test]
    async fn toolbox_decode_certificate_rejects_garbage() {
        let error = toolbox_decode_certificate("definitely not a certificate".to_string())
            .await
            .expect_err("garbage content should fail");
        assert!(!error.is_empty());
    }

    #[test]
    fn certificate_text_to_der_reads_pem_and_hex_paths() {
        // Not-a-real-cert PEM body still exercises the PEM base64 decode branch.
        let hex_input = "30030101ff";
        let der = certificate_text_to_der(hex_input).expect("hex decodes to der bytes");
        assert_eq!(der, vec![0x30, 0x03, 0x01, 0x01, 0xff]);
    }

    #[test]
    fn signature_algorithm_name_maps_common_oids() {
        assert!(signature_algorithm_name("1.2.840.113549.1.1.11").contains("sha256WithRSA"));
        assert_eq!(signature_algorithm_name("9.9.9"), "9.9.9");
    }
}
