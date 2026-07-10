// Registers the extensionless-.ts resolve hook (see ts-ext-hooks.mjs).
// Used via `node --import ./tests/ts-ext-loader.mjs`.
import { register } from "node:module";

register("./ts-ext-hooks.mjs", import.meta.url);
