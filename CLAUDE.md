# CLAUDE.md - CogniaLauncher Project Context

> Last Updated: 2026-07-17 | v1.10.0
> This document provides AI context for the CogniaLauncher codebase.

> **IMPORTANT**: Always start by reading [llmdoc/index.md](./llmdoc/index.md) for the complete documentation navigation index.

## Changelog

### 2026-07-17 (v1.10.0)
- **Toolbox Maturity Pass**: Catalog grows to 67 built-in tools (12 new: gzip, JSONPath/XPath testers, structural JSON diff, JWT signer, WCAG contrast checker, cURL converter, JSON Schema→Zod, docker run→compose, image compressor, QR scanner, password strength analyzer)
- **ToolShell I/O Everywhere**: All text-I/O built-ins participate in Load-example / Send-to / history; `suggestedNext` chains pin forwarding targets; tool I/O history is now actually recorded (shell captures on unmount/send-to)
- **Compact Overlay**: DevToys-style always-on-top mini window (`?compact=1` layout) with config-backed global hotkey (`shortcuts.toolbox_overlay`, default CmdOrCtrl+Alt+T), command palette and toolbox menu entries
- **Clipboard Smart-Detection**: Opt-in (default OFF) focus-triggered clipboard classification with a dismissible suggestion banner
- **Favorites Reordering**: Drag-and-drop ordering (dnd-kit) persisted as the favorites array order
- **Plugin Tool Data Types**: Manifest `[[tools]]` accepts `accepted_data_types` / `produces_data_type` (validated against the ToolDataType set), admitting plugin tools into smart-detect/send-to
- **Category Re-org**: DevToys-style — converters/formatters absorb the scattered format-to-format and formatting tools (ids/URLs unchanged)
- **Desktop-only Tools on Web**: Listed with a desktop badge + recovery guidance instead of vanishing
- **Fixes**: SHA-384 file hashing (backend rejected a default-on UI algorithm), checksum unknown-algorithm silent SHA-256 fallback now errors, marketplace/detail-page hardcoded English localized (structured `{key, params}` reasons)
- **Shared primitives**: `lib/toolbox/download.ts`, `ToolCopyField`, `useKeyedCopyFeedback` replace duplicated download/copy implementations

### 2026-07-17 (multi-env round 3)
- **Manifest layer chain**: every `cognia.toml` + `cognia.local.toml` up the ancestor tree merges with mise semantics (per-key nearest wins; `[tasks]` per-name replace; hooks concat); per-layer trust; `cognia.local.toml` personal overlay
- **Task runner**: `[tasks]` + `cognia-tasks/` file tasks with depends/depends_post/wait_for DAG, sources/outputs freshness, per-task templated env, streamed redaction-masked output; GUI Tasks panel, CLI `run`/`tasks`/`watch`
- **Session pins v2**: persisted `state/session_pins.json`, per-terminal isolation via `COGNIA_SESSION_ID` (exported by hook rc snippets), activation honors session pins
- **[env] upgrades**: `tools.<env>.version/.bin` template context, `_venv` auto-venv (uv-first), enter/leave lifecycle hooks (cognia-process executed), `redactions` output masking
- **Env lockfile provenance**: apply records environments in `cognia.lock` with per-platform artifact URL+sha256 (zig/adoptium); locked-version preference; frozen verifies version+checksum
- **CLI parity**: `exec`/`which`/`shell` (full activation env), `hook install/uninstall/status/doctor`, `project` group, `env use --session`/`unset-session`/`sessions`/`upgrade [--bump]`
- **GUI**: `/projects/detail?path=…` page (manifest + `[env]` editor + venv chip + Tasks + config-chain inspector via `project_config_chain`), classic JSON export/import, manifest workspace from Projects page, dashboard projects widget, palette entry
- **Windows**: opt-in `env_management.sync_global_path_registry` (registry PATH mirror on global switch); doctor explains cmd.exe shims fallback
- **Fixes**: `manifest_trust_status`/`grant` used the legacy hooks-only hash (grants never satisfied evaluation); `use-version-upgrade` reimplemented `env_upgrade` in TS (now calls the backend); untrusted layers no longer block sibling/plain-file activation
- See [multi-env system overview](./llmdoc/overview/multi-env-system.md)

### 2026-04-22 (v1.9.0)
- **Dashboard Refactor**: Rebuilt dashboard as a configurable workspace with config-driven startup scans and interactive desktop readiness tracking
- **Error Boundaries & Loading States**: Added per-route error boundaries and loading skeletons across all 24 frontend routes
- **Unified Export Index**: Barrel exports added for `lib/`, `hooks/`, and `components/` to simplify imports
- **Terminal Store & UI**: Added `useTerminalStore` and terminal management capabilities
- **Plugin SDK Governance**: Expanded marketplace with plugin SDK governance and builtin plugin build/validate/checksum scripts
- **Provider Diagnostics**: Finalized provider diagnostics with shared contracts and status filtering
- **Workspace Reorganization**: Hooks reorganized into functional domains (desktop, shared, envvar, health, plugins, terminal, toolbox)
- **Dependency Upgrades**: Next.js 16.2.3, React 19.2.5, TypeScript 6.0.2, Tailwind CSS 4.2.2, Tauri 2.10.1, lucide-react 1.8.0
- **Jest Multi-Project Config**: Scoped test projects (dashboard, git, settings, docs, environments, wsl, core, etc.) with per-project coverage thresholds
- **Scripts Added**: `docs:validate`, `git:validate`, `plugins:build`, `plugins:checksums`, `plugins:validate`

