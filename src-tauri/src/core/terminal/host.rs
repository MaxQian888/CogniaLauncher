//! Terminal host (emulator) detection and capability model.
//!
//! A *terminal host* is the program that draws an interactive terminal window
//! (Windows Terminal, ConEmu, Alacritty, WezTerm, …) or the default OS console.
//! This is distinct from a *shell* (the program running inside the host).
//!
//! This module models hosts and (in Phase 1) detects which are installed and
//! renders host-specific launch invocations. Phase 0 ships the type skeleton.

use serde::{Deserialize, Serialize};

/// A detected terminal host/emulator.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TerminalHostInfo {
    /// Stable id, e.g. `"windows-terminal"`, `"conhost"`, `"conemu"`,
    /// `"alacritty"`, `"wezterm"`, `"tabby"`, `"hyper"`, `"gnome-terminal"`,
    /// `"konsole"`, `"mac-terminal"`, `"iterm"`, `"xterm-generic"`.
    pub id: String,
    pub name: String,
    pub kind: TerminalHostKind,
    pub executable_path: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub version: Option<String>,
    pub capabilities: HostCapabilities,
    pub is_default: bool,
}

/// The family of a terminal host, driving invocation rendering.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum TerminalHostKind {
    WindowsTerminal,
    ConHost,
    ConEmu,
    Alacritty,
    WezTerm,
    Tabby,
    Hyper,
    GnomeTerminal,
    Konsole,
    MacTerminal,
    ITerm,
    XtermGeneric,
}

/// What a host can express via its launch CLI.
#[derive(Debug, Clone, Copy, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct HostCapabilities {
    pub cwd: bool,
    pub run_command: bool,
    pub title: bool,
    pub tab_color: bool,
    pub keep_open: KeepOpenStrategy,
}

/// How a host keeps the shell open after the startup command finishes.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum KeepOpenStrategy {
    /// Inner shell switch: `cmd /k`, `pwsh -NoExit`, `bash --rcfile`.
    ShellSwitch,
    /// Host flag, e.g. `alacritty --hold`.
    HostFlagHold,
    /// Append `; exec $SHELL` to the command.
    ExecShell,
    /// Host cannot keep the shell open / cannot run a command at all.
    Unsupported,
}

impl TerminalHostKind {
    /// Static capability profile for this host family.
    pub fn capabilities(self) -> HostCapabilities {
        use KeepOpenStrategy::*;
        let (cwd, run_command, title, tab_color, keep_open) = match self {
            TerminalHostKind::WindowsTerminal => (true, true, true, true, ShellSwitch),
            TerminalHostKind::ConHost => (true, true, false, false, ShellSwitch),
            TerminalHostKind::ConEmu => (true, true, false, false, ShellSwitch),
            TerminalHostKind::Alacritty => (true, true, true, false, HostFlagHold),
            TerminalHostKind::WezTerm => (true, true, false, false, ShellSwitch),
            TerminalHostKind::Tabby => (true, false, false, false, Unsupported),
            TerminalHostKind::Hyper => (true, false, false, false, Unsupported),
            TerminalHostKind::GnomeTerminal => (true, true, true, false, ExecShell),
            TerminalHostKind::Konsole => (true, true, false, false, ExecShell),
            TerminalHostKind::MacTerminal => (true, false, false, false, Unsupported),
            TerminalHostKind::ITerm => (true, false, false, false, Unsupported),
            TerminalHostKind::XtermGeneric => (true, true, false, false, ExecShell),
        };
        HostCapabilities {
            cwd,
            run_command,
            title,
            tab_color,
            keep_open,
        }
    }

