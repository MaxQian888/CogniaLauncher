# State Management Reference

CogniaLauncher uses Zustand 5 for state management, with 18 Stores total, all using the `persist` middleware for localStorage persistence.

---

## Store List

| Store | File | Purpose |
|-------|------|---------|
| Appearance | `lib/stores/appearance.ts` | Theme mode, accent color, chart color theme |
| Changelog | `lib/stores/changelog.ts` | Changelog data and display state |
| Dashboard | `lib/stores/dashboard.ts` | Dashboard widget order and visibility |
| Download | `lib/stores/download.ts` | Download task list and settings |
| Environment | `lib/stores/environment.ts` | Environment list cache |
| Feedback | `lib/stores/feedback.ts` | Feedback submission state |
| Git | `lib/stores/git.ts` | Git repository state |
| Health Check | `lib/stores/health-check.ts` | Health check results and status |
| Log | `lib/stores/log.ts` | Log entries, filtering, pagination |
| Onboarding | `lib/stores/onboarding.ts` | Onboarding wizard progress state |
| Package | `lib/stores/packages.ts` | Package management state |
| Plugin | `lib/stores/plugin.ts` | Plugin registry and settings |
| Settings | `lib/stores/settings.ts` | General application settings |
| Terminal | `lib/stores/terminal.ts` | Terminal profiles and shell state |
| Toolbox | `lib/stores/toolbox.ts` | Toolbox tool preferences and output |
| WSL | `lib/stores/wsl.ts` | WSL distribution state |
| Window State | `lib/stores/window-state.ts` | Window maximize/fullscreen/focus state |

---

## Usage

```typescript
import { useAppearanceStore } from "@/lib/stores/appearance";

function ThemeToggle() {
  const { mode, setMode } = useAppearanceStore();

  return (
    <button onClick={() => setMode(mode === "dark" ? "light" : "dark")}>
      Toggle Theme
    </button>
  );
}
```

---

## Persistence

All Stores use the Zustand `persist` middleware:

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

Data is stored in browser `localStorage`, persisted across sessions.

---

## Design Decisions

- **Zustand vs React Context**: Zustand was chosen because it allows any component to access state regardless of component tree position (e.g., the `window-state` Store is used by both Titlebar and AppShell, which have a parent-child relationship and cannot use Context)
- **Persistence Versioning**: Each Store has a version number, enabling migrations when the schema changes
- **Log Store Consistency**: when log retention/max size trims entries, bookmarked log IDs and per-level counts are recalculated to keep UI state consistent
