pub mod contract;
pub mod extension_points;
pub mod host_functions;
pub mod loader;
pub mod manager;
pub mod manifest;
pub mod permissions;
pub mod proposals;
pub mod registry;
pub mod scaffold;
pub mod signature;
pub mod trust;

pub use manager::{PluginDeps, PluginManager, PluginUpdateInfo};
pub use manifest::PluginManifest;
pub use registry::{PluginInfo, PluginSource, PluginToolInfo};
