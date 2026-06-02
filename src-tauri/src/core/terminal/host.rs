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
