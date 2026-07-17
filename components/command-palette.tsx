"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useLocale } from "@/components/providers/locale-provider";
import { useDesktopActionExecutor } from "@/hooks/desktop/use-desktop-action-executor";
import { useKeyboardShortcuts } from "@/hooks/shared/use-keyboard-shortcuts";
import { useToolbox } from "@/hooks/toolbox/use-toolbox";
import { usePluginContributions } from "@/hooks/plugins/use-plugin-contributions";
import { useWsl } from "@/hooks/wsl/use-wsl";
import { useProjects } from "@/hooks/projects/use-projects";
import { useTerminalStore } from "@/lib/stores/terminal";
import {
  getDesktopAction,
  type DesktopActionId,
} from "@/lib/desktop-actions";
import { isTauri, taskList, taskRun, terminalLaunchProfileExternal } from "@/lib/tauri";
import { isWindows } from "@/lib/platform";
import { getToolboxDetailPath } from "@/lib/toolbox-route";
import { useToolboxStore } from "@/lib/stores/toolbox";
import { suggestToolsForInput } from "@/lib/toolbox/smart-detect";
import { useCopyToClipboard } from "@/hooks/shared/use-clipboard";
import { toast } from "sonner";
import {
  CommandDialog,
  CommandInput,
  CommandList,
  CommandEmpty,
  CommandGroup,
  CommandItem,
  CommandSeparator,
  CommandShortcut,
} from "@/components/ui/command";

interface CommandPaletteProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function CommandPalette({ open, onOpenChange }: CommandPaletteProps) {
  const router = useRouter();
  const { t, locale } = useLocale();
  const { allTools } = useToolbox();
  const { commands: pluginCommands } = usePluginContributions();
  const setPendingToolInput = useToolboxStore((state) => state.setPendingToolInput);
  const { paste } = useCopyToClipboard();
  const { available, checkAvailability, refreshStatus, refreshDistros, status, distros } = useWsl();
  const terminalProfiles = useTerminalStore((state) => state.profiles);
  const { trackedProjects, activeProjectPath } = useProjects();
  const [activeProjectTasks, setActiveProjectTasks] = useState<
    import("@/types/tasks").TaskListEntry[]
  >([]);
  const hydrateTerminalStore = useTerminalStore((state) => state.hydrate);
  const markProfileLaunched = useTerminalStore((state) => state.markProfileLaunched);
  const [search, setSearch] = useState("");
  const executeDesktopAction = useDesktopActionExecutor({
    openCommandPalette: () => onOpenChange(true),
    openQuickSearch: () => onOpenChange(true),
  });

  // D5: active project's tasks as palette quick actions (loaded on open).
  useEffect(() => {
    if (!open || !activeProjectPath || !isTauri()) {
      return;
    }
    let cancelled = false;
    void taskList(activeProjectPath)
      .then((tasks) => {
        if (!cancelled) {
          setActiveProjectTasks(tasks.filter((task) => !task.hide));
        }
      })
      .catch(() => {
        if (!cancelled) setActiveProjectTasks([]);
      });
    return () => {
      cancelled = true;
    };
  }, [open, activeProjectPath]);

  const navigationItems = useMemo(
    () => [
      { href: "/", label: t("nav.dashboard") },
      { href: "/environments", label: t("nav.environments") },
      { href: "/projects", label: t("nav.projects") },
      { href: "/packages", label: t("nav.packages") },
      { href: "/providers", label: t("nav.providers") },
      { href: "/cache", label: t("nav.cache") },
      { href: "/downloads", label: t("nav.downloads") },
      { href: "/terminal", label: t("nav.terminal") },
      { href: "/wsl", label: t("nav.wsl") },
      { href: "/logs", label: t("nav.logs") },
      { href: "/settings", label: t("nav.settings") },
      { href: "/about", label: t("nav.about") },
      { href: "/docs", label: t("nav.docs") },
      { href: "/toolbox", label: t("nav.toolbox") },
    ],
    [t],
  );