### 2026-03-30 (v1.8.0)
- **Enhanced WSL Cross-System Integration**: WSL is now integrated across more desktop and profile surfaces
  - Profile snapshots can capture and restore `.wslconfig`, distro inventory, and default distro metadata
  - WSL runtime health is surfaced in the unified Health Check workspace with dedicated issue grouping
  - WSL CLI group now supports `list`, `status`, `launch`, `terminate`, `shutdown`, and `exec`
  - Desktop tray now mirrors WSL state and exposes launch/shutdown/open-manager shortcuts
  - Command palette now includes WSL quick actions for default launch, shutdown-all, and default terminal handoff
  - WSL network workflow now supports port-forward rule management and global networking mode switching
  - WSL backup workflow now includes persisted schedules, missed-run detection, and retention cleanup
  - WSL documentation updated to cover CLI, tray, health, profiles, networking, and scheduled backups

### 2026-03-03 (v1.7.0)
- **NEW: CLI Support**: Complete command-line interface via `tauri-plugin-cli` for headless operation
  - 11 subcommands: search, install, uninstall, list, update, info, env, config, cache, doctor, providers
  - `--json` flag for machine-readable output (scripting integration)
  - Windows console attachment for release build stdout visibility
  - Single-instance bypass for independent headless CLI execution
  - Reuses existing Orchestrator, EnvironmentManager, HealthCheckManager (zero logic duplication)
  - Migrated `--minimized` from ad-hoc `std::env::args()` to proper CLI plugin match
  - Frontend `useCliArgs()` hook for GUI-mode arg reading
  - [CLI Reference](./llmdoc/reference/cli-commands.md)

### 2026-03-02 (v1.6.0)
- **NEW: Toolbox Feature**: Built-in developer tools (password generator, UUID generator, color picker, timestamp converter, hash generator, Lorem generator)
- **NEW: Plugin System**: Extensible plugin architecture with plugin registry, manifest parsing, and UI rendering
- **NEW: Environment Variables UI**: Shell profiles management, PATH editor, import/export functionality
- **NEW: Terminal UI**: Terminal profile management, PowerShell modules table, detected shells display
- **Enhanced Docs Viewer**: Home cards, improved search, markdown enhancements
- **Enhanced Downloads**: Batch import dialog for download tasks

### 2026-02-24 (v1.5.0)
- **NEW: Git Integration**: Full Git management with 17 commands (repo info, branches, tags, log, blame, stash, contributors)
- **NEW: Dart/Flutter Support**: FVM (Flutter Version Manager) + pub.dev package provider
- **NEW: Zig Support**: Zig version management via ziglang.org download index
- **NEW: Lua Support**: LuaRocks package manager for Lua modules
- **NEW: MSVC Detection**: Visual Studio Build Tools detection via vswhere.exe (Windows)
- **NEW: MSYS2 Support**: MSYS2 pacman package manager for Windows
- **NEW: Manifest System**: cognia.toml project manifest (read/init)
- **NEW Providers**: git, fvm, pub_dev, luarocks, msvc, msys2, zig (7 new)
- **Updated provider count**: 55 providers (previously 48)
- **NEW: Git Page**: Dedicated Git repository management UI at `/git`
- **Updated command count**: 300+ Tauri commands across 21 modules (previously 260+)
- **Updated language support**: 31 languages/environments (previously 11)
- **Updated system detection**: 28 SystemEnvironmentType variants (previously 11)
- **Updated hooks**: 32 hooks (new: use-git, use-network)
- **Updated stores**: 10 Zustand stores (added changelog)
- **Updated routes**: 17 pages (added git)

### 2026-02-23 (v1.4.0)
- **NEW: WSL Management**: Full Windows Subsystem for Linux management (install, export/import, config, terminal, networking, filesystem)
- **NEW: Onboarding System**: First-run onboarding wizard with guided tour overlay
- **NEW: Docs Viewer**: Built-in documentation browser at `/docs` with Markdown rendering, TOC, sidebar navigation
- **NEW: GitLab Integration**: GitLab releases download support alongside GitHub
- **NEW: Launch/Shim/PATH System**: Environment activation, shim creation, PATH management commands
- **NEW: Frameless Window & Titlebar**: Custom frameless window with drag regions, maximize padding for Windows
- **NEW: Kotlin Support**: Kotlin language management via SDKMAN
- **NEW Providers**: asdf, bun, conan, conda, gem, gitlab, macports, mise, nix, pipx, podman, volta, wsl, xmake (14 new)
- **Provider audit**: Complete audit and bugfix pass across all 48 providers
- **Updated provider count**: 48 providers (previously 40+)
- **Updated command count**: 260+ Tauri commands across 20 modules (previously 120+)
- **Updated core modules**: 12 (added eol, history, project_env_detect)
- **Updated hooks**: 35+ hooks (previously 30)
- **Updated stores**: 8 Zustand stores (added dashboard, onboarding, window-state)
- **Updated routes**: 16 pages (added docs, package detail, provider detail, wsl distro detail)
- **Updated test files**: 100+ test files (55+ component tests, 15+ hook tests, 7+ store tests)
- **New dependencies**: @tanstack/react-query, @dnd-kit/core, react-markdown, rehype-highlight, rehype-slug, remark-gfm, sonner

