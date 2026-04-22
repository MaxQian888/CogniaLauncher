# CogniaLauncher

A cross-platform environment and package manager with a modern graphical interface. Built with **Next.js 16**, **React 19**, and **Tauri 2.9** for native desktop performance.

[中文文档](./README_zh.md)

## Features

- **Environment Management** - Manage Node.js (nvm/fnm/volta/bun), Python (pyenv/conda/mise/uv/poetry), Rust (rustup), Go (goenv), Ruby (rbenv), Java/Kotlin (SDKMAN), PHP (phpbrew), Deno, .NET, Zig, Dart/Flutter (FVM), Lua versions
- **Package Management** - Search, install, and update packages from 55 providers
- **Multi-Provider Support** - npm, pnpm, yarn, bun, pip, uv, poetry, pipx, cargo, gem, bundler, composer, dotnet, conda, Chocolatey, Scoop, winget, Homebrew, MacPorts, apt, dnf, pacman, zypper, apk, snap, flatpak, Nix, vcpkg, Conan, Xmake, Docker, Podman, GitHub/GitLab Releases, LuaRocks, PSGallery, and more
- **Cache Management** - SQLite + JSON dual-backend caching with cleanup tools and trash support
- **Configuration System** - Network settings, proxies, mirrors, security options, secret vault (Stronghold)
- **Cross-Platform** - Native desktop app for Windows, macOS, and Linux
- **Modern UI** - Frameless window with custom title bar, window effects (Mica/Acrylic/Vibrancy), built with shadcn/ui and Tailwind CSS v4
- **Internationalization** - Multi-language support (English, Chinese) via next-intl
- **Auto Update** - Built-in self-update system for the application
- **Batch Operations** - Perform bulk actions on environments and packages with progress tracking
- **Command Palette** - Quick access to all features via keyboard shortcuts
- **WSL Management** - Full Windows Subsystem for Linux management (Windows)
- **Download Manager** - Queue-based download system with throttling and history
- **Onboarding** - First-run wizard with guided tour for new users
- **Built-in Docs** - Integrated documentation viewer with Markdown rendering
- **Toolbox** - Built-in developer tools (password generator, UUID generator, color picker, timestamp converter, hash generator, Lorem generator)
- **Plugin System** - Extensible WASM plugin architecture with registry, manifest parsing, UI rendering, and marketplace
- **Environment Variables UI** - Shell profiles management, PATH editor, import/export, snapshot-based recovery
- **Terminal UI** - Terminal profile management, PowerShell modules table, detected shells display
- **Health Check** - Environment and system health diagnostics with issue detection and remediation
- **Crash Recovery** - Automatic crash detection and recovery dialog on restart
- **Feedback System** - In-app feedback collection and submission
- **Global Shortcuts** - System-wide keyboard shortcuts for quick actions
- **Testing** - Comprehensive test suite with Jest 30, Testing Library, Playwright E2E (24 spec files), and 270+ Rust unit tests

## Prerequisites

Before you begin, ensure you have the following installed:

### For Web Development