  useEffect(() => {
    if (!open || !isTauri() || terminalProfiles.length > 0) return;
    void hydrateTerminalStore();
  }, [hydrateTerminalStore, open, terminalProfiles.length]);

  useEffect(() => {
    if (!open || !isTauri() || !isWindows()) return;
    void (async () => {
      const wslAvailable = available ?? await checkAvailability();
      if (!wslAvailable) return;
      await Promise.all([refreshStatus(), refreshDistros()]);
    })();
  }, [available, checkAvailability, open, refreshDistros, refreshStatus]);

  const wslDefaultDistro =
    status?.defaultDistribution
    ?? distros.find((distro) => distro.isDefault)?.name
    ?? null;
  const wslAvailable = isTauri() && isWindows() && available === true;

  const actionItems = useMemo(() => {
    const ids: DesktopActionId[] = [
      "toggle_logs",
      "report_bug",
      "feature_request",
    ];

    if (isTauri()) {
      ids.push("toggle_toolbox_overlay", "manage_plugins", "install_plugin", "create_plugin");
    }

    if (wslAvailable) {
      ids.push("wsl_shutdown_all");
      if (wslDefaultDistro) {
        ids.push("wsl_launch_default", "wsl_open_terminal");
      }
    }

    return ids.map((id) => {
      const action = getDesktopAction(id);
      return {
        id,
        label: t(action.titleKey),
      };
    });
  }, [t, wslAvailable, wslDefaultDistro]);

  const closePalette = useCallback(() => {
    setSearch("");
    onOpenChange(false);
  }, [onOpenChange]);

  const handleDetectFromClipboard = useCallback(async () => {
    const text = await paste();
    if (!text || !text.trim()) {
      toast.info(t("commandPalette.detectEmpty"));
      return;
    }
    const suggestions = suggestToolsForInput(text, allTools);
    if (suggestions.length === 0) {
      toast.info(t("commandPalette.detectNoMatch"));
      return;
    }
    const top = suggestions[0];
    setPendingToolInput({
      targetToolId: top.toolId,
      payload: text,
      dataType: top.dataType,
      sourceToolId: null,
      ts: Date.now(),
    });
    router.push(getToolboxDetailPath(top.toolId));
    closePalette();
  }, [paste, allTools, setPendingToolInput, router, closePalette, t]);

  const handleOpenChange = useCallback(
    (nextOpen: boolean) => {
      if (!nextOpen) {
        setSearch("");
      }
      onOpenChange(nextOpen);
    },
    [onOpenChange],
  );

  useKeyboardShortcuts({
    shortcuts: [
      {
        key: "k",
        ctrlKey: true,
        action: () => onOpenChange(true),
        description: t("commandPalette.open"),
      },
    ],
  });

