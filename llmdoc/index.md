# CogniaLauncher 文档索引

> Last Updated: 2026-04-22 | v1.9.0

本文档提供 CogniaLauncher 项目的 AI 上下文文档导航索引。

## 快速查找 v1.9.0 新增内容

| 类型 | 描述 |
|------|------|
| 功能 | Dashboard 重构：可配置工作区、启动扫描、交互式桌面就绪追踪 |
| 功能 | 错误边界与加载态：所有 24 个前端路由的 per-route error boundary 和 loading skeleton |
| 功能 | 统一导出入口：`lib/`、`hooks/`、`components/` 的 barrel exports |
| 功能 | Terminal Store 与 UI：`useTerminalStore` 和终端管理能力 |
| 功能 | Plugin SDK 治理： marketplace 扩展、插件构建/验证/校验和脚本 |
| 功能 | Provider 诊断：共享契约和状态过滤 |
| 功能 | Workspace 重组：Hooks 按功能域重组（desktop、shared、envvar、health、plugins、terminal、toolbox） |
| 功能 | 崩溃恢复：自动崩溃检测和重启恢复对话框 |
| 功能 | 反馈系统：应用内反馈收集和提交 |
| 功能 | 全局快捷键：系统级键盘快捷键 |
| 功能 | 窗口效果：Mica/Acrylic/Vibrancy 原生窗口透明效果 |
| 功能 | 加密保险库：Stronghold 加密凭证存储 |
| 增强 | Next.js 16.2.3, React 19.2.5, TypeScript 6.0.2, Tailwind CSS 4.2.2 |
| 增强 | 750+ Tauri 命令（跨 37 个模块） |
| 增强 | 60+ Hooks（21 个功能域），18 个 Zustand Stores，30 个组件目录 |
| 增强 | Jest 多项目配置：按功能域的测试项目和覆盖率阈值 |
| 增强 | Playwright E2E：24 个 spec 文件 |

---

## v1.9.0 更新内容 (2026-04-22)

### 新增功能
- **Dashboard 重构**: 可配置工作区，支持 config-driven 启动扫描和交互式桌面就绪追踪
- **错误边界与加载态**: 所有 24 个前端路由的 per-route error boundary 和 loading skeleton
- **统一导出入口**: `lib/`、`hooks/`、`components/` 的 barrel exports
- **Terminal Store 与 UI**: `useTerminalStore` 和终端管理能力
- **Plugin SDK 治理**: marketplace 扩展、插件 SDK 治理、`plugins:build`/`plugins:checksums`/`plugins:validate` 脚本
- **Provider 诊断**: 共享契约和状态过滤的最终确定
- **崩溃恢复**: 自动崩溃检测和重启时的恢复对话框
- **反馈系统**: 应用内反馈收集和提交
- **全局快捷键**: 系统级键盘快捷键（Ctrl+K 命令面板等）
- **窗口效果**: Mica/Acrylic/Vibrancy 原生窗口透明效果
- **加密保险库**: Stronghold 加密凭证存储

### 架构增强
- **Hooks 重组**: 按功能域组织（desktop、shared、envvar、health、plugins、terminal、toolbox）
- **命令模块**: 37 个模块，750+ 条命令
- **前端路由**: 24 页
- **组件目录**: 30 个功能目录
- **Hooks**: 60+ 个，21 个功能域
- **Zustand Stores**: 18 个
- **测试**: Jest 多项目配置（dashboard、git、settings、docs、environments、wsl、core 等）
- **E2E 测试**: Playwright 24 个 spec 文件

### 依赖升级
- Next.js 16.2.3, React 19.2.5, TypeScript 6.0.2
- Tailwind CSS 4.2.2, shadcn 4.2.0
- Tauri 2.9.0 / API 2.10.1 / CLI 2.10.1
- Zustand 5.0.12, lucide-react 1.8.0
- 新增：@tauri-apps/plugin-stronghold, plugin-global-shortcut, plugin-autostart, plugin-notification, plugin-window-state

---

## v1.8.0 更新内容 (2026-03-30)

### 新增功能
- **WSL 跨系统集成增强**: WSL 集成到更多桌面和配置文件表面
  - Profile 快照可捕获和恢复 `.wslconfig`、distro 清单和默认 distro 元数据
  - WSL 运行时健康状态在统一 Health Check 工作区中显示
  - WSL CLI 组支持 `list`、`status`、`launch`、`terminate`、`shutdown`、`exec`
  - 桌面托盘镜像 WSL 状态并暴露 launch/shutdown/open-manager 快捷方式
  - 命令面板包含 WSL 快速操作
  - WSL 网络工作流支持端口转发规则管理和全局网络模式切换
  - WSL 备份工作流包含持久化计划、漏运行检测和保留清理