### 2026-02-05 (v1.3.0)
- **NEW: Health Check System**: Environment and system health diagnostics with issue detection and remediation
- **NEW: Profiles System**: Environment configuration snapshots for quick switching and sharing
- **NEW Providers**: deno, phpbrew, bundler, composer, dotnet, poetry for additional language ecosystems
- **Enhanced Provider Metadata**: RubyGems, NuGet, and Packagist now return detailed version info (release dates, download counts, yanked status)
- **Updated provider count**: 40+ providers (previously 35+)
- **Updated command count**: 120+ Tauri commands (previously 100+)
- **Updated hooks directory**: 30 hooks in hooks/ directory
- **Updated coverage**: 90% (270/300 files scanned)
- **New dependencies**: @tauri-apps/plugin-log 2.8.0, @tauri-apps/plugin-opener 2.5.3, ts-jest 29.4.6

### 2026-02-04
- **NEW: Download Management System**: Queue-based download manager with throttling, progress tracking, and SQLite history persistence
- **NEW: System Tray**: Multi-language tray with dynamic icon states, quick actions, and autostart support
- **NEW: Command Palette**: Global command search with Ctrl+K / Cmd+K shortcut
- **NEW: Custom Detection System**: User-defined version detection rules with 9 extraction strategies
- **NEW: Enhanced Cache**: Cache system with trash support, cleanup history tracking, and preview functionality
- **NEW: Log Panel**: Real-time log monitoring with filtering, search, and export capabilities
- **NEW Providers**: rbenv, sdkman, goenv for Ruby, Java/JDK, and Go version management

### 2026-01-16
- Added llmdoc/ documentation index system
- Centralized documentation navigation

### 2026-01-15
- Initial AI context documentation system created
- Complete architecture scan and documentation
- Module-level documentation generated for frontend, backend, and specs

---

## Project Overview

CogniaLauncher is a **cross-platform environment and package manager** with a modern graphical interface. Built with Next.js 16.2 (React 19.2) + Tauri 2.10 + TypeScript 6.0 + Tailwind CSS v4 + shadcn/ui + Zustand.

**Dual Runtime Model:**

- **Web mode** (`pnpm dev`): Next.js dev server at <http://localhost:3000>
- **Desktop mode** (`pnpm tauri dev`): Tauri wraps Next.js in a native window

The project provides unified management for:
- **Development Environments**: Node.js (nvm/fnm/volta/bun), Python (pyenv/conda/mise), Rust (rustup), Go (goenv), Ruby (rbenv), Java/Kotlin (SDKMAN), PHP (phpbrew), Deno, .NET, plus polyglot managers (asdf, mise)
- **Package Providers**: npm, pnpm, yarn, bun, pip, uv, poetry, pipx, cargo, gem, bundler, composer, dotnet, conda, Chocolatey, Scoop, winget, Homebrew, MacPorts, apt, dnf, pacman, zypper, apk, snap, flatpak, Nix, vcpkg, Conan, Xmake, Docker, Podman, PSGallery, GitHub Releases, GitLab Releases, LuaRocks, MSVC, MSYS2 (55 providers)
- **Dart/Flutter**: FVM (version management), pub.dev (package management)
- **Zig**: Direct version management via ziglang.org
- **Git**: Repository inspection (branches, tags, log, blame, stash, contributors, LFS, advanced ops)
- **Core Features**: Cache management, dependency resolution, update checking, batch operations, download management, system tray, custom version detection, health checks, profiles, WSL management, onboarding, built-in docs viewer, launch/shim/PATH management, project manifest, toolbox, plugin system, terminal management, environment variables UI

---

## Module Structure

```mermaid
graph TD
    A["(根) CogniaLauncher"] --> B["app/ - 前端路由"]
    A --> C["components/ - UI 组件"]
    A --> D["lib/ - 工具与状态"]
    A --> E["src-tauri/ - Rust 后端"]
    A --> F["openspec/ - 规范文档"]
    A --> G["llmdoc/ - 文档系统"]
    A --> H["plugin-sdk-ts/ - 插件 SDK"]
    A --> I["plugins/ - 内置插件"]

    B --> B1["page.tsx - 仪表板"]
    B --> B2["environments/ - 环境管理"]
    B --> B3["packages/ - 包管理"]
    B --> B4["providers/ - 提供商配置"]
    B --> B5["cache/ - 缓存管理"]
    B --> B6["settings/ - 应用设置"]
    B --> B7["downloads/ - 下载管理"]
    B --> B8["logs/ - 日志查看"]
    B --> B9["about/ - 关于页面"]
    B --> B10["wsl/ - WSL 管理"]
    B --> B11["docs/ - 文档查看"]
    B --> B12["envvar/ - 环境变量"]
    B --> B13["health/ - 健康检查"]
    B --> B14["terminal/ - 终端管理"]
    B --> B15["toolbox/ - 工具箱"]
    B --> B16["git/ - Git 管理"]

    C --> C1["ui/ - shadcn/ui 组件"]
    C --> C2["dashboard/ - 仪表板组件"]
    C --> C3["environments/ - 环境组件"]
    C --> C4["packages/ - 包组件"]
    C --> C5["settings/ - 设置组件"]
    C --> C6["layout/ - 布局组件"]
    C --> C7["log/ - 日志组件"]
    C --> C8["downloads/ - 下载组件"]
    C --> C9["providers/ - 上下文提供者"]
    C --> C10["wsl/ - WSL 组件"]
    C --> C11["onboarding/ - 引导组件"]
    C --> C12["provider-management/ - 提供商管理"]
    C --> C13["docs/ - 文档组件"]
    C --> C14["envvar/ - 环境变量组件"]
    C --> C15["feedback/ - 反馈组件"]
    C --> C16["health/ - 健康检查组件"]
    C --> C17["plugin/ - 插件组件"]
    C --> C18["terminal/ - 终端组件"]
    C --> C19["toolbox/ - 工具箱组件"]

    D --> D1["stores/ - Zustand 存储 (18)"]
    D --> D2["hooks/ - React Hooks (功能域分组)"]
    D --> D3["tauri.ts - Tauri API 绑定"]
    D --> D4["docs/ - 文档内容"]
    D --> D5["constants/ - 常量定义"]
    D --> D6["git/ - Git 工具"]
    D --> D7["settings/ - 设置工具"]
    D --> D8["terminal/ - 终端工具"]
    D --> D9["toolbox/ - 工具箱工具"]
    D --> D10["validation/ - 验证工具"]
    D --> D11["wsl/ - WSL 工具"]

    E --> E1["commands/ - Tauri 命令 (38 模块)"]
    E --> E2["core/ - 核心逻辑 (15 模块)"]
    E --> E3["provider/ - 提供商实现 (55 providers)"]
    E --> E4["cache/ - 缓存管理"]
    E --> E5["download/ - 下载管理器"]
    E --> E6["config/ - 配置"]
    E --> E7["platform/ - 平台抽象"]
    E --> E8["resolver/ - 依赖解析"]
    E --> E9["tray.rs - 系统托盘"]

    F --> F1["specs/ - 功能规范"]
    F --> F2["changes/ - 变更提案"]

    click E "./src-tauri/CLAUDE.md" "查看 Tauri 后端文档"
    click F "./openspec/AGENTS.md" "查看 OpenSpec 指南"
    click G "./llmdoc/index.md" "查看文档索引"

    style A fill:#4f46e5,color:#fff
    style E fill:#ea580c,color:#fff
    style G fill:#059669,color:#fff
```