    /// Stable id string used in `LaunchSpec::host` and the frontend.
    pub fn id(self) -> &'static str {
        match self {
            TerminalHostKind::WindowsTerminal => "windows-terminal",
            TerminalHostKind::ConHost => "conhost",
            TerminalHostKind::ConEmu => "conemu",
            TerminalHostKind::Alacritty => "alacritty",
            TerminalHostKind::WezTerm => "wezterm",
            TerminalHostKind::Tabby => "tabby",
            TerminalHostKind::Hyper => "hyper",
            TerminalHostKind::GnomeTerminal => "gnome-terminal",
            TerminalHostKind::Konsole => "konsole",
            TerminalHostKind::MacTerminal => "mac-terminal",
            TerminalHostKind::ITerm => "iterm",
            TerminalHostKind::XtermGeneric => "xterm-generic",
        }
    }

    /// Default human-readable name.
    pub fn display_name(self) -> &'static str {
        match self {
            TerminalHostKind::WindowsTerminal => "Windows Terminal",
            TerminalHostKind::ConHost => "Windows Console",
            TerminalHostKind::ConEmu => "ConEmu",
            TerminalHostKind::Alacritty => "Alacritty",
            TerminalHostKind::WezTerm => "WezTerm",
            TerminalHostKind::Tabby => "Tabby",
            TerminalHostKind::Hyper => "Hyper",
            TerminalHostKind::GnomeTerminal => "GNOME Terminal",
            TerminalHostKind::Konsole => "Konsole",
            TerminalHostKind::MacTerminal => "Terminal",
            TerminalHostKind::ITerm => "iTerm",
            TerminalHostKind::XtermGeneric => "Terminal",
        }
    }

    pub fn from_id(id: &str) -> Option<Self> {
        Some(match id {
            "windows-terminal" => TerminalHostKind::WindowsTerminal,
            "conhost" => TerminalHostKind::ConHost,
            "conemu" => TerminalHostKind::ConEmu,
            "alacritty" => TerminalHostKind::Alacritty,
            "wezterm" => TerminalHostKind::WezTerm,
            "tabby" => TerminalHostKind::Tabby,
            "hyper" => TerminalHostKind::Hyper,
            "gnome-terminal" => TerminalHostKind::GnomeTerminal,
            "konsole" => TerminalHostKind::Konsole,
            "mac-terminal" => TerminalHostKind::MacTerminal,
            "iterm" => TerminalHostKind::ITerm,
            "xterm-generic" => TerminalHostKind::XtermGeneric,
            _ => return None,
        })
    }
}

fn make_host(kind: TerminalHostKind, executable_path: String) -> TerminalHostInfo {
    TerminalHostInfo {
        id: kind.id().to_string(),
        name: kind.display_name().to_string(),
        kind,
        executable_path,
        version: None,
        capabilities: kind.capabilities(),
        is_default: false,
    }
}

/// First existing path among candidates.
fn first_existing(candidates: &[std::path::PathBuf]) -> Option<String> {
    candidates
        .iter()
        .find(|p| p.exists())
        .map(|p| p.display().to_string())
}

/// Detect installed terminal hosts on the current platform. Detection order per
/// host is PATH → standard install path. Returns hosts without `is_default`
/// resolved; the caller marks the configured/preferred default.
pub async fn detect_terminal_hosts() -> Vec<TerminalHostInfo> {
    #[cfg(windows)]
    {
        detect_hosts_windows()
    }
    #[cfg(target_os = "macos")]
    {
        detect_hosts_macos()
    }
    #[cfg(all(unix, not(target_os = "macos")))]
    {
        detect_hosts_linux()
    }
}

