//! Multi-project workspace registry.
//!
//! Persists the set of projects the user tracks, each with a snapshot of its
//! detected/pinned environments, manifest presence, active cognia.toml profile,
//! and last-applied lock hash. Underpins the Projects view and project-scoped
//! profile activation.

mod behavior;
mod types;

pub use behavior::{create_shared_project_registry, read_active_profile};
pub use types::*;

#[cfg(test)]
mod tests;
