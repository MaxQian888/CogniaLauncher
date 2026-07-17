import type { Config } from "jest";

process.env.BASELINE_BROWSER_MAPPING_IGNORE_OLD_DATA = "true";
process.env.BROWSERSLIST_IGNORE_OLD_DATA = "true";

const baselineMappingWarningPrefix =
  "[baseline-browser-mapping] The data in this module is over two months old.";
const originalConsoleWarn = console.warn.bind(console);
console.warn = (...args: unknown[]) => {
  if (
    typeof args[0] === "string" &&
    args[0].startsWith(baselineMappingWarningPrefix)
  ) {
    return;
  }
  originalConsoleWarn(...args);
};

const { default: nextJest } = await import("next/jest.js");

const createNextJestConfig = nextJest({
  dir: "./",
});

export const junitReporterOptions = {
  outputName: "junit.xml",
  classNameTemplate: "{classname}",
  titleTemplate: "{title}",
  ancestorSeparator: " › ",
  usePathForSuiteName: true,
};

export type ScopedProjectDefinition = {
  displayName: string;
  testMatch: string[];
  collectCoverageFrom: string[];
  coverageDirectory?: string;
  coverageThreshold?: Config["coverageThreshold"];
  roots?: string[];
};

export const baseJestConfig: Config = {
  clearMocks: true,
  collectCoverageFrom: [
    "app/**/*.{js,jsx,ts,tsx}",
    "components/**/*.{js,jsx,ts,tsx}",
    "hooks/**/*.{js,jsx,ts,tsx}",
    "lib/**/*.{js,jsx,ts,tsx}",
    "!**/*.d.ts",
    "!**/node_modules/**",
    "!**/.next/**",
    "!**/coverage/**",
    "!**/out/**",
    "!lib/tauri.ts",
    "!**/index.ts",
  ],
  coverageDirectory: "coverage",
  coveragePathIgnorePatterns: [
    "/node_modules/",
    "/.next/",
    "/out/",
    "/coverage/",
  ],
  // "text" feeds the console summary; "lcov" produces lcov.info plus the
  // lcov-report/ HTML that CI reads. The other istanbul formats (json, html,
  // clover, cobertura) had no consumers — re-add cobertura if the commented
  // CodeCoverageSummary step in ci.yml is ever enabled.
  coverageReporters: ["text", "lcov"],
  coverageThreshold: {
    global: {
      branches: 60,
      functions: 60,
      lines: 70,
      statements: 70,
    },
    "./lib/": {
      branches: 90,
      functions: 90,
      lines: 90,
      statements: 90,
    },
  },
  moduleFileExtensions: [
    "js",
    "mjs",
    "cjs",
    "jsx",
    "ts",
    "mts",
    "cts",
    "tsx",
    "json",
    "node",
  ],
  moduleNameMapper: {
    "^@/(.*)$": "<rootDir>/$1",
    "^.+\\.module\\.(css|sass|scss)$": "identity-obj-proxy",
    "^.+\\.(css|sass|scss)$": "<rootDir>/__mocks__/styleMock.js",
    "^.+\\.(png|jpg|jpeg|gif|webp|avif|ico|bmp|svg)$/i":
      "<rootDir>/__mocks__/fileMock.js",
  },
  modulePathIgnorePatterns: [
    "<rootDir>/out/",
    "<rootDir>/.next/",
  ],
  // Restrict the file crawl to directories that actually contain tests and
  // their fixtures; without this every project crawls the whole repository,
  // including src-tauri/target (tens of thousands of build artifacts).
  roots: [
    "<rootDir>/__mocks__",
    "<rootDir>/app",
    "<rootDir>/components",
    "<rootDir>/hooks",
    "<rootDir>/lib",
    "<rootDir>/scripts",
  ],
  setupFilesAfterEnv: ["<rootDir>/jest.setup.ts"],
  testEnvironment: "jsdom",
  testTimeout: 10000,
  testMatch: [
    "**/__tests__/**/*.?([mc])[jt]s?(x)",
    "**/?(*.)+(spec|test).?([mc])[jt]s?(x)",
  ],
  testPathIgnorePatterns: [
    "/node_modules/",
    "/.next/",
    "/out/",
    "/src-tauri/",
    "/e2e/",
    "/plugin-sdk-ts/tests/",
  ],
};

export function createScopedProjectConfig(
  definition: ScopedProjectDefinition,
): Config {
  const projectBase = { ...baseJestConfig };
  delete projectBase.collectCoverage;
  delete projectBase.coverageProvider;
  delete projectBase.forceExit;

  return {
    ...projectBase,
    displayName: definition.displayName,
    testMatch: definition.testMatch,
    collectCoverageFrom: definition.collectCoverageFrom,
    coverageDirectory:
      definition.coverageDirectory ?? `coverage/${definition.displayName}`,
    coverageThreshold:
      definition.coverageThreshold ?? {
        global: baseJestConfig.coverageThreshold?.global ?? {},
      },
    roots: definition.roots ?? projectBase.roots,
  };
}

export async function createProjectJestConfig(config: Config) {
  const configured = createNextJestConfig(config);
  if (typeof configured === "function") {
    return await configured();
  }
  return configured;
}
