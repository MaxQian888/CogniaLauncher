//! Shell auto-activation hook (direnv / mise style).
//!
//! Generates a per-shell prompt/`cd` hook that calls back into the Cognia CLI
//! (`cognia hook resolve`) to activate ALL environments pinned for the current
//! directory, and restores the clean environment on leaving. Strategy is
//! generate + guided install: the app writes a marker-fenced block into the
//! user's shell rc file and can detect/uninstall it.

mod doctor;
mod generate;
mod install;
mod types;

pub use doctor::{build_report, gather_report, DoctorInputs};
pub(crate) use generate::build_dir_environment;
pub use generate::{hook_snippet, is_supported, resolve_hook_output};
pub use install::{all_status, install_hook, status_for, uninstall_hook, KNOWN_SHELLS};
pub use types::*;

#[cfg(test)]
mod tests;