---

## Development Commands

```bash
# Frontend
pnpm dev              # Start Next.js dev server
pnpm build            # Build for production (outputs to out/)
pnpm start            # Serve production build
pnpm lint             # Run ESLint
pnpm lint --fix       # Auto-fix ESLint issues

# Testing (Jest 30 multi-project)
pnpm test             # Run all Jest tests (excludes all-coverage project)
pnpm test:watch       # Run tests in watch mode
pnpm test:coverage    # Run tests with full coverage report
pnpm test:project     # Run project tests (non-coverage)
pnpm test:project:coverage # Run project tests with coverage

# Scoped test projects
pnpm test:git:coverage        # Git module tests with coverage
pnpm test:settings            # Settings module tests
pnpm test:settings:coverage   # Settings module with coverage
pnpm test:dashboard           # Dashboard module tests
pnpm test:dashboard:coverage  # Dashboard module with coverage
pnpm test:docs                # Docs module tests
pnpm test:docs:coverage       # Docs module with coverage
pnpm test:environments        # Environments module tests
pnpm test:environments:coverage # Environments module with coverage
pnpm test:lib                 # Core lib tests
pnpm test:lib:coverage        # Core lib with coverage
pnpm test:wsl                 # WSL module tests
pnpm test:wsl:coverage        # WSL module with coverage

# Type checking
pnpm exec tsc --noEmit

# Desktop (Tauri)
pnpm tauri dev        # Dev mode with hot reload
pnpm tauri dev --debug # Dev mode with browser devtools
pnpm tauri build      # Build desktop installer
pnpm tauri info       # Check Tauri environment

# Add shadcn/ui components
pnpm dlx shadcn@latest add <component-name>

# Rust (in src-tauri/)
cargo check           # Check Rust code
cargo test            # Run Rust tests
cargo fmt             # Format Rust code
cargo clippy          # Run Rust linter

# Documentation validation
pnpm docs:validate    # Validate docs structure
pnpm docs:validate:warn # Warn-only mode

# Git integration validation
pnpm git:validate     # Validate Git integration

# Plugin management
pnpm plugins:build    # Build builtin plugins
pnpm plugins:checksums # Update plugin checksums
pnpm plugins:validate # Validate plugin suite (skip build)

# E2E Tests (Playwright)
pnpm test:e2e         # Run Playwright tests
pnpm test:e2e:ui      # Run with UI mode
pnpm test:e2e:headed  # Run in headed mode
```

---

## Architecture

### Frontend Structure

- `app/` - Next.js App Router — 24 pages with error boundaries and loading states
  - `page.tsx` - Dashboard overview (configurable workspace)
  - `environments/` - Environment management UI (list + `[envType]` detail)
  - `packages/` - Package management UI (list + `detail/` page)
  - `providers/` - Provider configuration UI (list + `[id]` detail)
  - `cache/` - Cache management UI (overview + `[cacheType]` detail)
  - `settings/` - Application settings UI
  - `downloads/` - Download management UI
  - `logs/` - Log viewer UI
  - `wsl/` - WSL distribution management (list + `distro/` detail)
  - `git/` - Git repository management UI
  - `docs/` - Built-in documentation viewer (`[[...slug]]` catch-all)
  - `envvar/` - Environment variables UI (shell profiles, PATH editor)
  - `health/` - Health check workspace UI
  - `terminal/` - Terminal profile management UI
  - `toolbox/` - Developer tools (password, UUID, color picker, hash, etc.)
  - `about/` - About page with system info and changelog
  - `error.tsx` - Route error boundary
  - `global-error.tsx` - Global error boundary
  - `loading.tsx` - Global loading state
  - `not-found.tsx` - 404 page
- `components/ui/` - shadcn/ui components using Radix UI + class-variance-authority
- `components/{feature}/` - Feature-specific components (21 directories)
  - `about/`, `cache/`, `dashboard/`, `docs/`, `downloads/`, `environments/`, `envvar/`, `feedback/`, `git/`, `health/`, `layout/`, `log/`, `onboarding/`, `packages/`, `plugin/`, `provider-management/`, `providers/`, `settings/`, `terminal/`, `toolbox/`, `ui/`, `wsl/`