---

## v1.7.0 更新内容 (2026-03-03)

### 新增功能
- **CLI 支持**: 通过 `tauri-plugin-cli` 的完整命令行界面
  - 11 个子命令：search、install、uninstall、list、update、info、env、config、cache、doctor、providers
  - `--json` 标志用于机器可读输出
  - Windows 发布构建 stdout 可见性
  - 独立无头 CLI 执行的单实例绕过
  - 复用现有 Orchestrator、EnvironmentManager、HealthCheckManager
  - 前端 `useCliArgs()` hook 用于 GUI 模式参数读取

---

## v1.6.0 更新内容 (2026-03-02)

### 新增功能
- **Toolbox**: 内置开发者工具（密码生成器、UUID 生成器、颜色选择器、时间戳转换器、哈希生成器、Lorem 生成器）
- **Plugin System**: 可扩展插件架构，支持插件注册表、清单解析和 UI 渲染
- **Environment Variables UI**: Shell 配置文件管理、PATH 编辑器、导入/导出功能
- **Terminal UI**: 终端配置文件管理、PowerShell 模块表、已检测 Shell 显示
- **Docs Viewer 增强**: 首页卡片、改进搜索、Markdown 增强
- **Downloads 增强**: 下载任务的批量导入对话框

---

## v1.5.0 / v1.4.0 历史内容

参见 [CLAUDE.md](../CLAUDE.md) 中的 Changelog 部分获取 v1.5.0 及更早版本的完整变更记录。

---

## 文档结构

### 根级文档

| 文档 | 路径 | 用途 |
|------|------|------|
| 项目主上下文 | `/CLAUDE.md` | 项目总览、架构、开发指南 |
| OpenSpec 规范 | `/openspec/CLAUDE.md` | 变更提案规范 |
| Tauri 后端 | `/src-tauri/CLAUDE.md` | Rust 后端模块文档 (750+ 命令, 37 模块) |
| 文档索引 | `/llmdoc/index.md` | 完整软件设计文档 |

### LLM 文档 (llmdoc/)

#### 概述 (overview/)
| 文档 | 描述 |
|------|------|
| `batch-operations.md` | 批量操作系统概览 |
| `command-palette.md` | 命令面板概览 |
| `custom-detection-system.md` | 自定义检测系统概览 |
| `downloads-system.md` | 下载管理系统概览 |
| `health-check-system.md` | 健康检查系统概览 |
| `profiles-system.md` | 环境配置文件系统概览 |
| `settings-and-theme-system.md` | 设置和主题系统概览 |
| `system-tray.md` | 系统托盘概览 |
| `testing-infrastructure.md` | Jest 30 测试框架概览 |
| `git-system.md` | Git 集成系统概览 |
| `dart-flutter-system.md` | Dart/Flutter 生态系统概览 |
| `manifest-system.md` | 项目清单系统概览 |
| `multi-env-system.md` | 多环境管理体系（清单链/任务/会话/信任）概览 |
| `plugin-system.md` | 插件系统概览 |
| `toolbox-system.md` | 工具箱系统概览 |
| `terminal-system.md` | 终端系统概览 |
| `envvar-system.md` | 环境变量系统概览 |
| `crash-recovery-system.md` | 崩溃恢复系统概览 |
| `feedback-system.md` | 反馈系统概览 |

#### 指南 (guides/)
| 文档 | 描述 |
|------|------|
| `add-accent-color.md` | 添加自定义强调色 |
| `add-settings-section.md` | 添加设置页面部分 |
| `batch-progress-integration.md` | 集成批量操作进度 |
| `command-palette-actions.md` | 向命令面板添加操作 |
| `custom-detection-integration.md` | 集成自定义检测规则 |
| `downloads-integration.md` | 集成下载系统 |
| `implementing-environment-installation-cancellation.md` | 实现环境安装取消 |
| `system-tray-integration.md` | 扩展系统托盘功能 |
| `testing-guide.md` | 测试代码和运行测试 |
| `plugin-integration.md` | 集成插件系统 |
| `window-effects-integration.md` | 集成窗口效果 |
| `crash-recovery-integration.md` | 集成崩溃恢复 |

