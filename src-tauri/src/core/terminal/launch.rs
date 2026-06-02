//! Launch rendering for terminal profiles (Workstream 1).
//!
//! Translates a profile's *session spec* (shell + args + startup command + cwd +
//! keep-open) into a concrete terminal-host invocation. The cardinal rule: we
//! always produce an **argv array** and spawn the host exe directly via
//! `std::process::Command` — never a single shell string. That sidesteps every
//! quoting pitfall (`wt`'s `;` separator, PowerShell `#` comments, backslash
//! escaping). Only the *inner* shell command (the `cmd /k "<command>"` payload)
//! is ever a string, and the inner shell — not us — parses it.

use crate::core::terminal::host::{KeepOpenStrategy, TerminalHostKind};
use crate::platform::env::ShellType;
use serde::{Deserialize, Serialize};

/// Result of launching a profile into an external terminal host.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LaunchOutcome {
    /// The host id the profile was launched into.
    pub host: String,
    /// The spawned PID, when available.
    pub pid: Option<u32>,
}

/// Build the inner shell argv, applying keep-open for shell-switch / exec-shell
/// strategies. `base_args` are the profile's own args (e.g. `["-NoLogo"]`).
///
/// Keep-open only changes behavior when a `startup_command` is present — without
/// one, an interactive shell stays open on its own. For host-flag-hold hosts
/// (e.g. Alacritty `--hold`) the window is kept open by the host, so this returns
/// the plain run-once command and the host wrapper adds the flag.
pub fn build_shell_args(
    shell_type: ShellType,
    base_args: &[String],
    startup_command: Option<&str>,
    keep_open: bool,
    strategy: KeepOpenStrategy,
) -> Vec<String> {
    let mut args: Vec<String> = base_args.to_vec();
    let cmd = startup_command
        .map(str::trim)
        .filter(|value| !value.is_empty());
    let shell_switch = keep_open && matches!(strategy, KeepOpenStrategy::ShellSwitch);
    let exec_shell = keep_open && matches!(strategy, KeepOpenStrategy::ExecShell);

    match shell_type {
        ShellType::PowerShell => {
            if shell_switch {
                args.push("-NoExit".to_string());
            }
            if let Some(c) = cmd {
                args.push("-Command".to_string());
                args.push(c.to_string());
            }
        }
        ShellType::Cmd => {
            if let Some(c) = cmd {
                args.push(if shell_switch { "/K" } else { "/C" }.to_string());
                args.push(c.to_string());
            }
        }
        ShellType::Bash
        | ShellType::Zsh
        | ShellType::Fish
        | ShellType::Ksh
        | ShellType::Tcsh
        | ShellType::Elvish
        | ShellType::Xonsh => {
            if let Some(c) = cmd {
                let payload = if shell_switch || exec_shell {
                    format!("{c}; exec {}", shell_type.id())
                } else {
                    c.to_string()
                };
                args.push("-c".to_string());
                args.push(payload);
            }
        }
        ShellType::Nushell => {
            if let Some(c) = cmd {
                // Nushell has no portable keep-open switch; run the command. When
                // keep-open is requested, chain into an interactive REPL.
                let payload = if shell_switch || exec_shell {
                    format!("{c}; exec nu")
                } else {
                    c.to_string()
                };
                args.push("-c".to_string());
                args.push(payload);
            }
        }
    }

    args
}

/// Whether spawning this host needs a fresh Windows console window. Only the bare
/// console host (conhost) does; GUI hosts create their own window.
pub fn host_needs_new_console(kind: TerminalHostKind) -> bool {
    matches!(kind, TerminalHostKind::ConHost)
}

