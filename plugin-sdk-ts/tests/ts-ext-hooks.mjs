// ESM resolve hook: lets Node execute the SDK's extensionless relative imports
// (`from './host'`) by resolving them to the `.ts` file, so the wrapper
// round-trip test can import and run the real TypeScript wrappers under Node's
// native type stripping. Dev/test-only; the SDK itself is bundled by esbuild.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export async function resolve(specifier, context, nextResolve) {
  if (
    (specifier.startsWith("./") || specifier.startsWith("../")) &&
    !path.extname(specifier) &&
    context.parentURL?.startsWith("file:")
  ) {
    const parentPath = fileURLToPath(context.parentURL);
    const candidate = path.resolve(path.dirname(parentPath), `${specifier}.ts`);
    if (fs.existsSync(candidate)) {
      return nextResolve(`${specifier}.ts`, context);
    }
  }
  return nextResolve(specifier, context);
}