- `components/providers/` - Context providers
  - `theme-provider.tsx`, `locale-provider.tsx`, `log-provider.tsx`, `tray-provider.tsx`
- `lib/utils.ts` - `cn()` utility (clsx + tailwind-merge)
- `lib/stores/` - Zustand state stores (18 stores)
  - `packages.ts`, `environment.ts`, `settings.ts`, `appearance.ts`, `download.ts`, `log.ts`, `dashboard.ts`, `onboarding.ts`, `window-state.ts`, `changelog.ts`, `feedback.ts`, `git.ts`, `health-check.ts`, `plugin.ts`, `terminal.ts`, `toolbox.ts`, `wsl.ts`
- `lib/docs/` - Documentation content and navigation utilities
- `lib/constants/` - Application constants
- `lib/git/` - Git utilities
- `lib/settings/` - Settings utilities
- `lib/sidebar/` - Sidebar configuration
- `lib/terminal/` - Terminal utilities
- `lib/theme/` - Theme utilities
- `lib/toolbox/` - Toolbox utilities
- `lib/validation/` - Validation schemas
- `lib/wsl/` - WSL utilities
- `hooks/` - Custom React hooks organized by functional domain (22 directories, 80+ hook files)
  - `about/`: `use-about-data`, `use-changelog`, `use-system-info-display`
  - `cache/`: `use-cache-detail`, `use-cache-page`, `use-external-cache`, `use-scan-progress`
  - `dashboard/`: `use-dashboard-insights`, `use-dashboard-search`
  - `desktop/`: `use-app-init`, `use-auto-update`, `use-cli-args`, `use-desktop-action-executor`, `use-global-shortcuts`, `use-tray-sync`, `use-window-controls`
  - `docs/`: `use-active-heading`
  - `downloads/`: `use-asset-matcher`, `use-downloads`, `use-github-downloads`, `use-gitlab-downloads`
  - `environments/`: `use-auto-version`, `use-brew`, `use-conda`, `use-environment-detection`, `use-environment-workflow`, `use-environments`, `use-eol`, `use-go`, `use-launch`, `use-macports`, `use-migrate-packages`, `use-profiles`, `use-rustup`, `use-shim`, `use-update-checker`, `use-version-browser`, `use-winget`
  - `envvar/`: `use-envvar`
  - `feedback/`: `use-feedback`
  - `git/`: `use-git`, `use-git-advanced`, `use-git-lfs`
  - `health/`: `use-health-check`
  - `logs/`: `use-logs`
  - `onboarding/`: `use-onboarding`, `use-onboarding-hydration`
  - `packages/`: `use-installed-filter`, `use-package-export`, `use-package-updates`, `use-packages`, `use-search-history`
  - `plugins/`: `use-plugin-ui-effects`, `use-plugins`
  - `providers/`: `use-provider-detail`, `use-provider-filters`, `use-provider-status`
  - `settings/`: `use-appearance-config-sync`, `use-background-image`, `use-backup`, `use-path-validation`, `use-proxy-tools`, `use-settings`, `use-settings-search`, `use-settings-shortcuts`, `use-tray-autostart`, `use-tray-menu`, `use-unsaved-changes`
  - `shared/`: `use-clipboard`, `use-keyboard-shortcuts`, `use-mobile`, `use-network`
  - `terminal/`: `use-terminal`
  - `toolbox/`: `use-clipboard-detect`, `use-tool-history`, `use-tool-io`, `use-tool-preferences`, `use-tool-progress`, `use-toolbox`, `use-toolbox-import-export`, `use-toolbox-marketplace`, `use-toolbox-recommendations`, `use-toolbox-selection`
  - `wsl/`: `use-wsl`, `use-wsl-information`, `use-wsl-status`
- `i18n/`, `messages/` - Internationalization (en.json + zh.json, 1700+ keys each)

### Tauri Integration

- `src-tauri/` - Rust backend
  - `tauri.conf.json` - Config pointing `frontendDist` to `../out`
  - `beforeDevCommand`: runs `pnpm dev`
  - `beforeBuildCommand`: runs `pnpm build`
  - `src/` - Rust source code
    - `commands/` - Tauri command handlers (38 modules, 380+ commands)
      - `backup`, `batch`, `brew`, `cache`, `conda`, `config`, `custom_detection`, `diagnostic`, `download`, `environment`, `envvar`, `feedback`, `fs_utils`, `git`, `github`, `gitlab`, `health_check`, `launch`, `log`, `macports`, `manifest`, `package`, `pipx`, `plugin`, `poetry`, `profiles`, `search`, `secrets`, `shim`, `terminal`, `toolbox`, `updater`, `uv`, `window_effect`, `window_effect_support`, `winget`, `wsl`, `xmake`
    - `core/` - Core business logic (15 modules)
      - `batch`, `custom_detection`, `environment`, `eol`, `health_check`, `history`, `installer`, `orchestrator`, `profiles`, `project_env_detect`, `shim`, `system_info`, `terminal`, `validation`
    - `provider/` - Provider implementations (55 providers + 7 infra files)
    - `cache/` - Cache management (SQLite + JSON)
    - `download/` - Download manager with queue and throttling
    - `config/` - Configuration
    - `platform/` - Platform abstraction
    - `resolver/` - Dependency resolution
    - `tray.rs` - System tray (multi-language, notifications, autostart)

See [Tauri Backend Documentation](./src-tauri/CLAUDE.md) for detailed backend architecture.

### Styling System