/// Render the `(program, args)` to spawn for a given host. `shell_args` must
/// already include keep-open handling from [`build_shell_args`].
pub fn build_host_invocation(
    kind: TerminalHostKind,
    host_exe: &str,
    shell_exe: &str,
    shell_args: &[String],
    cwd: Option<&str>,
    title: Option<&str>,
    tab_color: Option<&str>,
    keep_open: bool,
) -> (String, Vec<String>) {
    let cwd = cwd.map(str::trim).filter(|value| !value.is_empty());
    let title = title.map(str::trim).filter(|value| !value.is_empty());
    let tab_color = tab_color.map(str::trim).filter(|value| !value.is_empty());

    match kind {
        // Bare console: spawn the shell directly in a new console window.
        TerminalHostKind::ConHost => (shell_exe.to_string(), shell_args.to_vec()),
        TerminalHostKind::WindowsTerminal => {
            wt_invocation(host_exe, shell_exe, shell_args, cwd, title, tab_color)
        }
        TerminalHostKind::ConEmu => conemu_invocation(host_exe, shell_exe, shell_args, cwd),
        TerminalHostKind::Alacritty => {
            alacritty_invocation(host_exe, shell_exe, shell_args, cwd, title, keep_open)
        }
        TerminalHostKind::WezTerm => wezterm_invocation(host_exe, shell_exe, shell_args, cwd),
        TerminalHostKind::Tabby => tabby_invocation(host_exe, cwd),
        TerminalHostKind::Hyper => hyper_invocation(host_exe, cwd),
        TerminalHostKind::GnomeTerminal => {
            gnome_terminal_invocation(host_exe, shell_exe, shell_args, cwd, title)
        }
        TerminalHostKind::Konsole => konsole_invocation(host_exe, shell_exe, shell_args, cwd),
        TerminalHostKind::MacTerminal | TerminalHostKind::ITerm => {
            // macOS Terminal/iTerm have no argv form that takes cwd + program +
            // args cleanly; fall back to opening the shell binary at cwd via
            // `open -a`. Run-command is handled by the caller's osascript path.
            macos_open_invocation(kind, shell_exe, cwd)
        }
        TerminalHostKind::XtermGeneric => xterm_invocation(host_exe, shell_exe, shell_args, cwd),
    }
}

fn wt_invocation(
    host_exe: &str,
    shell_exe: &str,
    shell_args: &[String],
    cwd: Option<&str>,
    title: Option<&str>,
    tab_color: Option<&str>,
) -> (String, Vec<String>) {
    let mut args = vec!["new-tab".to_string()];
    if let Some(dir) = cwd {
        args.push("-d".to_string());
        args.push(dir.to_string());
    }
    if let Some(t) = title {
        args.push("--title".to_string());
        args.push(t.to_string());
    }
    if let Some(c) = tab_color {
        args.push("--tabColor".to_string());
        args.push(c.to_string());
    }
    args.push(shell_exe.to_string());
    args.extend(shell_args.iter().cloned());
    (host_exe.to_string(), args)
}

fn conemu_invocation(
    host_exe: &str,
    shell_exe: &str,
    shell_args: &[String],
    cwd: Option<&str>,
) -> (String, Vec<String>) {
    let mut args = Vec::new();
    if let Some(dir) = cwd {
        args.push("-dir".to_string());
        args.push(dir.to_string());
    }
    // `-run` must be the last switch; everything after is the command line.
    args.push("-run".to_string());
    args.push(shell_exe.to_string());
    args.extend(shell_args.iter().cloned());
    (host_exe.to_string(), args)
}

fn alacritty_invocation(
    host_exe: &str,
    shell_exe: &str,
    shell_args: &[String],
    cwd: Option<&str>,
    title: Option<&str>,
    keep_open: bool,
) -> (String, Vec<String>) {
    let mut args = Vec::new();
    if let Some(dir) = cwd {
        args.push("--working-directory".to_string());
        args.push(dir.to_string());
    }
    if keep_open {
        args.push("--hold".to_string());
    }
    if let Some(t) = title {
        args.push("-T".to_string());
        args.push(t.to_string());
    }
    // `-e` must be last; everything after is the program + args.
    args.push("-e".to_string());
    args.push(shell_exe.to_string());
    args.extend(shell_args.iter().cloned());
    (host_exe.to_string(), args)
}