#[cfg(windows)]
fn detect_hosts_windows() -> Vec<TerminalHostInfo> {
    use std::path::PathBuf;
    let mut hosts = Vec::new();

    let local_app_data = std::env::var("LOCALAPPDATA").ok();
    let program_files = std::env::var("ProgramFiles").ok();
    let program_files_x86 = std::env::var("ProgramFiles(x86)").ok();

    // Windows Terminal
    if let Ok(p) = which::which("wt") {
        hosts.push(make_host(
            TerminalHostKind::WindowsTerminal,
            p.display().to_string(),
        ));
    } else if let Some(lad) = &local_app_data {
        if let Some(path) = first_existing(&[PathBuf::from(lad)
            .join("Microsoft")
            .join("WindowsApps")
            .join("wt.exe")])
        {
            hosts.push(make_host(TerminalHostKind::WindowsTerminal, path));
        }
    }

    // conhost is always available — spawn the shell directly into a new console.
    hosts.push(make_host(
        TerminalHostKind::ConHost,
        "conhost.exe".to_string(),
    ));

    // ConEmu
    let mut conemu_candidates = Vec::new();
    for pf in [&program_files, &program_files_x86].into_iter().flatten() {
        conemu_candidates.push(PathBuf::from(pf).join("ConEmu").join("ConEmu64.exe"));
        conemu_candidates.push(PathBuf::from(pf).join("ConEmu").join("ConEmu.exe"));
    }
    if let Some(path) = first_existing(&conemu_candidates) {
        hosts.push(make_host(TerminalHostKind::ConEmu, path));
    }

    // Alacritty
    if let Ok(p) = which::which("alacritty") {
        hosts.push(make_host(
            TerminalHostKind::Alacritty,
            p.display().to_string(),
        ));
    } else if let Some(lad) = &local_app_data {
        if let Some(path) = first_existing(&[PathBuf::from(lad)
            .join("Programs")
            .join("Alacritty")
            .join("alacritty.exe")])
        {
            hosts.push(make_host(TerminalHostKind::Alacritty, path));
        }
    }

    // WezTerm
    if let Ok(p) = which::which("wezterm") {
        hosts.push(make_host(
            TerminalHostKind::WezTerm,
            p.display().to_string(),
        ));
    } else if let Some(pf) = &program_files {
        if let Some(path) = first_existing(&[PathBuf::from(pf).join("WezTerm").join("wezterm.exe")])
        {
            hosts.push(make_host(TerminalHostKind::WezTerm, path));
        }
    }

    // Tabby
    if let Some(lad) = &local_app_data {
        if let Some(path) = first_existing(&[PathBuf::from(lad)
            .join("Programs")
            .join("tabby")
            .join("Tabby.exe")])
        {
            hosts.push(make_host(TerminalHostKind::Tabby, path));
        }
    }

    // Hyper
    let mut hyper_candidates = Vec::new();
    if let Some(lad) = &local_app_data {
        hyper_candidates.push(PathBuf::from(lad).join("hyper").join("Hyper.exe"));
        hyper_candidates.push(
            PathBuf::from(lad)
                .join("Programs")
                .join("hyper")
                .join("Hyper.exe"),
        );
    }
    if let Some(pf) = &program_files {
        hyper_candidates.push(PathBuf::from(pf).join("Hyper").join("Hyper.exe"));
    }
    if let Some(path) = first_existing(&hyper_candidates) {
        hosts.push(make_host(TerminalHostKind::Hyper, path));
    }

    hosts
}

#[cfg(all(unix, not(target_os = "macos")))]
fn detect_hosts_linux() -> Vec<TerminalHostInfo> {
    let mut hosts = Vec::new();
    let probes = [
        (TerminalHostKind::GnomeTerminal, "gnome-terminal"),
        (TerminalHostKind::Konsole, "konsole"),
        (TerminalHostKind::Alacritty, "alacritty"),
        (TerminalHostKind::WezTerm, "wezterm"),
        (TerminalHostKind::XtermGeneric, "x-terminal-emulator"),
        (TerminalHostKind::XtermGeneric, "xterm"),
    ];
    let mut seen_xterm = false;
    for (kind, bin) in probes {
        if matches!(kind, TerminalHostKind::XtermGeneric) {
            if seen_xterm {
                continue;
            }
        }
        if let Ok(p) = which::which(bin) {
            if matches!(kind, TerminalHostKind::XtermGeneric) {
                seen_xterm = true;
            }
            hosts.push(make_host(kind, p.display().to_string()));
        }
    }
    hosts
}

