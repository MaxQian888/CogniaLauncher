//! Run a PowerShell script with administrator elevation (Windows UAC).
//!
//! Captures stdout/stderr by having the elevated child write them to a
//! result file (elevated processes run in a separate session, so their
//! stdout cannot be piped back directly). Exit code 1223 = user cancelled
//! the UAC prompt -> CogniaError::Cancelled.

use crate::error::{CogniaError, CogniaResult};

/// Output of an elevated PowerShell run.
#[derive(Debug, Clone)]
pub struct ElevatedOutput {
    pub exit_code: i32,
    pub stdout: String,
    pub stderr: String,
}

/// Build the wrapper script that runs `body` elevated and tees output to a result file.
fn build_wrapper(body: &str) -> String {
    format!(
        r#"param([string]$ResultFile)
$ErrorActionPreference = 'Stop'
try {{
$out = & {{
{body}
}} 2>&1 | Out-String
Set-Content -LiteralPath $ResultFile -Value $out -Encoding UTF8
exit 0
}} catch {{
Set-Content -LiteralPath $ResultFile -Value ($_ | Out-String) -Encoding UTF8
exit 1
}}"#,
        body = body
    )
}

/// Run `body` (a PowerShell snippet) elevated. Returns captured output.
#[cfg(windows)]
pub fn run_powershell_elevated(body: &str) -> CogniaResult<ElevatedOutput> {
    use std::process::Command;
    use std::time::{SystemTime, UNIX_EPOCH};

    let unique = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_nanos())
        .unwrap_or_default();
    let dir = std::env::temp_dir();
    let script_path = dir.join(format!("cognia-elev-{}-{}.ps1", std::process::id(), unique));
    let result_path = dir.join(format!("cognia-elev-{}-{}.out", std::process::id(), unique));

    std::fs::write(&script_path, build_wrapper(body)).map_err(CogniaError::Io)?;

    let launcher = format!(
        "$p = Start-Process -FilePath 'powershell.exe' -Verb RunAs -Wait -PassThru \
         -ArgumentList @('-NoProfile','-NonInteractive','-ExecutionPolicy','Bypass','-File','{script}','-ResultFile','{result}'); \
         exit $p.ExitCode",
        script = script_path.display().to_string().replace('\'', "''"),
        result = result_path.display().to_string().replace('\'', "''"),
    );

    let output = Command::new("powershell.exe")
        .args([
            "-NoProfile",
            "-NonInteractive",
            "-ExecutionPolicy",
            "Bypass",
            "-Command",
            &launcher,
        ])
        .output();

    let captured = std::fs::read_to_string(&result_path).unwrap_or_default();
    let _ = std::fs::remove_file(&script_path);
    let _ = std::fs::remove_file(&result_path);

    let output = output.map_err(|e| {
        CogniaError::Internal(format!("Failed to launch elevated PowerShell: {}", e))
    })?;

    let code = output.status.code().unwrap_or(-1);
    if code == 1223 {
        return Err(CogniaError::Cancelled);
    }
    Ok(ElevatedOutput {
        exit_code: code,
        stdout: captured.clone(),
        stderr: if code == 0 { String::new() } else { captured },
    })
}

#[cfg(not(windows))]
pub fn run_powershell_elevated(_body: &str) -> CogniaResult<ElevatedOutput> {
    Err(CogniaError::Internal(
        "Elevated PowerShell is only available on Windows".to_string(),
    ))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn wrapper_embeds_body_and_result_param() {
        let w = build_wrapper("Write-Output 'hi'");
        assert!(w.contains("param([string]$ResultFile)"));
        assert!(w.contains("Write-Output 'hi'"));
        assert!(w.contains("Set-Content -LiteralPath $ResultFile"));
    }
}
