import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { validateSchemaShape, validateValue, sampleFromSchema } from "../scripts/schema-lib.mjs";
import { validateFunctionSchemas, validateStabilityTiers } from "../scripts/check-contract-lib.mjs";
import { extractWrapperPayloads } from "../scripts/wrapper-payload-lib.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, "..");
const contract = JSON.parse(fs.readFileSync(path.join(root, "host-contract.json"), "utf8"));
const payloads = extractWrapperPayloads(path.join(root, "src"));

const schemaBearing = contract.functions.filter((f) => f.schema);

test("all per-function schemas use the supported draft-07 subset", () => {
  const { errors, schemaCount } = validateFunctionSchemas(contract.functions);
  assert.equal(errors.length, 0, errors.join("\n"));
  // Guard against a broken merge silently dropping the schema set.
  assert.ok(schemaCount >= 15, `expected >=15 schema-bearing functions, got ${schemaCount}`);
});

test("stability tiers: real contract functions are all valid", () => {
  // Every shipped function is stable or compat; none is proposed yet.
  assert.equal(validateStabilityTiers(contract.functions).length, 0);
});

test("proposed API tier stays in sync with Rust PROPOSED_API", () => {
  const rs = fs.readFileSync(
    path.join(root, "..", "src-tauri", "src", "plugin", "proposals.rs"),
    "utf8",
  );
  const rustProposed = [
    ...rs.matchAll(/\("(cognia_[a-z0-9_]+)"\s*,\s*"[^"]+"\)/g),
  ].map((m) => m[1]);
  const contractProposed = contract.functions
    .filter((f) => f.stability === "proposed")
    .map((f) => f.name);
  assert.deepEqual(contractProposed.sort(), [...rustProposed].sort());
});

test("stability tiers: proposed functions require a proposal name", () => {
  assert.equal(
    validateStabilityTiers([{ name: "cognia_x", stability: "proposed", proposal: "exp-x" }]).length,
    0,
  );
  const missing = validateStabilityTiers([{ name: "cognia_x", stability: "proposed" }]);
  assert.equal(missing.length, 1);
  assert.match(missing[0], /must declare a non-empty 'proposal'/);
  const bogus = validateStabilityTiers([{ name: "cognia_x", stability: "experimental" }]);
  assert.equal(bogus.length, 1);
  assert.match(bogus[0], /invalid stability/);
});

test("wrapper payload extractor reads known flat object literals", () => {
  // Sanity-check the static extractor itself against wrappers we know by hand.
  assert.deepEqual(payloads["cognia_env_detect"], { kind: "object", keys: ["envType"] });
  assert.deepEqual(payloads["cognia_config_set"], { kind: "object", keys: ["key", "value"] });
  assert.deepEqual(payloads["cognia_env_list"], { kind: "empty", keys: [] });
  assert.deepEqual(
    payloads["cognia_http_request"],
    { kind: "object", keys: ["method", "url", "headers", "body", "contentType", "timeoutMs"] },
  );
});

test("every schema.input has a self-consistent sample", () => {
  for (const fn of schemaBearing) {
    if (!fn.schema.input) continue;
    assert.equal(validateSchemaShape(fn.schema.input).length, 0, `${fn.name} input schema malformed`);
    const sample = sampleFromSchema(fn.schema.input);
    const errs = validateValue(sample, fn.schema.input, `${fn.name}.sample`);
    assert.equal(errs.length, 0, `${fn.name}: sample fails its own schema: ${errs.join("; ")}`);
  }
});

test("TS wrapper payloads match their input schema (no field drift)", () => {
  const drift = [];
  for (const fn of schemaBearing) {
    const input = fn.schema.input;
    if (!input || input.type !== "object") continue;
    const wrapper = payloads[fn.name];
    // Only enforce for wrappers whose payload we can read statically.
    if (!wrapper || wrapper.kind === "dynamic") continue;

    const wrapperKeys = new Set(wrapper.keys);
    const schemaProps = new Set(Object.keys(input.properties ?? {}));
    const required = input.required ?? [];

    // 1) Required schema fields must be sent by the wrapper.
    for (const req of required) {
      if (!wrapperKeys.has(req)) {
        drift.push(`${fn.name}: wrapper omits required field '${req}'`);
      }
    }
    // 2) With additionalProperties:false, every wrapper key must be a known prop.
    if (input.additionalProperties === false) {
      for (const key of wrapperKeys) {
        if (!schemaProps.has(key)) {
          drift.push(`${fn.name}: wrapper sends '${key}' not declared in schema.input`);
        }
      }
    }
  }
  assert.equal(drift.length, 0, `wrapper/schema drift found:\n${drift.join("\n")}`);
});
