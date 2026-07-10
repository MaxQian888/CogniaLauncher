#!/usr/bin/env node
// Sign a plugin's artifact descriptor with an Ed25519 key and write a
// `plugin.sig.json` sidecar next to `plugin.toml` / `plugin.wasm`. The host
// (`src-tauri/src/plugin/{signature,trust}.rs`) verifies this signature during
// install.
//
// The signed message is byte-identical to the Rust `signing_message`:
//   cognia-plugin-signature-v1\nplugin_id=..\nversion=..\nwasm_sha256=..\nmanifest_sha256=..
//
// Key: a 32-byte seed hex from COGNIA_PLUGIN_SIGNING_KEY, else the DEV first-party
// seed (0x2a * 32) that matches FIRST_PARTY_PUBLIC_KEY_HEX in trust.rs. Production
// MUST provide a real secret seed and replace the embedded public key.
//
// Usage: node scripts/plugins/sign.mjs <plugin-dir> [--key-id <id>]

import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const FIRST_PARTY_KEY_ID = "cognia-first-party";
const DEV_SEED_HEX = "2a".repeat(32);

function sha256Hex(bytes) {
  return crypto.createHash("sha256").update(bytes).digest("hex");
}

function ed25519PrivateKeyFromSeed(seedHex) {
  const seed = Buffer.from(seedHex, "hex");
  if (seed.length !== 32) throw new Error("signing seed must be 32 bytes (64 hex chars)");
  const der = Buffer.concat([
    Buffer.from("302e020100300506032b657004220420", "hex"),
    seed,
  ]);
  return crypto.createPrivateKey({ key: der, format: "der", type: "pkcs8" });
}

function rawPublicKeyHex(privateKey) {
  const spki = crypto.createPublicKey(privateKey).export({ type: "spki", format: "der" });
  return Buffer.from(spki.subarray(spki.length - 32)).toString("hex");
}

// Minimal `[plugin]` id/version reader (avoids a TOML dependency).
function readPluginMeta(tomlText) {
  const section = tomlText.split(/^\s*\[/m);
  const pluginBlock = tomlText.match(/\[plugin\]([\s\S]*?)(\n\[|$)/);
  const scope = pluginBlock ? pluginBlock[1] : tomlText;
  const id = scope.match(/^\s*id\s*=\s*["']([^"']+)["']/m);
  const version = scope.match(/^\s*version\s*=\s*["']([^"']+)["']/m);
  void section;
  if (!id || !version) throw new Error("could not read [plugin].id / [plugin].version");
  return { id: id[1], version: version[1] };
}

function signingMessage(d) {
  return Buffer.from(
    `cognia-plugin-signature-v1\nplugin_id=${d.pluginId}\nversion=${d.version}\nwasm_sha256=${d.wasmSha256}\nmanifest_sha256=${d.manifestSha256}`,
  );
}

function main() {
  const args = process.argv.slice(2);
  const dir = args.find((a) => !a.startsWith("--"));
  if (!dir) {
    console.error("usage: node scripts/plugins/sign.mjs <plugin-dir> [--key-id <id>]");
    process.exit(2);
  }
  const keyIdFlag = args.indexOf("--key-id");
  const seedHex = process.env.COGNIA_PLUGIN_SIGNING_KEY || DEV_SEED_HEX;
  const privateKey = ed25519PrivateKeyFromSeed(seedHex);
  const publisherKeyId =
    keyIdFlag >= 0 ? args[keyIdFlag + 1] : seedHex === DEV_SEED_HEX ? FIRST_PARTY_KEY_ID : "custom";

  const wasmPath = path.join(dir, "plugin.wasm");
  const tomlPath = path.join(dir, "plugin.toml");
  const wasmSha256 = sha256Hex(fs.readFileSync(wasmPath));
  const manifestBytes = fs.readFileSync(tomlPath);
  const manifestSha256 = sha256Hex(manifestBytes);
  const { id: pluginId, version } = readPluginMeta(manifestBytes.toString("utf8"));

  const signed = { pluginId, version, wasmSha256, manifestSha256 };
  const signature = crypto.sign(null, signingMessage(signed), privateKey);
  const signatureHex = signature.toString("hex");

  const sidecar = {
    algorithm: "ed25519",
    publisherKeyId,
    signatureHex,
    signed,
  };
  fs.writeFileSync(path.join(dir, "plugin.sig.json"), JSON.stringify(sidecar, null, 2) + "\n");

  const publicKeyHex = rawPublicKeyHex(privateKey);
  console.log(`signed ${pluginId}@${version}`);
  console.log(`  publisherKeyId: ${publisherKeyId}`);
  console.log(`  publicKeyHex:   ${publicKeyHex}`);
  console.log(`  -> ${path.join(dir, "plugin.sig.json")}`);
}

main();