fn wezterm_invocation(
    host_exe: &str,
    shell_exe: &str,
    shell_args: &[String],
    cwd: Option<&str>,
) -> (String, Vec<String>) {
    let mut args = vec!["start".to_string()];
    if let Some(dir) = cwd {
        args.push("--cwd".to_string());
        args.push(dir.to_string());
    }
    // `--` separates wezterm options from the program to run.
    args.push("--".to_string());
    args.push(shell_exe.to_string());
    args.extend(shell_args.iter().cloned());
    (host_exe.to_string(), args)
}

fn tabby_invocation(host_exe: &str, cwd: Option<&str>) -> (String, Vec<String>) {
    // Tabby's CLI can only open a window at a directory; it cannot run a command
    // or select a profile. Open at cwd (or default) and let the user's Tabby
    // config decide the shell.
    let args = cwd.map(|d| vec![d.to_string()]).unwrap_or_default();
    (host_exe.to_string(), args)
}

fn hyper_invocation(host_exe: &str, cwd: Option<&str>) -> (String, Vec<String>) {
    // Hyper has no command/profile CLI; it can open a path.
    let args = cwd.map(|d| vec![d.to_string()]).unwrap_or_default();
    (host_exe.to_string(), args)
}

fn gnome_terminal_invocation(
    host_exe: &str,
    shell_exe: &str,
    shell_args: &[String],
    cwd: Option<&str>,
    title: Option<&str>,
) -> (String, Vec<String>) {
    let mut args = Vec::new();
    if let Some(dir) = cwd {
        args.push(format!("--working-directory={dir}"));
    }
    if let Some(t) = title {
        args.push(format!("--title={t}"));
    }
    // `--` then the program; gnome-terminal runs it directly.
    args.push("--".to_string());
    args.push(shell_exe.to_string());
    args.extend(shell_args.iter().cloned());
    (host_exe.to_string(), args)
}

fn konsole_invocation(
    host_exe: &str,
    shell_exe: &str,
    shell_args: &[String],
    cwd: Option<&str>,
) -> (String, Vec<String>) {
    let mut args = Vec::new();
    if let Some(dir) = cwd {
        args.push("--workdir".to_string());
        args.push(dir.to_string());
    }
    args.push("-e".to_string());
    args.push(shell_exe.to_string());
    args.extend(shell_args.iter().cloned());
    (host_exe.to_string(), args)
}

fn xterm_invocation(
    host_exe: &str,
    shell_exe: &str,
    shell_args: &[String],
    cwd: Option<&str>,
) -> (String, Vec<String>) {
    // x-terminal-emulator / xterm: `-e <program> <args>`. cwd is not a standard
    // flag, so it is applied via the spawn options' working directory instead.
    let _ = cwd;
    let mut args = vec!["-e".to_string(), shell_exe.to_string()];
    args.extend(shell_args.iter().cloned());
    (host_exe.to_string(), args)
}