#### 架构 (architecture/)
| 文档 | 描述 |
|------|------|
| `batch-operations-system.md` | 批量操作系统架构 |
| `cache-system.md` | 缓存系统架构 (SQLite + JSON) |
| `command-palette.md` | 命令面板组件架构 |
| `custom-detection-system.md` | 自定义检测系统架构 |
| `dashboard-components.md` | 仪表板 UI 组件架构 (flexbox 布局, 文本溢出处理) |
| `downloads-system.md` | 下载管理器架构 |
| `environment-installation-progress.md` | 环境安装进度架构 |
| `log-panel-system.md` | 日志面板系统架构 |
| `provider-system.md` | Provider 系统架构 (55 providers, 28 SystemEnvironmentTypes) |
| `project-env-detect.md` | 项目环境检测架构 (31 种语言, 80+ 单元测试) |
| `self-update-system.md` | 自更新系统架构 |
| `settings-system.md` | 设置系统架构 |
| `settings-ui-components.md` | 设置 UI 组件架构 |
| `ssr-internationalization.md` | SSR 安全的国际化架构 (useSyncExternalStore) |
| `testing-architecture.md` | 测试框架架构 |
| `system-tray.md` | 系统托盘架构 |
| `environment-detection-improvement-plan.md` | 环境检测改进计划 |
| `external-cache-system.md` | 外部缓存系统架构 |
| `health-check-system.md` | 健康检查系统架构 |
| `profiles-system.md` | 环境配置文件系统架构 |
| `plugin-system.md` | 插件系统架构 |
| `toolbox-system.md` | 工具箱系统架构 |
| `terminal-system.md` | 终端系统架构 |
| `envvar-system.md` | 环境变量系统架构 |
| `crash-recovery-system.md` | 崩溃恢复系统架构 |
| `window-effects-system.md` | 窗口效果系统架构 |

#### 参考 (reference/)
| 文档 | 描述 |
|------|------|
| `auto-version-detection.md` | 自动版本检测和切换 |
| `batch-api.md` | 批量操作 API 参考 |
| `cache-commands.md` | 缓存命令参考 |
| `custom-detection-api.md` | 自定义检测 API 参考 |
| `downloads-api.md` | 下载系统 API 参考 |
| `environment-version-alias-resolution.md` | 环境版本别名解析 |
| `error-handling.md` | 错误处理和解析 |
| `keyboard-shortcuts.md` | 键盘快捷键系统 |
| `provider-version-detection.md` | Provider 版本检测增强 API |
| `settings-and-theme-apis.md` | 设置和主题 API 参考 |
| `theme-system.md` | 主题和颜色系统 |
| `tray-api.md` | 系统托盘 API 参考 |
| `version-caching.md` | 版本列表缓存 |
| `plugin-api.md` | 插件系统 API 参考 |
| `terminal-api.md` | 终端系统 API 参考 |
| `envvar-api.md` | 环境变量 API 参考 |
| `window-effects-api.md` | 窗口效果 API 参考 |

### 模块级文档

| 模块 | 路径 | 说明 |
|------|------|------|
| Frontend | `app/`, `components/`, `lib/` | Next.js 16 + React 19 前端 (24 路由) |
| Backend | `src-tauri/` | Rust + Tauri 后端 (750+ 命令, 37 模块) |
| OpenSpec | `openspec/` | 规范与变更提案 |

---

## 快速导航

### 按功能区域

#### 环境管理
- **前端**: `app/environments/page.tsx`
- **组件**: `components/environments/`
- **状态**: `lib/stores/environment.ts`
- **后端**: `src-tauri/src/commands/environment.rs` - 53 条环境命令

#### 包管理
- **前端**: `app/packages/page.tsx`
- **组件**: `components/packages/`
- **状态**: `lib/stores/packages.ts`
- **后端**: `src-tauri/src/commands/package.rs` - 17 条包命令