- **Node.js** 20.x or later ([Download](https://nodejs.org/))
- **pnpm** 8.x or later (recommended) or npm/yarn

  ```bash
  npm install -g pnpm
  ```

### For Desktop Development (Additional Requirements)

- **Rust** 1.77.2 or later ([Install](https://www.rust-lang.org/tools/install))

  ```bash
  # Verify installation
  rustc --version
  cargo --version
  ```

- **System Dependencies** (varies by OS):
  - **Windows**: Microsoft Visual Studio C++ Build Tools
  - **macOS**: Xcode Command Line Tools
  - **Linux**: See [Tauri Prerequisites](https://tauri.app/v1/guides/getting-started/prerequisites)

## Installation

1. **Clone the repository**

   ```bash
   git clone <your-repo-url>
   cd CogniaLauncher
   ```

2. **Install dependencies**

   ```bash
   pnpm install
   # or
   npm install
   # or
   yarn install
   ```

3. **Verify installation**

   ```bash
   # Check if Next.js is ready
   pnpm dev

   # Run tests
   pnpm test

   # Check if Tauri is ready (optional, for desktop development)
   pnpm tauri info
   ```

## Development

### Web Application Development

#### Start Development Server

```bash
pnpm dev
# or
npm run dev
```

This starts the Next.js development server at [http://localhost:3000](http://localhost:3000). The page auto-reloads when you edit files.

#### Key Development Files

- `app/page.tsx` - Dashboard with drag-and-drop widgets
- `app/environments/page.tsx` - Environment version management
- `app/environments/[envType]/page.tsx` - Per-language environment detail
- `app/packages/page.tsx` - Package search and installation
- `app/packages/detail/page.tsx` - Package detail view
- `app/providers/page.tsx` - Provider configuration
- `app/providers/[id]/page.tsx` - Provider detail and configuration
- `app/cache/page.tsx` - Cache management interface
- `app/cache/[cacheType]/page.tsx` - Per-cache-type detail
- `app/settings/page.tsx` - Application settings
- `app/about/page.tsx` - About page with system information
- `app/downloads/page.tsx` - Download management
- `app/wsl/page.tsx` - WSL distribution management (Windows)
- `app/wsl/distro/page.tsx` - WSL distro detail (filesystem, network, services, terminal)
- `app/logs/page.tsx` - Application logs viewer
- `app/docs/[[...slug]]/page.tsx` - Built-in documentation viewer
- `app/git/page.tsx` - Git repository management
- `app/health/page.tsx` - Health check diagnostics
- `app/envvar/page.tsx` - Environment variables management
- `app/terminal/page.tsx` - Terminal profile management
- `app/toolbox/page.tsx` - Developer tools
- `app/toolbox/market/page.tsx` - Plugin marketplace
- `app/toolbox/plugins/page.tsx` - Plugin management
- `components/ui/` - Reusable UI components (shadcn/ui)
- `lib/tauri.ts` - Tauri API bindings for Rust backend
- `hooks/` - React hooks organized by feature domain
- `lib/stores/` - Zustand state stores with persistence

### Desktop Application Development

#### Start Tauri Development Mode

```bash
pnpm tauri dev
```

This command:

1. Starts the Next.js development server
2. Launches the Tauri desktop application
3. Enables hot-reload for both frontend and Rust code

#### Tauri Development Files

- `src-tauri/src/main.rs` - Main Rust application entry point
- `src-tauri/src/lib.rs` - Rust library code with 750+ command registrations
- `src-tauri/tauri.conf.json` - Tauri configuration
- `src-tauri/Cargo.toml` - Rust dependencies

## Available Scripts

### Frontend Scripts

| Command | Description |
|---------|-------------|
| `pnpm dev` | Start Next.js development server on port 3000 |
| `pnpm build` | Build Next.js app for production (outputs to `out/` directory) |
| `pnpm start` | Start Next.js production server (after `pnpm build`) |
| `pnpm lint` | Run ESLint to check code quality |
| `pnpm lint --fix` | Auto-fix ESLint issues |
| `pnpm test` | Run Jest unit tests |
| `pnpm test:watch` | Run tests in watch mode |
| `pnpm test:coverage` | Run tests with coverage report |
| `pnpm test:project` | Run project-specific tests |
| `pnpm test:git:coverage` | Run Git integration tests with coverage |
| `pnpm test:settings` | Run settings module tests |
| `pnpm test:dashboard` | Run dashboard module tests |
| `pnpm test:docs` | Run docs module tests |
| `pnpm test:environments` | Run environments module tests |
| `pnpm test:lib` | Run core library tests |
| `pnpm test:wsl` | Run WSL module tests |
| `pnpm test:e2e` | Run Playwright E2E tests |
| `pnpm test:e2e:ui` | Run Playwright E2E tests with UI |
| `pnpm test:e2e:headed` | Run Playwright E2E tests in headed mode |
| `pnpm docs:validate` | Validate documentation integrity |
| `pnpm git:validate` | Validate Git integration |

### Tauri (Desktop) Scripts

| Command | Description |
|---------|-------------|
| `pnpm tauri dev` | Start Tauri development mode with hot-reload |
| `pnpm tauri build` | Build production desktop application |
| `pnpm tauri info` | Display Tauri environment information |
| `pnpm tauri icon` | Generate app icons from source image |
| `pnpm tauri --help` | Show all available Tauri commands |

### Plugin Scripts

| Command | Description |
|---------|-------------|
| `pnpm plugins:build` | Build built-in plugins |
| `pnpm plugins:checksums` | Update plugin checksums |
| `pnpm plugins:validate` | Validate plugin suite |

### Desktop CLI Quick Reference

You can run CLI subcommands through the desktop binary in headless mode:

```bash
pnpm tauri dev -- search react --limit 10 --json
```

Top-level commands:

- `search`
- `install` (`--provider`, `--force`)
- `uninstall` (`--provider`, `--force`)
- `list` (`--provider`, `--outdated`)
- `update`
- `info`
- `env`
- `config`
- `cache`
- `doctor`
- `providers`
- `backup`
- `profiles`
- `envvar`
- `log`
- `download`
- `plugin`
- `git`
- `toolbox`
- `terminal`

Environment subcommands:

- `env list`
- `env install <version> --type <env>`
- `env use <version> --type <env> [--local <path>]`
- `env detect [--type <env>] [--path <path>]`
- `env remove <version> --type <env> [--provider <id>]`
- `env resolve --type <env> [--path <path>]`

Config subcommands:

- `config get <key>`
- `config set <key> <value>`
- `config list`
- `config reset`
- `config export <file>`
- `config import <file>`

Backup subcommands (P0):

- `backup list`
- `backup create [--contents <type>...] [--note <text>]`
- `backup restore <path> [--contents <type>...]`
- `backup delete <path>`

Profiles subcommands (P0):

- `profiles list`
- `profiles get <id>`
- `profiles apply <id>`
- `profiles export <id> [--out <file>]`
- `profiles import <file>`
- `profiles create-from-current <name>`

Environment variable subcommands (P0):

- `envvar list`
- `envvar get <key> [--scope process|user|system]`
- `envvar set <key> <value> [--scope process|user|system]`
- `envvar remove <key> [--scope process|user|system]`
- `envvar list-persistent [--scope user|system]`
- `envvar set-persistent <key> <value> [--scope user|system]`
- `envvar remove-persistent <key> [--scope user|system]`
- `envvar export <file> [--scope ...] [--format dotenv|shell|fish|powershell|nushell]`
- `envvar import <file> [--scope process|user|system]`
- `envvar snapshot-list`
- `envvar snapshot-create [--scope user|system] [--mode manual|automatic] [--source-action <name>] [--note <text>]`
- `envvar snapshot-protection --action <name> [--scope user|system]`
- `envvar snapshot-preview <path> [--scope user|system ...]`
- `envvar snapshot-restore <path> [--scope user|system ...]`
- `envvar snapshot-delete <path>`

Envvar recovery notes:

- Risky persistent-scope workflows can create or reuse safety snapshots before mutations run.
- Restore is preview-first and only targets persistent `user` / `system` envvar state and PATH; `process` scope is diagnostic-only.
- Automatic safety snapshots are retention-managed separately from manual recovery points; manual snapshots remain until you delete them explicitly.

Log/diagnostic subcommands (P0):

- `log list`
- `log export [--file <name>] [--out <file>] [--format txt|json] [--search <text>] [--regex]`
- `log clear [--file <name>]`
- `log size`
- `log cleanup`

Download subcommands (P0):

- `download history-list [--limit <n>]`
- `download history-stats`
- `download history-clear [--days <n>]`
- `download history-remove <id>`
- `download queue-list`
- `download queue-stats`
- `download queue-pause <id>`
- `download queue-resume <id>`
- `download queue-cancel <id>`

Plugin subcommands:

- `plugin list`
- `plugin install <source>`
- `plugin uninstall <id>`
- `plugin enable <id>`
- `plugin disable <id>`
- `plugin info <id>`

Git subcommands:

- `git status`
- `git log`
- `git branch`
- `git remote`
- `git stash`
- `git config`

Toolbox subcommands:

- `toolbox list`
- `toolbox run <tool>`

Terminal subcommands:

- `terminal list`
- `terminal info`

CLI JSON contract (`--json`) example:

```json
{
  "ok": true,
  "command": "download.history-stats",
  "data": {
    "total_count": 12,
    "completed_count": 10
  }
}
```

CLI error contract example:

```json
{
  "ok": false,
  "command": "backup.restore",
  "error": {
    "kind": "usage",
    "message": "backup path is required"
  }
}
```

CLI staged rollout notes:

- P0 (completed): `backup`, `profiles`, `envvar`, `log`, `download`
- P1 (completed): `plugin`, `git`, `toolbox`, `terminal`
- P2 (planned): low-frequency or platform-sensitive advanced commands
- Compatibility contract: existing commands remain backward-compatible; standardized exit codes are `0` (success), `2` (usage failure), and `1` (runtime failure)

### Adding UI Components (shadcn/ui)

```bash
# Add a new component (e.g., Card)
pnpm dlx shadcn@latest add card

# Add multiple components
pnpm dlx shadcn@latest add button card dialog
```

## Project Structure

```text
CogniaLauncher/
├── app/                      # Next.js App Router (24 routes)
│   ├── page.tsx             # Dashboard overview
│   ├── environments/        # Environment management page
│   │   └── [envType]/       # Per-language environment detail
│   ├── packages/            # Package management page
│   │   └── detail/          # Package detail view
│   ├── providers/           # Provider configuration page
│   │   └── [id]/            # Provider detail and configuration
│   ├── cache/               # Cache management page
│   │   └── [cacheType]/     # Per-cache-type detail
│   ├── settings/            # Settings page
│   ├── about/               # About page with system information
│   ├── downloads/           # Download management page
│   ├── logs/                # Application logs viewer
│   ├── wsl/                 # WSL distribution management
│   │   └── distro/          # WSL distro detail
│   ├── git/                 # Git repository management
│   ├── health/              # Health check diagnostics
│   ├── envvar/              # Environment variables management
│   ├── terminal/            # Terminal profile management
│   ├── toolbox/             # Developer tools
│   │   ├── market/          # Plugin marketplace
│   │   └── plugins/         # Plugin management
│   ├── docs/                # Built-in documentation viewer
│   ├── layout.tsx           # Root layout with sidebar
│   └── globals.css          # Global styles
├── components/              # React components (30 directories)
│   ├── ui/                  # shadcn/ui components
│   ├── dashboard/           # Dashboard with drag-and-drop widgets
│   ├── environments/        # Environment cards and controls
│   ├── packages/            # Package list and search components
│   ├── provider-management/ # Provider cards, detail, toolbar
│   ├── downloads/           # Download management components
│   ├── wsl/                 # WSL distribution management
│   ├── onboarding/          # First-run wizard and tour
│   ├── docs/                # Documentation viewer components
│   ├── log/                 # Log viewer components
│   ├── settings/            # Settings panel components
│   ├── layout/              # Sidebar, titlebar, navigation
│   ├── git/                 # Git repository components
│   ├── health/              # Health check components
│   ├── envvar/              # Environment variable components
│   ├── terminal/            # Terminal configuration components
│   ├── toolbox/             # Developer tools components
│   ├── plugin/              # Plugin UI components
│   ├── feedback/            # Feedback system components
│   └── about/               # About page components
├── hooks/                   # React hooks (21 feature domains, 60+ hooks)
│   ├── about/               # About page hooks
│   ├── cache/               # Cache management hooks
│   ├── dashboard/           # Dashboard hooks
│   ├── desktop/             # Desktop integration hooks
│   ├── docs/                # Documentation hooks
│   ├── downloads/           # Download management hooks
│   ├── environments/        # Environment hooks
│   ├── envvar/              # Environment variable hooks
│   ├── feedback/            # Feedback hooks
│   ├── git/                 # Git management hooks
│   ├── health/              # Health check hooks
│   ├── logs/                # Log viewer hooks
│   ├── onboarding/          # Onboarding hooks
│   ├── packages/            # Package management hooks
│   ├── plugins/             # Plugin system hooks
│   ├── providers/           # Provider hooks
│   ├── settings/            # Settings hooks
│   ├── shared/              # Shared utility hooks
│   ├── terminal/            # Terminal hooks
│   ├── toolbox/             # Toolbox hooks
│   └── wsl/                 # WSL hooks
├── lib/                     # Utilities and state
│   ├── stores/              # Zustand stores with persistence (18 stores)
│   ├── theme/               # Theme configuration and utilities
│   ├── constants/           # Application constants
│   ├── tauri.ts             # Tauri API bindings
│   └── utils.ts             # Helper functions
├── messages/                 # i18n translation files
│   ├── en.json              # English translations
│   └── zh.json              # Chinese translations
├── src-tauri/               # Tauri/Rust backend
│   ├── src/
│   │   ├── commands/        # Tauri command handlers (37 modules, 750+ commands)
│   │   ├── core/            # Core environment/package/batch logic (12 modules)
│   │   ├── provider/        # Provider implementations (55 providers + infra)
│   │   ├── cache/           # SQLite + JSON cache management (10 modules)
│   │   ├── config/          # Configuration system
│   │   ├── download/        # Download manager (8 modules)
│   │   ├── platform/        # Platform abstraction layer (8 modules)
│   │   ├── resolver/        # Dependency resolution (4 modules)
│   │   ├── tray.rs          # System tray
│   │   └── lib.rs           # Main Tauri setup
│   ├── icons/               # Desktop app icons
│   └── tauri.conf.json      # Tauri configuration
├── plugin-sdk-ts/           # TypeScript plugin SDK
│   ├── src/                 # SDK source
│   └── examples/            # Example plugins
├── plugins/                 # Built-in plugins
│   ├── rust/                # Rust plugin examples
│   └── typescript/          # TypeScript plugin examples
├── llmdoc/                   # AI/LLM documentation
├── openspec/                # OpenSpec change management
├── e2e/                     # Playwright E2E tests (24 spec files)
├── jest.config.ts           # Jest test configuration
├── components.json          # shadcn/ui configuration
├── next.config.ts           # Next.js configuration
├── tsconfig.json            # TypeScript configuration
└── package.json             # Node.js dependencies
```

## Configuration

### Environment Variables

Create a `.env.local` file in the root directory for environment-specific variables:

```env
# Example environment variables
NEXT_PUBLIC_API_URL=https://api.example.com
NEXT_PUBLIC_APP_NAME=React Quick Starter

# Private variables (not exposed to browser)
DATABASE_URL=postgresql://...
API_SECRET_KEY=your-secret-key

# Optional: override dev asset origin (highest priority)
# Use full origin, e.g. http://localhost:3100
NEXT_DEV_ORIGIN=http://localhost:3100

# Optional: Tauri dev host/port for assetPrefix auto-resolution
TAURI_DEV_HOST=localhost
TAURI_DEV_PORT=3100
```

**Important**:

- Only variables prefixed with `NEXT_PUBLIC_` are exposed to the browser
- Never commit `.env.local` to version control
- Use `.env.example` to document required variables
- In development, asset URL resolution priority is `NEXT_DEV_ORIGIN` > `TAURI_DEV_HOST + (TAURI_DEV_PORT | PORT | npm_config_port | 3000)`
- Non-Tauri web development falls back to relative assets (no forced cross-port asset prefix)

### Tauri Configuration

Edit `src-tauri/tauri.conf.json` to customize your desktop app:

```json
{
  "productName": "CogniaLauncher",         // App name
  "version": "0.1.0",                      // App version
  "identifier": "com.cognia.launcher",     // Unique app identifier
  "build": {
    "frontendDist": "../out",              // Next.js build output
    "devUrl": "http://localhost:3000"      // Dev server URL
  },
  "app": {
    "windows": [{
      "title": "CogniaLauncher",           // Window title
      "width": 1024,                       // Default width
      "height": 768,                       // Default height
      "resizable": true,                   // Allow resizing
      "fullscreen": false                  // Start fullscreen
    }]
  }
}
```

### Path Aliases

Configured in `components.json` and `tsconfig.json`:

```typescript
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
```

Available aliases:

- `@/components` → `components/`
- `@/lib` → `lib/`
- `@/ui` → `components/ui/`
- `@/hooks` → `hooks/`
- `@/utils` → `lib/utils.ts`

### Tailwind CSS Configuration

The project uses Tailwind CSS v4 with:

- CSS variables for theming (defined in `app/globals.css`)
- Dark mode support via `class` strategy
- Custom color palette using CSS variables
- shadcn/ui styling system

## Building for Production

### Build Web Application

```bash
# Build static export
pnpm build

# Output directory: out/
# Deploy the out/ directory to any static hosting service
```

The build creates a static export in the `out/` directory, optimized for production.

### Build Desktop Application

```bash
# Build for current platform
pnpm tauri build

# Output locations:
# - Windows: src-tauri/target/release/bundle/msi/
# - macOS: src-tauri/target/release/bundle/dmg/
# - Linux: src-tauri/target/release/bundle/appimage/
```

Build options:

```bash
# Build for specific target
pnpm tauri build --target x86_64-pc-windows-msvc

# Build with debug symbols
pnpm tauri build --debug

# Build without bundling
pnpm tauri build --bundles none
```

## Deployment

### Web Deployment

#### Vercel (Recommended)

1. Push your code to GitHub/GitLab/Bitbucket
2. Import project on [Vercel](https://vercel.com/new)
3. Vercel auto-detects Next.js and deploys

#### Netlify

```bash
# Build command
pnpm build

# Publish directory
out
```

#### Static Hosting (Nginx, Apache, etc.)

1. Build the project: `pnpm build`
2. Upload the `out/` directory to your server
3. Configure server to serve static files

### Desktop Deployment

#### Windows

- Distribute the `.msi` installer from `src-tauri/target/release/bundle/msi/`
- Users run the installer to install the application

#### macOS

- Distribute the `.dmg` file from `src-tauri/target/release/bundle/dmg/`
- Users drag the app to Applications folder
- **Note**: For distribution outside the App Store, you need to sign the app with an Apple Developer certificate

#### Linux

- Distribute the `.AppImage` from `src-tauri/target/release/bundle/appimage/`
- Users make it executable and run: `chmod +x app.AppImage && ./app.AppImage`
- Alternative formats: `.deb` (Debian/Ubuntu), `.rpm` (Fedora/RHEL)

#### Code Signing (Recommended for Production)

- **Windows**: Use a code signing certificate
- **macOS**: Requires Apple Developer account and certificate
- **Linux**: Optional, but recommended for distribution

See [Tauri Distribution Guide](https://tauri.app/v1/guides/distribution/) for detailed instructions.

## Development Workflow

### Typical Development Cycle

1. **Start development server**

   ```bash
   pnpm dev  # For web development
   # or
   pnpm tauri dev  # For desktop development
   ```

2. **Make changes**
   - Edit files in `app/`, `components/`, or `lib/`
   - Changes auto-reload in the browser/desktop app

3. **Add new components**

   ```bash
   pnpm dlx shadcn@latest add [component-name]
   ```

4. **Lint your code**

   ```bash
   pnpm lint
   ```

5. **Build and test**

   ```bash
   pnpm build  # Test web build
   pnpm tauri build  # Test desktop build
   ```

### Best Practices

- **Code Style**: Follow ESLint rules (`pnpm lint`)
- **Testing**: Write tests for new features (`pnpm test`)
- **Commits**: Use conventional commits (feat:, fix:, docs:, etc.)
- **Components**: Keep components small and reusable
- **State**: Use Zustand stores in `lib/stores/` for global state
- **Hooks**: Use custom hooks in `hooks/` for Tauri API interactions
- **Backend**: Add new Rust commands in `src-tauri/src/commands/`
- **Styling**: Use Tailwind utility classes, avoid custom CSS when possible
- **i18n**: Add translations in `messages/en.json` and `messages/zh.json`

## Troubleshooting

### Common Issues

**Port 3000 already in use**

```bash
# Kill the process using port 3000
# Windows
netstat -ano | findstr :3000
taskkill /PID <PID> /F

# macOS/Linux
lsof -ti:3000 | xargs kill -9
```

**Tauri build fails**

```bash
# Check Tauri environment
pnpm tauri info

# Update Rust
rustup update

# Clean build cache
cd src-tauri
cargo clean
```

**Module not found errors**

```bash
# Clear Next.js cache
rm -rf .next

# Reinstall dependencies
rm -rf node_modules pnpm-lock.yaml
pnpm install
```

## Learn More

### Next.js Resources

- [Next.js Documentation](https://nextjs.org/docs) - Learn about Next.js features and API
- [Learn Next.js](https://nextjs.org/learn) - Interactive Next.js tutorial
- [Next.js GitHub](https://github.com/vercel/next.js) - Next.js repository

### Tauri Resources

- [Tauri Documentation](https://tauri.app/) - Official Tauri documentation
- [Tauri API Reference](https://tauri.app/v1/api/js/) - JavaScript API reference
- [Tauri GitHub](https://github.com/tauri-apps/tauri) - Tauri repository

### UI & Styling

- [shadcn/ui](https://ui.shadcn.com/) - Component library documentation
- [Tailwind CSS](https://tailwindcss.com/docs) - Tailwind CSS documentation
- [Radix UI](https://www.radix-ui.com/) - Radix UI primitives

### State Management

- [Zustand](https://zustand-demo.pmnd.rs/) - Zustand documentation

## Contributing

Contributions are welcome! Please follow these steps:

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/amazing-feature`)
3. Commit your changes (`git commit -m 'feat: add amazing feature'`)
4. Push to the branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

## License

This project is open source and available under the [MIT License](LICENSE).

## Support

If you encounter any issues or have questions:

- Check the [Troubleshooting](#troubleshooting) section
- Review [Next.js Documentation](https://nextjs.org/docs)
- Review [Tauri Documentation](https://tauri.app/)
- Open an issue on GitHub