- **Tailwind v4** via PostCSS (`@tailwindcss/postcss`)
- CSS variables for theme colors (oklch color space) in `globals.css`
- Dark mode: class-based (apply `.dark` to parent element)
- Custom variant: `@custom-variant dark (&:is(.dark *))`
- `tw-animate-css` for Tailwind animations

### Path Aliases

`@/components`, `@/lib`, `@/utils`, `@/ui`, `@/hooks` - all configured in tsconfig.json and components.json

### Workspaces

```json
"workspaces": [
  "plugin-sdk-ts",
  "plugin-sdk-ts/examples/*",
  "plugins/typescript/*"
]
```

---

## Code Patterns

```tsx
// Always use cn() for conditional classes
import { cn } from "@/lib/utils"
cn("base-classes", condition && "conditional", className)

// Button composition with asChild
<Button asChild>
  <Link href="/path">Click me</Link>
</Button>

// Barrel imports via functional domain indexes
import { useDashboardSearch } from "@/hooks/dashboard"
import { useTerminalStore } from "@/lib/stores"
```

---

## Module Index

| Module | Path | Description | Documentation |
|--------|------|-------------|---------------|
| Frontend | `app/`, `components/`, `lib/` | Next.js 16 + React 19 UI (24 pages) | Below |
| Tauri Backend | `src-tauri/` | Rust backend with 55 providers, 380+ commands | [View](./src-tauri/CLAUDE.md) |
| OpenSpec | `openspec/` | Feature specifications | [AGENTS.md](./openspec/AGENTS.md) |
| LLMDoc | `llmdoc/` | Documentation system | [index.md](./llmdoc/index.md) |
| Plugin SDK | `plugin-sdk-ts/` | TypeScript plugin SDK | [SDK Docs](./plugin-sdk-ts/README.md) |
| Plugins | `plugins/typescript/` | Built-in TypeScript plugins | [Plugin Guide](./llmdoc/guides/plugin-system.md) |

### Frontend Routes

| Route | Path | Purpose |
|-------|------|---------|
| Dashboard | `app/page.tsx` | Overview with stats cards and configurable workspace |
| Environments | `app/environments/page.tsx` | Version management UI |
| Environment Detail | `app/environments/[envType]/page.tsx` | Per-language environment detail |
| Packages | `app/packages/page.tsx` | Package search and install |
| Package Detail | `app/packages/detail/page.tsx` | Package detail view |
| Providers | `app/providers/page.tsx` | Provider management |
| Provider Detail | `app/providers/[id]/page.tsx` | Per-provider detail/config |
| Cache | `app/cache/page.tsx` | Cache management interface |
| Cache Detail | `app/cache/[cacheType]/page.tsx` | Per-cache-type detail |
| Settings | `app/settings/page.tsx` | Application settings |
| Downloads | `app/downloads/page.tsx` | Download management |
| WSL | `app/wsl/page.tsx` | WSL distribution management |
| WSL Distro Detail | `app/wsl/distro/page.tsx` | WSL distro detail (filesystem, network, services, terminal) |
| Logs | `app/logs/page.tsx` | Log viewer |
| Docs | `app/docs/[[...slug]]/page.tsx` | Built-in documentation viewer |
| Git | `app/git/page.tsx` | Git repository management |
| Environment Variables | `app/envvar/page.tsx` | Shell profiles and PATH editor |
| Health Check | `app/health/page.tsx` | System health diagnostics workspace |
| Terminal | `app/terminal/page.tsx` | Terminal profile management |
| Toolbox | `app/toolbox/page.tsx` | Developer tools suite (67 built-in tools) |
| Toolbox Detail | `app/toolbox/[toolId]/page.tsx` | Individual tool page |
| Toolbox Market | `app/toolbox/market/page.tsx` | Toolbox marketplace |
| Toolbox Plugins | `app/toolbox/plugins/page.tsx` | Plugin management |
| About | `app/about/page.tsx` | System info and updates |

### Key Components

| Component | Path | Purpose |
|-----------|------|---------|
| AppShell | `components/app-shell.tsx` | Main layout wrapper with frameless window support |
| AppSidebar | `components/app-sidebar.tsx` | Navigation sidebar |
| Titlebar | `components/layout/titlebar.tsx` | Custom frameless titlebar with window controls |
| CommandPalette | `components/command-palette.tsx` | Global command search (Ctrl+K) |
| OnboardingWizard | `components/onboarding/onboarding-wizard.tsx` | First-run onboarding |
| TourOverlay | `components/onboarding/tour-overlay.tsx` | Guided tour overlay |
| TrayProvider | `components/providers/tray-provider.tsx` | System tray sync |
| ProviderCard | `components/provider-management/provider-card.tsx` | Provider display/management |
| WslDistroCard | `components/wsl/wsl-distro-card.tsx` | WSL distro display |
| WslDistroDetailPage | `components/wsl/wsl-distro-detail-page.tsx` | WSL distro detail (overview, filesystem, network, services, terminal) |
| MarkdownRenderer | `components/docs/markdown-renderer.tsx` | Markdown rendering for docs viewer |
| StatsCard | `components/dashboard/stats-card.tsx` | Dashboard stat display |
| WidgetGrid | `components/dashboard/widget-grid.tsx` | Dashboard widget grid (drag-and-drop) |
| LogPanel | `components/log/log-panel.tsx` | Real-time log viewer |
| EnvvarEditor | `components/envvar/` | Environment variables editor |
| HealthCheckWorkspace | `components/health/` | Health check diagnostics UI |
| TerminalManager | `components/terminal/` | Terminal profile management |
| ToolboxSuite | `components/toolbox/` | Developer tools (password, UUID, hash, etc.) |
| PluginManager | `components/plugin/` | Plugin registry and UI rendering |