#### Provider 系统
- **后端**: `src-tauri/src/provider/` - 55 provider 实现 + 6 基础设施文件
- **注册表**: `src-tauri/src/provider/registry.rs` - Provider 注册和发现
- **Traits**: `src-tauri/src/provider/traits.rs` - Provider trait 定义和系统检测
- **系统检测**: `src-tauri/src/provider/system.rs` - 系统安装的运行时检测 (28 种类型)
- **前端**: `app/providers/page.tsx` - Provider 管理 UI
- **详情页**: `app/providers/[id]/page.tsx` - 单个 Provider 配置详情
- **组件**: `components/provider-management/` - Provider 卡片、列表、工具栏
- **常量**: `lib/constants/environments.ts` - 31 种语言环境定义
- **架构**: `llmdoc/architecture/provider-system.md` - Provider 系统架构
- **版本检测 API**: `llmdoc/reference/provider-version-detection.md` - 增强版本元数据 API

#### 自定义检测系统
- **后端**: `src-tauri/src/core/custom_detection.rs` - 核心检测逻辑
- **命令**: `src-tauri/src/commands/custom_detection.rs` - 17 条命令
- **总览**: `llmdoc/overview/custom-detection-system.md` - 系统概览
- **架构**: `llmdoc/architecture/custom-detection-system.md` - 系统架构
- **集成指南**: `llmdoc/guides/custom-detection-integration.md` - 集成指南
- **API 参考**: `llmdoc/reference/custom-detection-api.md` - API 参考
- **功能**: 用户定义版本检测规则，支持 9 种提取策略

#### 健康检查系统
- **后端**: `src-tauri/src/core/health_check.rs` - 健康检查核心逻辑
- **命令**: `src-tauri/src/commands/health_check.rs` - 5 条命令
- **前端**: `app/health/page.tsx` - 健康检查页面
- **组件**: `components/health/` - 健康检查组件
- **Hook**: `hooks/health/use-health-check.ts` - 健康检查 Hook
- **总览**: `llmdoc/overview/health-check-system.md` - 系统概览
- **架构**: `llmdoc/architecture/health-check-system.md` - 系统架构
- **功能**: 环境和系统健康检查，问题检测和修复

#### 环境配置文件系统
- **后端**: `src-tauri/src/core/profiles.rs` - 配置文件核心逻辑
- **命令**: `src-tauri/src/commands/profiles.rs` - 11 条命令
- **前端**: `hooks/environments/use-profiles.ts` - 配置文件 Hook
- **总览**: `llmdoc/overview/profiles-system.md` - 系统概览
- **架构**: `llmdoc/architecture/profiles-system.md` - 系统架构
- **API 参考**: `llmdoc/reference/profiles-api.md` - API 参考
- **功能**: 环境配置文件管理，快速切换，导入导出

#### 缓存管理
- **后端**: `src-tauri/src/cache/` - SQLite + JSON 双后端缓存系统 (10 模块)
- **架构**: `/llmdoc/architecture/cache-system.md` - 缓存系统架构
- **命令**: `/llmdoc/reference/cache-commands.md` - 缓存命令参考
- **前端**: `app/cache/page.tsx`
- **规范**: `openspec/specs/cache-management/spec.md`

#### 下载管理
- **后端**: `src-tauri/src/download/` - 下载管理器 (8 模块, 队列、节流、历史)
- **命令**: `src-tauri/src/commands/download.rs` - 38 条下载命令
- **前端**: `app/downloads/page.tsx` - 下载 UI
- **总览**: `llmdoc/overview/downloads-system.md` - 系统概览
- **架构**: `llmdoc/architecture/downloads-system.md` - 系统架构
- **集成指南**: `llmdoc/guides/downloads-integration.md` - 集成指南
- **API 参考**: `llmdoc/reference/downloads-api.md` - API 参考

#### 设置与主题
- **前端**: `app/settings/page.tsx`
- **状态**: `lib/stores/settings.ts`, `lib/stores/appearance.ts`
- **主题**: `lib/theme/`, `components/providers/theme-provider.tsx`
- **国际化**: `components/providers/locale-provider.tsx`, `lib/i18n.ts`
- **组件**: `components/settings/`
- **总览**: `llmdoc/overview/settings-and-theme-system.md`
- **架构**: `llmdoc/architecture/settings-system.md`, `llmdoc/architecture/settings-ui-components.md`, `llmdoc/architecture/ssr-internationalization.md`
- **指南**: `llmdoc/guides/add-settings-section.md`, `llmdoc/guides/add-accent-color.md`
- **API 参考**: `llmdoc/reference/settings-and-theme-apis.md`

#### 命令面板
- **前端**: `components/command-palette.tsx` - 命令面板组件
- **UI 组件**: `components/ui/command/` - shadcn/ui Command 组件
- **快捷键**: `Ctrl+K` (或 `Cmd+K`)
- **总览**: `llmdoc/overview/command-palette.md` - 系统概览
- **架构**: `llmdoc/architecture/command-palette.md` - 组件架构
- **扩展指南**: `llmdoc/guides/command-palette-actions.md` - 添加操作

