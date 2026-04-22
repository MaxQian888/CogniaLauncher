# 状态管理参考

CogniaLauncher 使用 Zustand 5 进行状态管理，共 18 个 Store，全部使用 `persist` 中间件实现 localStorage 持久化。

---

## Store 列表

| Store | 文件 | 用途 |
|-------|------|------|
| Appearance | `lib/stores/appearance.ts` | 主题模式、强调色、图表颜色主题 |
| Changelog | `lib/stores/changelog.ts` | 更新日志数据和显示状态 |
| Dashboard | `lib/stores/dashboard.ts` | 仪表板小部件顺序和可见性 |
| Download | `lib/stores/download.ts` | 下载任务列表和设置 |
| Environment | `lib/stores/environment.ts` | 环境列表缓存 |
| Feedback | `lib/stores/feedback.ts` | 反馈提交状态 |
| Git | `lib/stores/git.ts` | Git 仓库状态 |
| Health Check | `lib/stores/health-check.ts` | 健康检查结果和状态 |
| Log | `lib/stores/log.ts` | 日志条目、过滤、分页 |
| Onboarding | `lib/stores/onboarding.ts` | 引导向导进度状态 |
| Package | `lib/stores/packages.ts` | 包管理状态 |
| Plugin | `lib/stores/plugin.ts` | 插件注册表和设置 |
| Settings | `lib/stores/settings.ts` | 通用应用设置 |
| Terminal | `lib/stores/terminal.ts` | 终端配置文件和 Shell 状态 |
| Toolbox | `lib/stores/toolbox.ts` | 工具箱工具偏好和输出 |
| WSL | `lib/stores/wsl.ts` | WSL 分发状态 |
| Window State | `lib/stores/window-state.ts` | 窗口最大化/全屏/焦点状态 |

---

## 使用方式

```typescript
import { useAppearanceStore } from "@/lib/stores/appearance";

function ThemeToggle() {
  const { mode, setMode } = useAppearanceStore();

  return (
    <button onClick={() => setMode(mode === "dark" ? "light" : "dark")}>
      切换主题
    </button>
  );
}
```

---

## 持久化

所有 Store 使用 Zustand `persist` 中间件：

```typescript
export const useAppearanceStore = create<AppearanceState>()(
  persist(
    (set) => ({
      mode: "system",
      setMode: (mode) => set({ mode }),
      // ...
    }),
    {
      name: "appearance-store",
      version: 3,
    }
  )
);
```

数据存储在浏览器 `localStorage` 中，跨会话保持。

---

## 设计决策

- **Zustand vs React Context**：选择 Zustand 是因为它允许任何组件访问状态，不受组件树位置限制（例如 `window-state` Store 被 Titlebar 和 AppShell 同时使用，但它们存在父子关系，无法使用 Context）
- **持久化版本**：每个 Store 有版本号，schema 变更时可做迁移
- **Log Store 一致性**：当日志按保留数量裁剪时，会同步重算书签 ID 与级别计数，避免 UI 状态残留