### State Management

| Store | Path | Purpose |
|-------|------|---------|
| usePackageStore | `lib/stores/packages.ts` | Package state management |
| useEnvironmentStore | `lib/stores/environment.ts` | Environment state |
| useSettingsStore | `lib/stores/settings.ts` | Settings state |
| useDownloadStore | `lib/stores/download.ts` | Download state |
| useLogStore | `lib/stores/log.ts` | Log state |
| useAppearanceStore | `lib/stores/appearance.ts` | Theme/appearance state (chart color themes) |
| useDashboardStore | `lib/stores/dashboard.ts` | Dashboard widget layout and customization |
| useOnboardingStore | `lib/stores/onboarding.ts` | Onboarding wizard progress |
| useWindowStateStore | `lib/stores/window-state.ts` | Window state (maximized, fullscreen, focused) |
| useChangelogStore | `lib/stores/changelog.ts` | Changelog data and display state |
| useFeedbackStore | `lib/stores/feedback.ts` | User feedback state |
| useGitStore | `lib/stores/git.ts` | Git repository state |
| useHealthCheckStore | `lib/stores/health-check.ts` | Health check results state |
| usePluginStore | `lib/stores/plugin.ts` | Plugin registry and runtime state |
| useTerminalStore | `lib/stores/terminal.ts` | Terminal profile state |
| useToolboxStore | `lib/stores/toolbox.ts` | Toolbox preferences and tool state |
| useWslStore | `lib/stores/wsl.ts` | WSL distribution state |

---

## Testing Strategy

| Tool | Purpose | Configuration |
|------|---------|---------------|
| **Jest 30** | Test runner | `jest.config.ts` + `jest.shared.mts` |
| **Testing Library** | Component testing | `@testing-library/react` |
| **jsdom** | DOM environment | `jest.setup.ts` |
| **Playwright** | E2E testing | `playwright.config.ts` |

### Jest Multi-Project Configuration

Tests are organized into scoped projects with per-project coverage thresholds:

| Project | Paths | Threshold |
|---------|-------|-----------|
| dashboard | `app/page`, `components/dashboard/`, `hooks/dashboard/` | 90% branches/functions/lines/statements |
| docs | `app/docs/`, `components/docs/`, `hooks/docs/`, `lib/docs/` | 90% |
| git | `app/git/`, `components/git/`, `hooks/git/`, `lib/git/` | 90% |
| settings | `app/settings/`, `components/settings/`, `hooks/settings/` | 85% |
| environments | `app/environments/`, `components/environments/`, `hooks/environments/` | 85% |
| cache | `app/cache/`, `components/cache/`, `hooks/cache/`, `lib/cache/` | 85% |
| wsl | `app/wsl/`, `components/wsl/`, `hooks/wsl/`, `lib/wsl/` | 85% |
| core | `lib/` shared utilities | 70% |

### Coverage Thresholds (Global)

- Branches: 60%
- Functions: 60%
- Lines: 70%
- Statements: 70%

### Test Files

- Co-located: `*.test.ts` or `*.test.tsx` next to source
- **Frontend tests**: 590+ test files across app, components, hooks, lib/stores
- **Component tests**: 55+ files in `components/`
- **Hook tests**: 80+ files in `hooks/` (organized by functional domain)
- **Store tests**: 18 files in `lib/stores/` (including `__tests__/`)
- **Rust tests**: 1028+ unit tests across provider files

---

## Tech Stack

### Frontend

| Technology | Version | Purpose |
|------------|---------|---------|
| Next.js | 16.2.3 | React framework with App Router |
| React | 19.2.5 | UI library |
| TypeScript | 6.0.2 | Type-safe JavaScript |
| Tailwind CSS | 4.2.2 | Utility-first styling |
| shadcn/ui | 4.2.0 | Radix UI + CVA components |
| Zustand | 5.0.12 | State management |
| @tanstack/react-query | 5.99.0 | Server state management |
| next-intl | 4.9.1 | Internationalization |
| next-themes | 0.4.6 | Dark mode theming |
| cmdk | 1.1.1 | Command palette |
| @dnd-kit | 6.3.1 | Drag and drop (dashboard widgets) |
| react-markdown | 10.1.0 | Markdown rendering (docs viewer) |
| recharts | 3.8.1 | Charts and data visualization |
| sonner | 2.0.7 | Toast notifications |
| lucide-react | 1.8.0 | Icon library |
| monaco-editor | 0.55.1 | Code editor component |
| mermaid | 11.14.0 | Diagram rendering |
| tw-animate-css | 1.4.0 | Tailwind CSS animations |

### Backend

| Technology | Version | Purpose |
|------------|---------|---------|
| Tauri | 2.9.0 / 2.10.1 (API) | Desktop framework |
| Rust | 1.77.2+ | Backend language |
| Tokio | 1.45 | Async runtime |
| SQLx | 0.8 | Database (SQLite) |
| Serde | 1.0 | Serialization |
| tauri-plugin-stronghold | 2.3.1 | Secure storage |
| tauri-plugin-window-state | 2 | Window state persistence |
| tauri-plugin-autostart | 2 | Autostart management |
| tauri-plugin-notification | 2 | System notifications |
| tauri-plugin-updater | 2 | Auto-updater |

---

## Critical Notes