#### 仪表板组件
- **前端**: `app/page.tsx` - 仪表板主页
- **组件**: `components/dashboard/` - 环境列表、包列表、快速搜索、统计卡片、可配置工作区
- **状态**: `lib/stores/dashboard.ts`, `lib/stores/environment.ts`, `lib/stores/packages.ts`
- **架构**: `llmdoc/architecture/dashboard-components.md` - Flexbox 布局和文本溢出处理模式

#### 系统托盘
- **后端**: `src-tauri/src/tray.rs` - 托盘初始化、状态管理、12 个 Tauri 命令
- **前端**: `components/providers/tray-provider.tsx` - 托盘上下文提供者
- **Hook**: `hooks/desktop/use-tray-sync.ts` - 托盘状态同步钩子
- **设置**: `components/settings/tray-settings.tsx` - 托盘设置 UI (autostart, notifications, click behavior)
- **状态**: `lib/stores/settings.ts` (autostart, trayClickBehavior, showNotifications, minimizeToTray, startMinimized)
- **总览**: `llmdoc/overview/system-tray.md` - 系统概览
- **架构**: `llmdoc/architecture/system-tray.md` - 托盘架构
- **扩展指南**: `llmdoc/guides/system-tray-integration.md` - 扩展功能
- **API 参考**: `llmdoc/reference/tray-api.md` - API 参考

#### 日志面板
- **后端**: `src-tauri/src/commands/log.rs` - 10 条日志命令
- **前端**: `app/logs/page.tsx` - 日志页面
- **组件**: `components/log/` - 日志组件
- **状态**: `lib/stores/log.ts` - 日志存储
- **架构**: `llmdoc/architecture/log-panel-system.md` - 日志系统架构

#### 自更新系统
- **后端**: `src-tauri/src/commands/updater.rs`
- **架构**: `llmdoc/architecture/self-update-system.md`

#### 批量操作系统
- **后端**: `src-tauri/src/core/batch.rs`, `src-tauri/src/commands/batch.rs`
- **前端**: `lib/tauri.ts:217-231`
- **总览**: `llmdoc/overview/batch-operations.md`
- **架构**: `llmdoc/architecture/batch-operations-system.md`
- **集成指南**: `llmdoc/guides/batch-progress-integration.md`
- **API 参考**: `llmdoc/reference/batch-api.md`

#### 环境安装进度系统
- **后端**: `src-tauri/src/commands/environment.rs`
- **前端**: `lib/tauri.ts`, `components/environments/installation-progress-dialog.tsx`
- **架构**: `llmdoc/architecture/environment-installation-progress.md`
- **版本别名**: `llmdoc/reference/environment-version-alias-resolution.md`
- **取消实现**: `llmdoc/guides/implementing-environment-installation-cancellation.md`

#### WSL 管理系统
- **后端**: `src-tauri/src/provider/wsl.rs` - WSL Provider
- **命令**: `src-tauri/src/commands/wsl.rs` - 58 条 WSL 命令
- **前端**: `app/wsl/page.tsx` - WSL 分发列表页面
- **详情页**: `app/wsl/distro/page.tsx` - Distro 详情 (概览/文件系统/网络/服务/终端)
- **组件**: `components/wsl/` - WSL 组件
- **Hook**: `hooks/wsl/use-wsl.ts` - WSL 操作 Hook
- **功能**: 安装/卸载、导出/导入、配置管理、终端执行、网络信息、文件系统管理

#### 引导系统 (Onboarding)
- **组件**: `components/onboarding/onboarding-wizard.tsx` - 引导向导
- **组件**: `components/onboarding/tour-overlay.tsx` - 交互式巡览覆盖层
- **步骤**: `components/onboarding/steps/` - 引导步骤
- **状态**: `lib/stores/onboarding.ts` - 引导进度状态
- **Hook**: `hooks/onboarding/use-onboarding.ts` - 引导操作 Hook

#### 文档查看器
- **前端**: `app/docs/[[...slug]]/page.tsx` - 文档路由 (catch-all)
- **组件**: `components/docs/` - Markdown 渲染器、侧边栏、TOC
- **数据**: `lib/docs/content.ts` - 文档内容
- **导航**: `lib/docs/navigation.ts` - 文档导航树

