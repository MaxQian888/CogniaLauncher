// Dependency-free validator for the draft-07 JSON-schema SUBSET used by the
// per-function schemas in host-contract.json. Keeping it hand-rolled avoids
// pulling `ajv` into the SDK's contract tooling (must stay CI-light, zero deps).
//
// Supported keywords: type, properties, required, items, additionalProperties,
// enum, nullable. Anything else is rejected by validateSchemaShape().

const ALLOWED_KEYWORDS = new Set([
  "type",
  "properties",
  "required",
  "items",
  "additionalProperties",
  "enum",
  "nullable",
  "description",
]);

const ALLOWED_TYPES = new Set([
  "object",
  "string",
  "number",
  "integer",
  "boolean",
  "array",
]);

/** Validate that a schema object only uses the supported subset. Returns errors[]. */
export function validateSchemaShape(schema, pathLabel = "schema") {
  const errors = [];
  if (schema === null || typeof schema !== "object" || Array.isArray(schema)) {
    errors.push(`${pathLabel}: must be a schema object`);
    return errors;
  }
  for (const key of Object.keys(schema)) {
    if (!ALLOWED_KEYWORDS.has(key)) {
      errors.push(`${pathLabel}: unsupported schema keyword '${key}'`);
    }
  }
  if (schema.type !== undefined && !ALLOWED_TYPES.has(schema.type)) {
    errors.push(`${pathLabel}: unsupported type '${String(schema.type)}'`);
  }
  if (schema.nullable !== undefined && typeof schema.nullable !== "boolean") {
    errors.push(`${pathLabel}: 'nullable' must be a boolean`);
  }
  if (schema.enum !== undefined && !Array.isArray(schema.enum)) {
    errors.push(`${pathLabel}: 'enum' must be an array`);
  }
  if (schema.required !== undefined) {
    if (!Array.isArray(schema.required) || schema.required.some((r) => typeof r !== "string")) {
      errors.push(`${pathLabel}: 'required' must be an array of strings`);
    }
  }
  if (schema.properties !== undefined) {
    if (typeof schema.properties !== "object" || schema.properties === null) {
      errors.push(`${pathLabel}: 'properties' must be an object`);
    } else {
      for (const [prop, sub] of Object.entries(schema.properties)) {
        errors.push(...validateSchemaShape(sub, `${pathLabel}.properties.${prop}`));
      }
    }
  }
  if (schema.items !== undefined) {
    errors.push(...validateSchemaShape(schema.items, `${pathLabel}.items`));
  }
  if (
    schema.additionalProperties !== undefined &&
    typeof schema.additionalProperties !== "boolean"
  ) {
    errors.push(...validateSchemaShape(schema.additionalProperties, `${pathLabel}.additionalProperties`));
  }
  return errors;
}

function typeMatches(value, type) {
  switch (type) {
    case "object":
      return value !== null && typeof value === "object" && !Array.isArray(value);
    case "array":
      return Array.isArray(value);
    case "string":
      return typeof value === "string";
    case "number":
      return typeof value === "number";
    case "integer":
      return typeof value === "number" && Number.isInteger(value);
    case "boolean":
      return typeof value === "boolean";
    default:
      return true;
  }
}

/** Validate a runtime value against a subset schema. Returns errors[]. */
export function validateValue(value, schema, pathLabel = "value") {
  const errors = [];
  if (schema.nullable && value === null) {
    return errors;
  }
  if (schema.enum && !schema.enum.some((v) => v === value)) {
    errors.push(`${pathLabel}: '${JSON.stringify(value)}' not in enum ${JSON.stringify(schema.enum)}`);
  }
  if (schema.type && !typeMatches(value, schema.type)) {
    errors.push(`${pathLabel}: expected type '${schema.type}', got '${Array.isArray(value) ? "array" : typeof value}'`);
    return errors; // type mismatch — deeper checks are meaningless
  }
  if (schema.type === "object") {
    const obj = value;
    for (const req of schema.required ?? []) {
      if (!(req in obj)) {
        errors.push(`${pathLabel}: missing required property '${req}'`);
      }
    }
    const props = schema.properties ?? {};
    for (const [key, sub] of Object.entries(obj)) {
      if (props[key]) {
        errors.push(...validateValue(sub, props[key], `${pathLabel}.${key}`));
      } else if (schema.additionalProperties === false) {
        errors.push(`${pathLabel}: unexpected property '${key}' (additionalProperties=false)`);
      }
    }
  }
  if (schema.type === "array" && schema.items && Array.isArray(value)) {
    value.forEach((item, i) => {
      errors.push(...validateValue(item, schema.items, `${pathLabel}[${i}]`));
    });
  }
  return errors;
}

/** Build a minimal sample value that satisfies the schema (required props only). */
export function sampleFromSchema(schema) {
  if (schema.enum && schema.enum.length > 0) return schema.enum[0];
  switch (schema.type) {
    case "object": {
      const out = {};
      const required = new Set(schema.required ?? []);
      for (const [key, sub] of Object.entries(schema.properties ?? {})) {
        if (required.has(key)) out[key] = sampleFromSchema(sub);
      }
      return out;
    }
    case "array":
      return schema.items ? [sampleFromSchema(schema.items)] : [];
    case "string":
      return "sample";
    case "number":
      return 1.5;
    case "integer":
      return 1;
    case "boolean":
      return true;
    default:
      return schema.nullable ? null : {};
  }
}