  return (
    <CommandDialog open={open} onOpenChange={handleOpenChange}>
      <CommandInput
        placeholder={t("commandPalette.placeholder")}
        value={search}
        onValueChange={setSearch}
      />
      <CommandList>
        <CommandEmpty>{t("commandPalette.noResults")}</CommandEmpty>
        <CommandGroup heading={t("commandPalette.groups.navigation")}>
          {navigationItems.map((item) => (
            <CommandItem
              key={item.href}
              value={item.label}
              onSelect={() => {
                router.push(item.href);
                closePalette();
              }}
            >
              {item.label}
            </CommandItem>
          ))}
        </CommandGroup>
        {trackedProjects.length > 0 && (
          <>
            <CommandSeparator />
            <CommandGroup heading={t("commandPalette.groups.projects")}>
              {trackedProjects.map((project) => (
                <CommandItem
                  key={`open-${project.path}`}
                  value={`${t("commandPalette.openProject")} ${project.name}`}
                  onSelect={() => {
                    router.push(
                      `/projects/detail?path=${encodeURIComponent(project.path)}`,
                    );
                    closePalette();
                  }}
                >
                  {t("commandPalette.openProject")}: {project.name}
                </CommandItem>
              ))}
              {activeProjectTasks.map((task) => (
                <CommandItem
                  key={`task-${task.name}`}
                  value={`${t("commandPalette.runTask")} ${task.name}`}
                  onSelect={() => {
                    if (activeProjectPath) {
                      const runId = `palette-${Date.now()}`;
                      toast.info(
                        t("commandPalette.runTaskStarted", { name: task.name }),
                      );
                      void taskRun(activeProjectPath, [task.name], runId)
                        .then((report) => {
                          if (report.failed || report.trustRequired) {
                            toast.error(
                              t("commandPalette.runTaskFailed", {
                                name: task.name,
                              }),
                            );
                          } else {
                            toast.success(
                              t("commandPalette.runTaskDone", {
                                name: task.name,
                              }),
                            );
                          }
                        })
                        .catch((err: unknown) => {
                          toast.error(
                            err instanceof Error ? err.message : String(err),
                          );
                        });
                    }
                    closePalette();
                  }}
                >
                  {t("commandPalette.runTask")}: {task.name}
                </CommandItem>
              ))}
            </CommandGroup>
          </>
        )}
        {terminalProfiles.length > 0 && (
          <>
            <CommandSeparator />
            <CommandGroup heading={t("commandPalette.groups.terminalProfiles")}>
              {terminalProfiles.map((profile) => (
                <CommandItem
                  key={profile.id}
                  value={`${profile.name} ${profile.shellId}`}
                  onSelect={() => {
                    void terminalLaunchProfileExternal(profile.id).then(() => {
                      markProfileLaunched(profile.id);
                    });
                    closePalette();
                  }}
                >
                  {profile.name}
                </CommandItem>
              ))}
            </CommandGroup>
          </>
        )}
        <CommandSeparator />
        <CommandGroup heading={t("commandPalette.groups.actions")}>
          {actionItems.map((action) => (
            <CommandItem
              key={action.id}
              value={action.label}
              onSelect={() => {
                void executeDesktopAction(action.id);
                closePalette();
              }}
            >
              {action.label}
              {action.id === "toggle_logs" && (
                <CommandShortcut>Ctrl+Shift+L</CommandShortcut>
              )}
            </CommandItem>
          ))}
        </CommandGroup>
        {allTools.length > 0 && (
          <>
            <CommandSeparator />
            <CommandGroup heading={t("commandPalette.groups.smart")}>
              <CommandItem
                value={t("commandPalette.detectFromClipboard")}
                onSelect={() => {
                  void handleDetectFromClipboard();
                }}
              >
                {t("commandPalette.detectFromClipboard")}
              </CommandItem>
            </CommandGroup>
            <CommandSeparator />
            <CommandGroup heading={t("commandPalette.groups.tools")}>
              {allTools.map((tool) => (
                <CommandItem
                  key={tool.id}
                  value={`${tool.name} ${tool.keywords.join(" ")}`}
                  onSelect={() => {
                    router.push(getToolboxDetailPath(tool.id));
                    closePalette();
                  }}
                >
                  {tool.name}
                </CommandItem>
              ))}
            </CommandGroup>
            {pluginCommands.length > 0 && (
              <>
                <CommandSeparator />
                <CommandGroup heading={t("commandPalette.groups.pluginCommands")}>
                  {pluginCommands.map((command) => {
                    const title =
                      locale === "zh" && command.titleZh
                        ? command.titleZh
                        : command.titleEn;
                    return (
                      <CommandItem
                        key={`${command.pluginId}:${command.id}`}
                        value={`${title} ${command.pluginName}`}
                        onSelect={() => {
                          setPendingToolInput({
                            targetToolId: command.tool,
                            payload:
                              command.args != null ? JSON.stringify(command.args) : "",
                            sourceToolId: null,
                            ts: Date.now(),
                          });
                          router.push(getToolboxDetailPath(command.tool));
                          closePalette();
                        }}
                      >
                        {title}
                      </CommandItem>
                    );
                  })}
                </CommandGroup>
              </>
            )}
          </>
        )}
      </CommandList>
    </CommandDialog>
  );
}
