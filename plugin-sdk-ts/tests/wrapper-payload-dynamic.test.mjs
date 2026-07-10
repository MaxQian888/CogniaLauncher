// Dynamic wrapper round-trip: mock the Extism host runtime, execute the real TS
// wrappers, capture the exact JSON payload each serialises to callHost, and
// validate it against the contract's `schema.input`. Complements the static
// extractor test (contract-schema.test.mjs) with actual execution.
//
// Run under the extensionless-.ts resolve hook: `node --import ./tests/ts-ext-loader.mjs`.

import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { validateValue } from "../scripts/schema-lib.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, "..");
const contract = JSON.parse(fs.readFileSync(path.join(root, "host-contract.json"), "utf8"));

// --- Mock the Extism host runtime BEFORE importing wrappers ---
let capturedInput = null;
globalThis.Memory = {
  fromString(s) {
    capturedInput = s;
    return { offset: 1n };
  },
  find() {
    return { readString: () => "{}" };
  },
};
globalThis.Host = {
  getFunctions() {
    return new Proxy({}, { get: () => () => 2n });
  },
};

const env = await import("../src/env.ts");
const config = await import("../src/config.ts");
const fsMod = await import("../src/fs.ts");
const http = await import("../src/http.ts");
const pkg = await import("../src/pkg.ts");

function capture(call) {
  capturedInput = null;
  try {
    call();
  } catch {
    // The wrapper may post-process the canned "{}" output and throw; the input
    // was already captured before the host call returned.
  }
  return capturedInput === null || capturedInput === "" ? {} : JSON.parse(capturedInput);
}

const cases = [
  ["cognia_env_detect", () => env.detect("node")],
  ["cognia_env_get_current", () => env.getCurrent("node")],
  ["cognia_env_list_versions", () => env.listVersions("node")],
  ["cognia_env_install_version", () => env.installVersion("node", "20")],
  ["cognia_env_set_version", () => env.setVersion("node", "20")],
  ["cognia_config_get", () => config.get("k")],
  ["cognia_config_set", () => config.set("k", "v")],
  ["cognia_fs_read", () => fsMod.read("a.txt")],
  ["cognia_fs_write", () => fsMod.write("a.txt", "x")],
  ["cognia_fs_list_dir", () => fsMod.listDir(".")],
  ["cognia_fs_exists", () => fsMod.exists("a")],
  ["cognia_fs_delete", () => fsMod.remove("a")],
  ["cognia_fs_mkdir", () => fsMod.mkdir("a")],
  ["cognia_http_request", () => http.request({ url: "https://example.com", method: "GET" })],
  ["cognia_pkg_search", () => pkg.search("q")],
  ["cognia_pkg_info", () => pkg.info("n")],
  ["cognia_pkg_install", () => pkg.install("n")],
  ["cognia_pkg_check_updates", () => pkg.checkUpdates(["a"], "npm")],
];

for (const [fnName, call] of cases) {
  test(`executed wrapper payload matches schema: ${fnName}`, () => {
    const item = contract.functions.find((f) => f.name === fnName);
    assert.ok(item, `${fnName} present in contract`);
    const schema = item.schema?.input;
    if (!schema) return;
    const payload = capture(call);
    const errors = validateValue(payload, schema, fnName);
    assert.equal(errors.length, 0, `${fnName} runtime payload drift: ${errors.join("; ")}`);
  });
}