#[cfg(target_os = "macos")]
fn detect_hosts_macos() -> Vec<TerminalHostInfo> {
    use std::path::PathBuf;
    let mut hosts = Vec::new();

    // Terminal.app is always present.
    hosts.push(make_host(
        TerminalHostKind::MacTerminal,
        "/System/Applications/Utilities/Terminal.app".to_string(),
    ));

    if PathBuf::from("/Applications/iTerm.app").exists() {
        hosts.push(make_host(
            TerminalHostKind::ITerm,
            "/Applications/iTerm.app".to_string(),
        ));
    }
    if let Ok(p) = which::which("alacritty") {
        hosts.push(make_host(
            TerminalHostKind::Alacritty,
            p.display().to_string(),
        ));
    }
    if let Ok(p) = which::which("wezterm") {
        hosts.push(make_host(
            TerminalHostKind::WezTerm,
            p.display().to_string(),
        ));
    }
    hosts
}

/// Pick the auto-preferred default host id from a detected list, when the user
/// has not configured one. Prefers Windows Terminal, then conhost, then the
/// first detected host.
pub fn preferred_default_host_id(hosts: &[TerminalHostInfo]) -> Option<String> {
    if hosts.iter().any(|h| h.id == "windows-terminal") {
        return Some("windows-terminal".to_string());
    }
    if hosts.iter().any(|h| h.id == "conhost") {
        return Some("conhost".to_string());
    }
    hosts.first().map(|h| h.id.clone())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn kind_id_roundtrips() {
        for kind in [
            TerminalHostKind::WindowsTerminal,
            TerminalHostKind::ConHost,
            TerminalHostKind::ConEmu,
            TerminalHostKind::Alacritty,
            TerminalHostKind::WezTerm,
            TerminalHostKind::Tabby,
            TerminalHostKind::Hyper,
            TerminalHostKind::GnomeTerminal,
            TerminalHostKind::Konsole,
            TerminalHostKind::MacTerminal,
            TerminalHostKind::ITerm,
            TerminalHostKind::XtermGeneric,
        ] {
            assert_eq!(TerminalHostKind::from_id(kind.id()), Some(kind));
        }
    }

    #[test]
    fn capabilities_reflect_keep_open_strategy() {
        assert_eq!(
            TerminalHostKind::Alacritty.capabilities().keep_open,
            KeepOpenStrategy::HostFlagHold
        );
        assert_eq!(
            TerminalHostKind::WindowsTerminal.capabilities().keep_open,
            KeepOpenStrategy::ShellSwitch
        );
        assert!(!TerminalHostKind::Tabby.capabilities().run_command);
        assert!(TerminalHostKind::WindowsTerminal.capabilities().tab_color);
    }

    #[test]
    fn preferred_default_prefers_windows_terminal() {
        let hosts = vec![
            make_host(TerminalHostKind::ConHost, "conhost.exe".into()),
            make_host(TerminalHostKind::WindowsTerminal, "wt.exe".into()),
        ];
        assert_eq!(
            preferred_default_host_id(&hosts),
            Some("windows-terminal".to_string())
        );
    }

    #[test]
    fn preferred_default_falls_back_to_conhost_then_first() {
        let hosts = vec![
            make_host(TerminalHostKind::ConHost, "conhost.exe".into()),
            make_host(TerminalHostKind::ConEmu, "ConEmu64.exe".into()),
        ];
        assert_eq!(
            preferred_default_host_id(&hosts),
            Some("conhost".to_string())
        );

        let only_conemu = vec![make_host(TerminalHostKind::ConEmu, "ConEmu64.exe".into())];
        assert_eq!(
            preferred_default_host_id(&only_conemu),
            Some("conemu".to_string())
        );

        assert_eq!(preferred_default_host_id(&[]), None);
    }
}