#### GitLab 集成
- **后端**: `src-tauri/src/commands/gitlab.rs` - 22 条 GitLab 命令
- **后端**: `src-tauri/src/provider/gitlab.rs` - GitLab Releases Provider
- **Hook**: `hooks/downloads/use-gitlab-downloads.ts` - GitLab 下载 Hook

#### 启动/Shim/PATH 系统
- **后端**: `src-tauri/src/commands/launch.rs` - 6 条启动命令
- **后端**: `src-tauri/src/commands/shim.rs` - 10 条 Shim/PATH 命令
- **Hook**: `hooks/environments/use-launch.ts` - 启动操作 Hook
- **Hook**: `hooks/environments/use-shim.ts` - Shim/PATH 管理 Hook

#### Git 管理系统
- **后端**: `src-tauri/src/provider/git.rs` - Git Provider
- **命令**: `src-tauri/src/commands/git.rs` - 145 条 Git 命令
- **前端**: `app/git/page.tsx` - Git 仓库管理页面
- **组件**: `components/git/` - Git 组件
- **Hook**: `hooks/git/use-git.ts` - Git 操作 Hook
- **功能**: 版本检测、全局配置、仓库检查 (branches, tags, log, blame, stash, contributors, diff, merge, rebase, LFS 等)

#### Dart/Flutter 生态
- **后端**: `src-tauri/src/provider/fvm.rs` - FVM (Flutter Version Manager)
- **后端**: `src-tauri/src/provider/pub_dev.rs` - Dart Pub (pub.dev API)
- **功能**: Flutter SDK 版本管理、Dart 包搜索/安装

#### Zig 生态
- **后端**: `src-tauri/src/provider/zig.rs` - Zig 版本管理 (ziglang.org)
- **功能**: 版本下载、安装、切换

#### Lua 生态
- **后端**: `src-tauri/src/provider/luarocks.rs` - LuaRocks 包管理器
- **功能**: Lua 模块搜索、安装、卸载

#### 终端系统
- **后端**: `src-tauri/src/core/terminal.rs` - 终端核心逻辑
- **命令**: `src-tauri/src/commands/terminal.rs` - 23 条终端命令
- **前端**: `app/terminal/page.tsx` - 终端管理页面
- **组件**: `components/terminal/` - 终端组件
- **Hook**: `hooks/terminal/use-terminal.ts` - 终端操作 Hook
- **状态**: `lib/stores/terminal.ts` - 终端存储
- **功能**: Shell 检测、配置文件管理、模板系统、启动测量

#### 插件系统
- **后端**: `src-tauri/src/commands/plugin.rs` - 20 条插件命令
- **前端**: `app/toolbox/plugins/page.tsx` - 插件管理页面
- **组件**: `components/plugin/` - 插件 UI 组件
- **Hook**: `hooks/plugins/use-plugins.ts` - 插件操作 Hook
- **状态**: `lib/stores/plugin.ts` - 插件存储
- **SDK**: `plugin-sdk-ts/` - TypeScript 插件 SDK
- **功能**: WASM 插件运行时、权限管理、市场安装、本地导入

#### 工具箱系统
- **总览**: `llmdoc/overview/toolbox-system.md` - 系统概览（50+ 内置工具、smart-detect、后端桥）
- **后端**: `src-tauri/src/commands/toolbox.rs` - 6 条工具箱命令（含证书解码、公网 IP）
- **前端**: `app/toolbox/page.tsx` - 工具箱页面
- **组件**: `components/toolbox/` - 工具箱组件与 `tools/` 内置工具实现
- **注册表**: `lib/constants/toolbox.ts` - `TOOL_REGISTRY` / `defineTool`
- **Hook**: `hooks/toolbox/use-toolbox.ts` - 工具箱操作 Hook
- **状态**: `lib/stores/toolbox.ts` - 工具箱存储
- **功能**: 密码生成器、UUID 生成器、颜色选择器、时间戳转换器、哈希生成器、Lorem 生成器

#### 环境变量系统
- **后端**: `src-tauri/src/commands/envvar.rs` - 20 条环境变量命令
- **前端**: `app/envvar/page.tsx` - 环境变量管理页面
- **组件**: `components/envvar/` - 环境变量组件
- **Hook**: `hooks/envvar/use-envvar.ts` - 环境变量操作 Hook
- **功能**: PATH 编辑、持久化变量管理、导入/导出、冲突检测