fn macos_open_invocation(
    _kind: TerminalHostKind,
    _shell_exe: &str,
    cwd: Option<&str>,
) -> (String, Vec<String>) {
    // `open -a Terminal <dir>` opens a Terminal window at the directory.
    let app = match _kind {
        TerminalHostKind::ITerm => "iTerm",
        _ => "Terminal",
    };
    let mut args = vec!["-a".to_string(), app.to_string()];
    if let Some(dir) = cwd {
        args.push(dir.to_string());
    }
    ("open".to_string(), args)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn s(items: &[&str]) -> Vec<String> {
        items.iter().map(|x| x.to_string()).collect()
    }

    // ---- build_shell_args ----

    #[test]
    fn powershell_keep_open_adds_noexit_before_command() {
        let args = build_shell_args(
            ShellType::PowerShell,
            &s(&["-NoLogo"]),
            Some("npm run dev"),
            true,
            KeepOpenStrategy::ShellSwitch,
        );
        assert_eq!(args, s(&["-NoLogo", "-NoExit", "-Command", "npm run dev"]));
    }

    #[test]
    fn powershell_no_keep_open_runs_once() {
        let args = build_shell_args(
            ShellType::PowerShell,
            &[],
            Some("Get-Date"),
            false,
            KeepOpenStrategy::ShellSwitch,
        );
        assert_eq!(args, s(&["-Command", "Get-Date"]));
    }

    #[test]
    fn cmd_keep_open_uses_slash_k() {
        let args = build_shell_args(
            ShellType::Cmd,
            &[],
            Some("dir"),
            true,
            KeepOpenStrategy::ShellSwitch,
        );
        assert_eq!(args, s(&["/K", "dir"]));
    }

    #[test]
    fn cmd_run_once_uses_slash_c() {
        let args = build_shell_args(
            ShellType::Cmd,
            &[],
            Some("dir"),
            false,
            KeepOpenStrategy::ShellSwitch,
        );
        assert_eq!(args, s(&["/C", "dir"]));
    }

    #[test]
    fn bash_keep_open_appends_exec_shell() {
        let args = build_shell_args(
            ShellType::Bash,
            &["-l".to_string()],
            Some("make"),
            true,
            KeepOpenStrategy::ShellSwitch,
        );
        assert_eq!(args, s(&["-l", "-c", "make; exec bash"]));
    }

    #[test]
    fn zsh_exec_strategy_appends_exec_zsh() {
        let args = build_shell_args(
            ShellType::Zsh,
            &[],
            Some("ls"),
            true,
            KeepOpenStrategy::ExecShell,
        );
        assert_eq!(args, s(&["-c", "ls; exec zsh"]));
    }

    #[test]
    fn host_flag_hold_strategy_does_not_modify_inner_command() {
        // Alacritty keeps the window open via --hold, so the inner command stays
        // a plain run-once even with keep_open=true.
        let args = build_shell_args(
            ShellType::Bash,
            &[],
            Some("make"),
            true,
            KeepOpenStrategy::HostFlagHold,
        );
        assert_eq!(args, s(&["-c", "make"]));
    }

    #[test]
    fn no_startup_command_yields_bare_interactive_shell() {
        let args = build_shell_args(
            ShellType::Bash,
            &["-l".to_string()],
            None,
            true,
            KeepOpenStrategy::ShellSwitch,
        );
        assert_eq!(args, s(&["-l"]));
    }

    // ---- build_host_invocation ----

    #[test]
    fn conhost_spawns_shell_directly() {
        let (prog, args) = build_host_invocation(
            TerminalHostKind::ConHost,
            "conhost.exe",
            "powershell.exe",
            &s(&["-NoExit", "-Command", "echo hi"]),
            Some(r"C:\proj"),
            Some("Build"),
            None,
            true,
        );
        assert_eq!(prog, "powershell.exe");
        assert_eq!(args, s(&["-NoExit", "-Command", "echo hi"]));
    }

    #[test]
    fn wt_invocation_includes_dir_title_color_then_shell() {
        let (prog, args) = build_host_invocation(
            TerminalHostKind::WindowsTerminal,
            "wt.exe",
            "pwsh.exe",
            &s(&["-NoExit", "-Command", "npm run dev"]),
            Some(r"C:\proj path"),
            Some("Dev"),
            Some("#009999"),
            true,
        );
        assert_eq!(prog, "wt.exe");
        assert_eq!(
            args,
            s(&[
                "new-tab",
                "-d",
                r"C:\proj path",
                "--title",
                "Dev",
                "--tabColor",
                "#009999",
                "pwsh.exe",
                "-NoExit",
                "-Command",
                "npm run dev",
            ])
        );
    }

    #[test]
    fn wt_invocation_without_optionals() {
        let (_prog, args) = build_host_invocation(
            TerminalHostKind::WindowsTerminal,
            "wt.exe",
            "cmd.exe",
            &[],
            None,
            None,
            None,
            false,
        );
        assert_eq!(args, s(&["new-tab", "cmd.exe"]));
    }

    #[test]
    fn conemu_invocation_dir_then_run_last() {
        let (prog, args) = build_host_invocation(
            TerminalHostKind::ConEmu,
            "ConEmu64.exe",
            "cmd.exe",
            &s(&["/K", "echo hi"]),
            Some(r"C:\work"),
            None,
            None,
            true,
        );
        assert_eq!(prog, "ConEmu64.exe");
        assert_eq!(
            args,
            s(&["-dir", r"C:\work", "-run", "cmd.exe", "/K", "echo hi"])
        );
    }

    #[test]
    fn alacritty_invocation_hold_and_working_dir() {
        let (prog, args) = build_host_invocation(
            TerminalHostKind::Alacritty,
            "alacritty",
            "bash",
            &s(&["-c", "make"]),
            Some("/home/u/proj"),
            Some("Build"),
            None,
            true,
        );
        assert_eq!(prog, "alacritty");
        assert_eq!(
            args,
            s(&[
                "--working-directory",
                "/home/u/proj",
                "--hold",
                "-T",
                "Build",
                "-e",
                "bash",
                "-c",
                "make",
            ])
        );
    }

    #[test]
    fn alacritty_without_keep_open_omits_hold() {
        let (_p, args) = build_host_invocation(
            TerminalHostKind::Alacritty,
            "alacritty",
            "bash",
            &[],
            None,
            None,
            None,
            false,
        );
        assert_eq!(args, s(&["-e", "bash"]));
    }

    #[test]
    fn wezterm_invocation_uses_cwd_and_separator() {
        let (prog, args) = build_host_invocation(
            TerminalHostKind::WezTerm,
            "wezterm",
            "pwsh",
            &s(&["-NoExit", "-Command", "ls"]),
            Some("/tmp"),
            None,
            None,
            true,
        );
        assert_eq!(prog, "wezterm");
        assert_eq!(
            args,
            s(&["start", "--cwd", "/tmp", "--", "pwsh", "-NoExit", "-Command", "ls"])
        );
    }

    #[test]
    fn tabby_invocation_opens_cwd_only() {
        let (prog, args) = build_host_invocation(
            TerminalHostKind::Tabby,
            "Tabby.exe",
            "pwsh.exe",
            &s(&["-Command", "ignored"]),
            Some(r"C:\proj"),
            None,
            None,
            true,
        );
        assert_eq!(prog, "Tabby.exe");
        assert_eq!(args, s(&[r"C:\proj"]));
    }

    #[test]
    fn gnome_terminal_invocation_working_dir_and_program() {
        let (prog, args) = build_host_invocation(
            TerminalHostKind::GnomeTerminal,
            "gnome-terminal",
            "bash",
            &s(&["-c", "make; exec bash"]),
            Some("/home/u"),
            Some("Build"),
            None,
            true,
        );
        assert_eq!(prog, "gnome-terminal");
        assert_eq!(
            args,
            s(&[
                "--working-directory=/home/u",
                "--title=Build",
                "--",
                "bash",
                "-c",
                "make; exec bash",
            ])
        );
    }

    #[test]
    fn konsole_invocation_workdir_and_e() {
        let (_p, args) = build_host_invocation(
            TerminalHostKind::Konsole,
            "konsole",
            "zsh",
            &[],
            Some("/srv"),
            None,
            None,
            false,
        );
        assert_eq!(args, s(&["--workdir", "/srv", "-e", "zsh"]));
    }

    #[test]
    fn host_needs_new_console_only_for_conhost() {
        assert!(host_needs_new_console(TerminalHostKind::ConHost));
        assert!(!host_needs_new_console(TerminalHostKind::WindowsTerminal));
        assert!(!host_needs_new_console(TerminalHostKind::Alacritty));
    }
}
