# Toolbox System Overview

> Last Updated: 2026-07-03
> [Documentation Index](../index.md)

The **Toolbox** is CogniaLauncher's built-in suite of offline developer utilities — a
DevToys/IT-Tools-style workbench that runs entirely on the user's machine (no telemetry,
client-side compute). It fuses **built-in tools** and **plugin tools** into one unified,
searchable grid with favorites, recents, smart clipboard detection, cross-tool output
forwarding, per-tool preferences, and I/O history.

## Where it lives

| Layer | Location |
|-------|----------|
| Domain types | `types/toolbox.ts`, `types/tool-contract.ts`, `types/toolbox-runtime.ts`, `types/toolbox-marketplace.ts` |
| Registry + categories | `lib/constants/toolbox.ts` (`TOOL_REGISTRY`, `TOOL_CATEGORIES`, `defineTool`) |
| Limits | `lib/constants/toolbox-limits.ts` |
| Logic | `lib/toolbox/` — `smart-detect.ts`, `tool-contract-adapters.ts`, `tool-detail-runtime.ts`, `browser-api.ts`, `import-export-schema.ts`, `keyboard-shortcuts.ts` |
| State | `lib/stores/toolbox.ts`, `lib/stores/toolbox-history.ts` |
| Hooks | `hooks/toolbox/` — `use-toolbox`, `use-tool-preferences`, `use-tool-io`, `use-tool-progress`, `use-tool-history`, `use-toolbox-marketplace`, `use-toolbox-import-export`, `use-toolbox-selection`, `use-toolbox-recommendations` |
| Components | `components/toolbox/` (grid, nav, shell, detail) + `components/toolbox/tools/` (built-in tool implementations) |
| Routes | `app/toolbox/` (`page.tsx`, `[toolId]`, `tool`, `market`, `plugins`) |
| Backend bridge | `src-tauri/src/commands/toolbox.rs` |
| i18n | `messages/{en,zh}.json` under `toolbox.*` |

## Categories & tools

13 categories (`ToolCategory`): converters, encoders, formatters, generators, text, network,
graphics, developer, system, data, crypto, math, web. Every previously-empty category
(`crypto`, `data`, `math`, `web`) is now populated.

Representative built-in tools by category:

- **crypto**: hmac-generator, aes-text-crypto, rsa-keypair-generator, totp-generator, bcrypt-tool, certificate-decoder (backend), hash-generator
- **data**: xml-formatter, csv-json-converter, toml-json-converter
- **developer**: yaml-json-converter, sql-formatter, timestamp-converter, cron-parser
- **web**: url-parser, user-agent-parser, slugify, basic-auth-generator, mime-type-lookup
- **math**: math-evaluator, unit-converter, percentage-calculator, roman-numeral-converter
- **network**: ip-info (backend), ipv4-subnet-calculator, ipv4-address-converter, ipv4-range-expander, mac-address-generator
- **system**: env-inspector (backend), chmod-calculator, http-status-lookup
- **graphics**: qr-code-generator, image-base64-converter, color-picker
- **text**: text-statistics, string-escape, case-converter, regex-tester, text-diff, markdown-preview
- **encoders/formatters/generators**: base64, url-encoder, jwt-decoder, html-entity, json-formatter, uuid, password, lorem, ulid, number-base-converter

## Adding a built-in tool (the pattern)

1. **Register** in `lib/constants/toolbox.ts` via `defineTool({ id, nameKey, descriptionKey, icon, category, keywords, component: () => import('@/components/toolbox/tools/<id>'), acceptedDataTypes?, producesDataType?, execution?, sampleInput?, requiresTauri?, createdAt })`.
2. **Component** `components/toolbox/tools/<id>.tsx` (`'use client'`, default export `({ className }: ToolComponentProps)`), composing the shared kit from `components/toolbox/tool-layout.tsx` (`ToolSection`, `ToolTextArea`, `ToolActionRow`, `ToolOptionGroup`, `ToolOutputBlock`, `ToolValidationMessage`). Localize every string via `useLocale().t('toolbox.tools.<camelId>.<key>')`. Persist options with `useToolPreferences`; integrate with the shell via `useToolIO({ onInject, getOutput })`; cap input with `TOOLBOX_LIMITS`.
3. **i18n** keys under `toolbox.tools.<camelId>` in both `messages/en.json` and `messages/zh.json`.
4. **Test** a co-located `<id>.test.tsx` (mock `locale-provider` so `t` returns the key; mock `use-clipboard`).
5. **Backend-assisted** tools add a Tauri command in `toolbox.rs`, register in `commands/mod.rs` + `lib.rs`, bind in `lib/tauri.ts`, and set `requiresTauri: true` (web degrades to a desktop-required notice).

## Key subsystems

- **Smart detection** (`lib/toolbox/smart-detect.ts`) — a pure, clipboard-free DevToys-style
  `IDataTypeDetector`. `detect(input)` ranks likely content types (json, jwt, uuid, url,
  color, xml, csv, toml, base64, …); `suggestToolsForInput` maps them to tools whose
  `acceptedDataTypes` match. Drives the command palette's "Detect from clipboard".
- **ToolShell** (`components/toolbox/tool-shell.tsx` + `hooks/toolbox/use-tool-io.ts`) — wraps
  each built-in tool with **Load example**, **Send output to →** (cross-tool forwarding via
  `pendingToolInput`, matched by `producesDataType` → `acceptedDataTypes`), and **History**.
- **Backend bridge** (`src-tauri/src/commands/toolbox.rs`) — security-hardened file/path helpers
  (`resolve_user_path` etc.) plus `toolbox_hash_file`, `toolbox_read_file_for_tool`,
  `toolbox_write_tool_output`, `toolbox_resolve_path`, `toolbox_decode_certificate` (x509-parser),
  `toolbox_get_public_ip`. IP Info and Environment Inspector reuse existing
  `get_network_interfaces` / `envvar_list_all`.
- **Marketplace & plugins** — `app/toolbox/market` (plugin-tool catalog) and `app/toolbox/plugins`
  (installed-plugin management + scaffolding). Plugin tools execute as Extism WASM in the backend
  and stream progress via the `toolbox-tool-progress` event; cancelled with `toolbox_cancel_tool`.

## Testing

The Jest `toolbox` project covers `app/toolbox`, `components/toolbox`, `hooks/toolbox`,
`lib/toolbox*`, and `lib/stores/toolbox.ts`. Each built-in tool ships a one-to-one
`*.test.tsx` exercising its primary success path plus a validation/degraded path.