#### 崩溃恢复系统
- **后端**: `src-tauri/src/commands/diagnostic.rs` - 6 条诊断命令
- **组件**: `components/crash-recovery-dialog.tsx` - 崩溃恢复对话框
- **功能**: 崩溃检测、诊断包导出、报告管理

#### 反馈系统
- **后端**: `src-tauri/src/commands/feedback.rs` - 6 条反馈命令
- **组件**: `components/feedback/` - 反馈组件
- **Hook**: `hooks/feedback/use-feedback.ts` - 反馈操作 Hook
- **状态**: `lib/stores/feedback.ts` - 反馈存储
- **功能**: 应用内反馈收集和提交

#### 测试基础设施
- **配置**: `jest.config.ts` - Jest 30 多项目配置和覆盖率阈值
- **总览**: `llmdoc/overview/testing-infrastructure.md` - 测试框架概览
- **架构**: `llmdoc/architecture/testing-architecture.md` - 测试架构
- **指南**: `llmdoc/guides/testing-guide.md` - 测试代码和运行测试
- **E2E**: `e2e/` - Playwright 24 个 spec 文件
- **Rust 测试**: 270+ 单元测试 (Provider 解析、版本检测)

### 按技术栈

#### TypeScript/React
- 类型定义: `lib/tauri.ts`, `types/tauri.ts`
- Hooks: `hooks/` (60+ hooks, 21 个功能域)
- UI 组件: `components/ui/` (shadcn/ui 组件)
- 功能组件: `components/` (30 个功能目录)
- 状态: `lib/stores/` (18 个 Zustand stores)
- 文档: `lib/docs/` (内容和导航)

#### Rust
- 命令: `src-tauri/src/commands/` - 37 个模块, 750+ 命令
- 核心逻辑: `src-tauri/src/core/` (16 模块)
- Provider: `src-tauri/src/provider/` - 55 提供商 + 6 基础设施文件
- 平台抽象: `src-tauri/src/platform/` (8 模块)
- 缓存系统: `src-tauri/src/cache/` (10 模块)
- 下载管理: `src-tauri/src/download/` (8 模块)
- 系统托盘: `src-tauri/src/tray.rs`
- 自定义检测: `src-tauri/src/core/custom_detection.rs`

---

## 开发工作流文档

### 添加新功能
1. 阅读 `openspec/AGENTS.md` 了解变更提案规范
2. 在 `openspec/specs/` 创建功能规范
3. 阅读相关模块的 `CLAUDE.md`
4. 实现功能（前端/后端）
5. 更新 `llmdoc/` 文档系统

### 添加新 Provider
1. 实现 Rust trait: `src-tauri/src/provider/{name}.rs`
2. 注册到: `src-tauri/src/provider/mod.rs`
3. 更新规范: `openspec/specs/provider-system/`
4. 添加前端配置 UI

### 调试
- 前端: `pnpm dev` (http://localhost:3000)
- 桌面: `pnpm tauri dev`
- 类型检查: `pnpm exec tsc --noEmit`
- 测试: `pnpm test`
- E2E: `pnpm test:e2e`

---

## 文档维护

- **当前版本:** v1.9.0 (2026-04-22)
- **覆盖范围:** 95% (430/450+ files)
- **文档总数:** 57+ (概述: 18, 指南: 12, 架构: 26, 参考: 17)
- **Provider 数量:** 55
- **Tauri 命令:** 750+
- **命令模块:** 37
- **核心模块:** 16
- **Hooks:** 60+ (21 个功能域)
- **Zustand Stores:** 18
- **前端路由:** 24 页
- **组件目录:** 30 个
- **测试文件:** 1100+ (前端) + 270+ (Rust) + 24 E2E spec
- **更新频率:** 每次重大功能变更后
- **责任:** 开发团队
- **审查:** 技术负责人

---

## 相关资源

- [README.md](/README.md) - 用户文档
- [README_zh.md](/README_zh.md) - 中文用户文档
- [AGENTS.md](/AGENTS.md) - AI 指南
- [CLAUDE.md](/CLAUDE.md) - 项目主上下文
- [src-tauri/CLAUDE.md](/src-tauri/CLAUDE.md) - Tauri 后端文档
- [docs/development/ci-cd.md](/docs/development/ci-cd.md) - CI/CD 配置
- [docs/development/testing.md](/docs/development/testing.md) - 测试指南