- **Always use pnpm** (lockfile present)
- **Tauri production builds require static export**: Add `output: "export"` to `next.config.ts` for `pnpm tauri build` to work
- **Rust toolchain**: Requires v1.77.2+ for Tauri builds
- shadcn/ui configured with "new-york" style and RSC mode
- **Static Export**: Output directory is `out/` (not `.next/`)
- **Security**: Use `.env.local` for secrets; only `NEXT_PUBLIC_*` exposed to browser
- **Tauri Security**: Minimize capabilities in `tauri.conf.json`
- **Workspaces**: Project uses pnpm workspaces for plugin-sdk-ts and plugins
- **Jest**: Multi-project configuration with scoped test runs per functional domain

---

## Coverage Report

### Scan Summary (2026-04-22)

| Metric | Value |
|--------|-------|
| Total Files (Estimated) | 600+ |
| Files Scanned | 580+ |
| Coverage | 95%+ |

### By Language

| Language | File Count |
|----------|------------|
| TypeScript/TSX | 350+ |
| Rust | 100+ |
| Markdown | 80+ |
| JSON | 30 |
| CSS | 15 |

### Test Infrastructure

| Area | Status | Details |
|------|--------|---------|
| Frontend Unit Tests | Active | Jest 30 + Testing Library, 590+ test files |
| Rust Unit Tests | Active | 1028+ provider tests, parsing tests across providers |
| CI/CD | Active | GitHub Actions workflow (`.github/workflows/ci.yml`) |
| E2E Tests | Active | Playwright 1.59+, 64+ tests across 17 spec files |

---

## AI Usage Guidelines

### When to Use This Context

Use this documentation when:
- Working on features or bug fixes
- Understanding the architecture
- Adding new providers or commands
- Modifying the UI components
- Setting up development environment
- Working with the plugin system or plugin SDK

### Common Tasks

**Add a new Tauri command:**
1. Add handler in `src-tauri/src/commands/{module}.rs`
2. Export from `src-tauri/src/commands/mod.rs`
3. Register in `src-tauri/src/lib.rs` `invoke_handler!`
4. Add TypeScript types in `lib/tauri.ts`

**Add a new UI page:**
1. Create `app/{feature}/page.tsx`
2. Add components in `components/{feature}/`
3. Create hooks in `hooks/{feature}/`
4. Add to sidebar navigation in `lib/sidebar/`
5. Add barrel exports to `hooks/{feature}/index.ts` and `lib/stores/index.ts`

**Add a new provider:**
1. Implement trait in `src-tauri/src/provider/{name}.rs`
2. Register in `src-tauri/src/provider/mod.rs`
3. Add to registry in `src-tauri/src/lib.rs`
4. Update spec in `openspec/specs/provider-system/`

**Integrate with system tray:**
1. Read [System Tray Integration Guide](./llmdoc/guides/system-tray-integration.md)
2. Use `use-tray-sync.ts` hook for state sync
3. Add tray settings in `components/settings/tray-settings.tsx`

**Integrate with download manager:**
1. Read [Downloads Integration Guide](./llmdoc/guides/downloads-integration.md)
2. Use `use-downloads.ts` hook for download operations
3. Access download store via `lib/stores/download.ts`

**Add command palette action:**
1. Read [Command Palette Actions Guide](./llmdoc/guides/command-palette-actions.md)
2. Update command palette configuration

**Use custom detection system:**
1. Define detection rules with file patterns and extraction strategies
2. Test rules using `custom_rule_test` command before saving
3. Import preset rules using `custom_rule_import_presets`
4. Detect versions using `custom_rule_detect` or `custom_rule_detect_all`

**Work with plugins:**
1. Read plugin SDK docs in `plugin-sdk-ts/`
2. Use `use-plugins.ts` hook for plugin operations
3. Access plugin store via `lib/stores/plugin.ts`
4. Build builtins with `pnpm plugins:build`

---

## Related Documentation

- [README.md](./README.md) - User-facing documentation
- [AGENTS.md](./AGENTS.md) - AI agent guidelines
- [OpenSpec AGENTS.md](./openspec/AGENTS.md) - Change proposal guidelines
- [Tauri Backend Docs](./src-tauri/CLAUDE.md) - Backend module documentation
- [LLMDoc Index](./llmdoc/index.md) - Complete documentation system

### Quick Links to Features

- [Downloads System Overview](./llmdoc/overview/downloads-system.md)
- [System Tray Overview](./llmdoc/overview/system-tray.md)
- [Command Palette Overview](./llmdoc/overview/command-palette.md)
- [Custom Detection System](./src-tauri/src/core/custom_detection.rs) - User-defined version detection rules
- [Log Panel Architecture](./llmdoc/architecture/log-panel-system.md)
- [Enhanced Cache System](./llmdoc/architecture/cache-system.md)
- WSL Management: `components/wsl/`, `hooks/wsl/`, `src-tauri/src/commands/wsl.rs`
- Onboarding: `components/onboarding/`, `hooks/onboarding/`, `lib/stores/onboarding.ts`
- Docs Viewer: `app/docs/`, `components/docs/`, `lib/docs/`
- GitLab Integration: `src-tauri/src/commands/gitlab.rs`, `hooks/downloads/use-gitlab-downloads.ts`
- Launch/Shim/PATH: `src-tauri/src/commands/launch.rs`, `hooks/environments/use-launch.ts`, `hooks/environments/use-shim.ts`
- Plugin System: `components/plugin/`, `hooks/plugins/`, `lib/stores/plugin.ts`, `plugin-sdk-ts/`
- Toolbox: `components/toolbox/`, `hooks/toolbox/`, `lib/stores/toolbox.ts`
- Terminal: `components/terminal/`, `hooks/terminal/`, `lib/stores/terminal.ts`
- Environment Variables: `components/envvar/`, `hooks/envvar/`
- Health Check: `components/health/`, `hooks/health/`, `lib/stores/health-check.ts`
