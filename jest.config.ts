import type { Config } from "jest";
import {
  baseJestConfig,
  createProjectJestConfig,
  createScopedProjectConfig,
  junitReporterOptions,
} from "./jest.shared.mts";

const baseGlobalThreshold = baseJestConfig.coverageThreshold?.global ?? {};

const scopedProjects: Config[] = [
  createScopedProjectConfig({
    displayName: "about",
    testMatch: [
      "<rootDir>/app/about/**/*.test.ts?(x)",
      "<rootDir>/components/about/**/*.test.ts?(x)",
      "<rootDir>/hooks/about/**/*.test.ts?(x)",
      "<rootDir>/lib/about*.test.ts",
    ],
    collectCoverageFrom: [
      "app/about/**/*.{js,jsx,ts,tsx}",
      "components/about/**/*.{js,jsx,ts,tsx}",
      "hooks/about/**/*.{js,jsx,ts,tsx}",
      "lib/about*.ts",
      "!**/*.test.{js,jsx,ts,tsx}",
    ],
  }),
  createScopedProjectConfig({
    displayName: "cache",
    testMatch: [
      "<rootDir>/app/cache/**/*.test.ts?(x)",
      "<rootDir>/components/cache/**/*.test.ts?(x)",
      "<rootDir>/hooks/cache/**/*.test.ts?(x)",
      "<rootDir>/lib/cache/**/*.test.ts?(x)",
    ],
    collectCoverageFrom: [
      "app/cache/**/*.{js,jsx,ts,tsx}",
      "components/cache/**/*.{js,jsx,ts,tsx}",
      "hooks/cache/**/*.{js,jsx,ts,tsx}",
      "lib/cache/**/*.{js,jsx,ts,tsx}",
      "!**/*.test.{js,jsx,ts,tsx}",
    ],
  }),
  createScopedProjectConfig({
    displayName: "dashboard",
    testMatch: [
      "<rootDir>/app/page.test.tsx",
      "<rootDir>/components/dashboard/**/*.test.ts?(x)",
      "<rootDir>/components/layout/page-header.test.tsx",
      "<rootDir>/hooks/dashboard/**/*.test.ts?(x)",
      "<rootDir>/lib/stores/dashboard.test.ts",
      "<rootDir>/lib/dashboard*.test.ts",
    ],
    collectCoverageFrom: [
      "app/page.tsx",
      "components/dashboard/**/*.{js,jsx,ts,tsx}",
      "components/layout/page-header.tsx",
      "hooks/dashboard/**/*.{js,jsx,ts,tsx}",
      "lib/stores/dashboard.ts",
      "lib/dashboard*.ts",
      "!components/dashboard/**/*.test.{js,jsx,ts,tsx}",
    ],
    coverageThreshold: {
      global: {
        branches: 90,
        functions: 90,
        lines: 90,
        statements: 90,
      },
    },
  }),
  createScopedProjectConfig({
    displayName: "docs",
    testMatch: [
      "<rootDir>/app/docs/**/*.test.ts?(x)",
      "<rootDir>/components/docs/**/*.test.ts?(x)",
      "<rootDir>/hooks/docs/**/*.test.ts?(x)",
      "<rootDir>/lib/docs/**/*.test.ts?(x)",
    ],
    roots: [
      "<rootDir>/app/docs",
      "<rootDir>/components/docs",
      "<rootDir>/lib/docs",
      "<rootDir>/hooks/docs",
    ],
    collectCoverageFrom: [
      "app/docs/**/*.{js,jsx,ts,tsx}",
      "components/docs/**/*.{js,jsx,ts,tsx}",
      "hooks/docs/**/*.{js,jsx,ts,tsx}",
      "lib/docs/**/*.{js,jsx,ts,tsx}",
      "!app/docs/**/*.test.{js,jsx,ts,tsx}",
      "!components/docs/**/*.test.{js,jsx,ts,tsx}",
      "!lib/docs/**/*.test.{js,jsx,ts,tsx}",
      "!lib/docs/**/*.spec.{js,jsx,ts,tsx}",
      "!components/docs/index.ts",
    ],
    coverageThreshold: {
      global: {
        branches: 90,
        functions: 90,
        lines: 90,
        statements: 90,
      },
    },
  }),
  createScopedProjectConfig({
    displayName: "downloads",
    testMatch: [
      "<rootDir>/app/downloads/**/*.test.ts?(x)",
      "<rootDir>/components/downloads/**/*.test.ts?(x)",
      "<rootDir>/hooks/downloads/**/*.test.ts?(x)",
      "<rootDir>/lib/downloads.test.ts",
    ],
    collectCoverageFrom: [
      "app/downloads/**/*.{js,jsx,ts,tsx}",
      "components/downloads/**/*.{js,jsx,ts,tsx}",
      "hooks/downloads/**/*.{js,jsx,ts,tsx}",
      "lib/downloads.ts",
      "!**/*.test.{js,jsx,ts,tsx}",
    ],
  }),
  createScopedProjectConfig({
    displayName: "environments",
    testMatch: [
      "<rootDir>/app/environments/**/*.test.ts?(x)",
      "<rootDir>/components/environments/**/*.test.ts?(x)",
      "<rootDir>/hooks/environments/**/*.test.ts?(x)",
      "<rootDir>/lib/environment-*.test.ts",
      "<rootDir>/lib/stores/environment.test.ts",
    ],
    collectCoverageFrom: [
      "app/environments/**/*.{js,jsx,ts,tsx}",
      "components/environments/**/*.{js,jsx,ts,tsx}",
      "hooks/environments/**/*.{js,jsx,ts,tsx}",
      "lib/environment-detection.ts",
      "lib/environment-workflow.ts",
      "lib/stores/environment.ts",
      "!**/*.test.{js,jsx,ts,tsx}",
    ],
    coverageThreshold: {
      global: {
        branches: 90,
        functions: 90,
        lines: 90,
        statements: 90,
      },
    },
  }),
  createScopedProjectConfig({
    displayName: "envvar",
    testMatch: [
      "<rootDir>/app/envvar/**/*.test.ts?(x)",
      "<rootDir>/components/envvar/**/*.test.ts?(x)",
      "<rootDir>/hooks/envvar/**/*.test.ts?(x)",
      "<rootDir>/lib/envvar.test.ts",
    ],
    collectCoverageFrom: [
      "app/envvar/**/*.{js,jsx,ts,tsx}",
      "components/envvar/**/*.{js,jsx,ts,tsx}",
      "hooks/envvar/**/*.{js,jsx,ts,tsx}",
      "lib/envvar.ts",
      "!**/*.test.{js,jsx,ts,tsx}",
    ],
  }),
  createScopedProjectConfig({
    displayName: "feedback",
    testMatch: [
      "<rootDir>/components/feedback/**/*.test.ts?(x)",
      "<rootDir>/hooks/feedback/**/*.test.ts?(x)",
      "<rootDir>/lib/stores/feedback.test.ts",
    ],
    collectCoverageFrom: [
      "components/feedback/**/*.{js,jsx,ts,tsx}",
      "hooks/feedback/**/*.{js,jsx,ts,tsx}",
      "lib/stores/feedback.ts",
      "!**/*.test.{js,jsx,ts,tsx}",
    ],
  }),
  createScopedProjectConfig({
    displayName: "git",
    testMatch: [
      "<rootDir>/app/git/**/*.test.ts?(x)",
      "<rootDir>/components/git/**/*.test.ts?(x)",
      "<rootDir>/hooks/git/**/*.test.ts?(x)",
      "<rootDir>/lib/git/**/*.test.ts?(x)",
      "<rootDir>/lib/stores/git.test.ts",
      "<rootDir>/scripts/git/**/*.test.js",
    ],
    collectCoverageFrom: [
      "app/git/**/*.{js,jsx,ts,tsx}",
      "components/git/**/*.{js,jsx,ts,tsx}",
      "hooks/git/**/*.{js,jsx,ts,tsx}",
      "lib/git/**/*.{js,jsx,ts,tsx}",
      "lib/stores/git.ts",
      "!**/*.test.{js,jsx,ts,tsx}",
    ],
    coverageThreshold: {
      global: {
        branches: 90,
        functions: 90,
        lines: 90,
        statements: 90,
      },
    },
  }),
  createScopedProjectConfig({
    displayName: "health",
    testMatch: [
      "<rootDir>/app/health/**/*.test.ts?(x)",
      "<rootDir>/components/health/**/*.test.ts?(x)",
      "<rootDir>/hooks/health/**/*.test.ts?(x)",
      "<rootDir>/lib/stores/health-check.test.ts",
    ],
    collectCoverageFrom: [
      "app/health/**/*.{js,jsx,ts,tsx}",
      "components/health/**/*.{js,jsx,ts,tsx}",
      "hooks/health/**/*.{js,jsx,ts,tsx}",
      "lib/stores/health-check.ts",
      "!**/*.test.{js,jsx,ts,tsx}",
    ],
  }),
  createScopedProjectConfig({
    displayName: "logs",
    testMatch: [
      "<rootDir>/app/logs/**/*.test.ts?(x)",
      "<rootDir>/components/log/**/*.test.ts?(x)",
      "<rootDir>/hooks/logs/**/*.test.ts?(x)",
      "<rootDir>/lib/log*.test.ts",
      "<rootDir>/lib/stores/log.test.ts",
    ],
    collectCoverageFrom: [
      "app/logs/**/*.{js,jsx,ts,tsx}",
      "components/log/**/*.{js,jsx,ts,tsx}",
      "hooks/logs/**/*.{js,jsx,ts,tsx}",
      "lib/log*.ts",
      "lib/stores/log.ts",
      "!**/*.test.{js,jsx,ts,tsx}",
    ],
  }),
  createScopedProjectConfig({
    displayName: "onboarding",
    testMatch: [
      "<rootDir>/components/onboarding/**/*.test.ts?(x)",
      "<rootDir>/hooks/onboarding/**/*.test.ts?(x)",
      "<rootDir>/lib/onboarding*.test.ts",
    ],
    collectCoverageFrom: [
      "components/onboarding/**/*.{js,jsx,ts,tsx}",
      "hooks/onboarding/**/*.{js,jsx,ts,tsx}",
      "lib/onboarding*.ts",
      "!**/*.test.{js,jsx,ts,tsx}",
    ],
  }),
  createScopedProjectConfig({
    displayName: "packages",
    testMatch: [
      "<rootDir>/app/packages/**/*.test.ts?(x)",
      "<rootDir>/components/packages/**/*.test.ts?(x)",
      "<rootDir>/hooks/packages/**/*.test.ts?(x)",
      "<rootDir>/lib/packages.test.ts",
      "<rootDir>/lib/stores/packages.test.ts",
    ],
    collectCoverageFrom: [
      "app/packages/**/*.{js,jsx,ts,tsx}",
      "components/packages/**/*.{js,jsx,ts,tsx}",
      "hooks/packages/**/*.{js,jsx,ts,tsx}",
      "lib/packages.ts",
      "lib/stores/packages.ts",
      "!**/*.test.{js,jsx,ts,tsx}",
    ],
  }),
  createScopedProjectConfig({
    displayName: "plugins",
    testMatch: [
      "<rootDir>/components/plugin/**/*.test.ts?(x)",
      "<rootDir>/hooks/plugins/**/*.test.ts?(x)",
      "<rootDir>/lib/plugin*.test.ts",
      "<rootDir>/lib/stores/plugin.test.ts",
    ],
    collectCoverageFrom: [
      "components/plugin/**/*.{js,jsx,ts,tsx}",
      "hooks/plugins/**/*.{js,jsx,ts,tsx}",
      "lib/plugin*.ts",
      "lib/stores/plugin.ts",
      "!**/*.test.{js,jsx,ts,tsx}",
    ],
  }),
  createScopedProjectConfig({
    displayName: "projects",
    testMatch: [
      "<rootDir>/app/projects/**/*.test.ts?(x)",
      "<rootDir>/components/projects/**/*.test.ts?(x)",
      "<rootDir>/hooks/projects/**/*.test.ts?(x)",
      "<rootDir>/lib/stores/project.test.ts",
    ],
    collectCoverageFrom: [
      "app/projects/**/*.{js,jsx,ts,tsx}",
      "components/projects/**/*.{js,jsx,ts,tsx}",
      "hooks/projects/**/*.{js,jsx,ts,tsx}",
      "lib/stores/project.ts",
      "!components/projects/index.ts",
      "!hooks/projects/index.ts",
      "!**/*.test.{js,jsx,ts,tsx}",
    ],
    coverageThreshold: {
      global: {
        branches: 90,
        functions: 90,
        lines: 90,
        statements: 90,
      },
    },
  }),
  createScopedProjectConfig({
    displayName: "providers",
    testMatch: [
      "<rootDir>/app/providers/**/*.test.ts?(x)",
      "<rootDir>/components/providers/**/*.test.ts?(x)",
      "<rootDir>/components/provider-management/**/*.test.ts?(x)",
      "<rootDir>/hooks/providers/**/*.test.ts?(x)",
      "<rootDir>/lib/provider*.test.ts",
    ],
    collectCoverageFrom: [
      "app/providers/**/*.{js,jsx,ts,tsx}",
      "components/providers/**/*.{js,jsx,ts,tsx}",
      "components/provider-management/**/*.{js,jsx,ts,tsx}",
      "hooks/providers/**/*.{js,jsx,ts,tsx}",
      "lib/provider*.ts",
      "!**/*.test.{js,jsx,ts,tsx}",
    ],
  }),
  createScopedProjectConfig({
    displayName: "settings",
    testMatch: [
      "<rootDir>/app/settings/**/*.test.ts?(x)",
      "<rootDir>/components/settings/**/*.test.ts?(x)",
      "<rootDir>/hooks/settings/**/*.test.ts?(x)",
      "<rootDir>/lib/settings/**/*.test.ts?(x)",
      "<rootDir>/lib/stores/settings.test.ts",
      "<rootDir>/lib/sidebar/order.test.ts",
    ],
    collectCoverageFrom: [
      "app/settings/**/*.{js,jsx,ts,tsx}",
      "components/settings/**/*.{js,jsx,ts,tsx}",
      "hooks/settings/**/*.{js,jsx,ts,tsx}",
      "lib/settings/**/*.{js,jsx,ts,tsx}",
      "lib/stores/settings.ts",
      "lib/sidebar/order.ts",
      "!app/settings/**/*.test.{js,jsx,ts,tsx}",
      "!components/settings/**/*.test.{js,jsx,ts,tsx}",
      "!lib/settings/**/*.test.{js,jsx,ts,tsx}",
    ],
    coverageThreshold: {
      global: {
        branches: 90,
        functions: 90,
        lines: 90,
        statements: 90,
      },
    },
  }),
  createScopedProjectConfig({
    displayName: "terminal",
    testMatch: [
      "<rootDir>/app/terminal/**/*.test.ts?(x)",
      "<rootDir>/components/terminal/**/*.test.ts?(x)",
      "<rootDir>/hooks/terminal/**/*.test.ts?(x)",
      "<rootDir>/lib/terminal/**/*.test.ts?(x)",
      "<rootDir>/lib/stores/terminal.test.ts",
    ],
    collectCoverageFrom: [
      "app/terminal/**/*.{js,jsx,ts,tsx}",
      "components/terminal/**/*.{js,jsx,ts,tsx}",
      "hooks/terminal/**/*.{js,jsx,ts,tsx}",
      "lib/terminal/**/*.{js,jsx,ts,tsx}",
      "lib/stores/terminal.ts",
      "!**/*.test.{js,jsx,ts,tsx}",
    ],
    // Dedicated regression-floor threshold (was previously on the lax global
    // default). The terminal feature is broad and not fully unit-tested yet;
    // these floors lock in current coverage and block backsliding. Raising them
    // toward the 85-90% tier requires broader test work across existing files.
    coverageThreshold: {
      global: {
        branches: 75,
        functions: 20,
        lines: 76,
        statements: 76,
      },
    },
  }),
  createScopedProjectConfig({
    displayName: "toolbox",
    testMatch: [
      "<rootDir>/app/toolbox/**/*.test.ts?(x)",
      "<rootDir>/components/toolbox/**/*.test.ts?(x)",
      "<rootDir>/hooks/toolbox/**/*.test.ts?(x)",
      "<rootDir>/lib/toolbox*.test.ts",
      "<rootDir>/lib/toolbox/**/*.test.ts?(x)",
      "<rootDir>/lib/stores/toolbox.test.ts",
    ],
    collectCoverageFrom: [
      "app/toolbox/**/*.{js,jsx,ts,tsx}",
      "components/toolbox/**/*.{js,jsx,ts,tsx}",
      "hooks/toolbox/**/*.{js,jsx,ts,tsx}",
      "lib/toolbox*.ts",
      "lib/toolbox/**/*.{js,jsx,ts,tsx}",
      "lib/stores/toolbox.ts",
      "!**/*.test.{js,jsx,ts,tsx}",
    ],
  }),
  createScopedProjectConfig({
    displayName: "wsl",
    testMatch: [
      "<rootDir>/app/wsl/**/*.test.ts?(x)",
      "<rootDir>/components/wsl/**/*.test.ts?(x)",
      "<rootDir>/hooks/wsl/**/*.test.ts?(x)",
      "<rootDir>/lib/wsl/**/*.test.ts?(x)",
      "<rootDir>/lib/wsl.test.ts",
      "<rootDir>/lib/stores/wsl.test.ts",
    ],
    collectCoverageFrom: [
      "lib/wsl/**/*.{js,jsx,ts,tsx}",
      "lib/wsl.ts",
      "lib/stores/wsl.ts",
      "components/wsl/wsl-backup-card.tsx",
      "components/wsl/wsl-distro-docker.tsx",
      "components/wsl/wsl-batch-workflow-card.tsx",
      "!lib/wsl/**/*.test.{js,jsx,ts,tsx}",
    ],
    coverageThreshold: {
      global: {
        branches: 60,
        functions: 60,
        lines: 70,
        statements: 70,
      },
      "./lib/wsl/": {
        branches: 90,
        functions: 90,
        lines: 90,
        statements: 90,
      },
      "./lib/wsl.ts": {
        branches: 85,
        functions: 100,
        lines: 100,
        statements: 100,
      },
      "./lib/stores/wsl.ts": {
        branches: 82,
        functions: 100,
        lines: 93,
        statements: 93,
      },
      "./components/wsl/wsl-backup-card.tsx": {
        branches: 75,
        functions: 54,
        lines: 75,
        statements: 75,
      },
      "./components/wsl/wsl-distro-docker.tsx": {
        branches: 68,
        functions: 71,
        lines: 80,
        statements: 80,
      },
      "./components/wsl/wsl-batch-workflow-card.tsx": {
        branches: 65,
        functions: 66,
        lines: 80,
        statements: 80,
      },
    },
  }),
  {
    ...createScopedProjectConfig({
      displayName: "core",
      testMatch: [
        "<rootDir>/app/*.test.ts?(x)",
        "<rootDir>/components/*.test.ts?(x)",
        "<rootDir>/components/layout/**/*.test.ts?(x)",
        "<rootDir>/hooks/desktop/**/*.test.ts?(x)",
        "<rootDir>/hooks/shared/**/*.test.ts?(x)",
        "<rootDir>/lib/constants/**/*.test.ts",
        "<rootDir>/lib/stores/*.test.ts",
        "<rootDir>/lib/theme/**/*.test.ts",
        "<rootDir>/lib/utils/**/*.test.ts",
        "<rootDir>/lib/validation/**/*.test.ts",
        "<rootDir>/lib/*.test.ts",
      ],
      collectCoverageFrom: [
        "app/*.{js,jsx,ts,tsx}",
        "components/*.{js,jsx,ts,tsx}",
        "components/layout/**/*.{js,jsx,ts,tsx}",
        "hooks/desktop/**/*.{js,jsx,ts,tsx}",
        "hooks/shared/**/*.{js,jsx,ts,tsx}",
        "lib/constants/**/*.{js,jsx,ts,tsx}",
        "lib/stores/*.{js,jsx,ts,tsx}",
        "lib/theme/**/*.{js,jsx,ts,tsx}",
        "lib/utils/**/*.{js,jsx,ts,tsx}",
        "lib/validation/**/*.{js,jsx,ts,tsx}",
        "lib/*.{js,jsx,ts,tsx}",
        "!lib/tauri.ts",
        "!lib/envvar.ts",
        "!lib/downloads.ts",
        "!lib/packages.ts",
        "!lib/provider*.ts",
        "!lib/toolbox*.ts",
        "!lib/git*.ts",
        "!lib/log*.ts",
        "!lib/onboarding*.ts",
        "!lib/about*.ts",
        "!lib/dashboard*.ts",
        "!lib/environment-*.ts",
        "!lib/plugin*.ts",
        "!**/*.test.{js,jsx,ts,tsx}",
      ],
    }),
    testPathIgnorePatterns: [
      ...(baseJestConfig.testPathIgnorePatterns ?? []),
      "<rootDir>/app/page\\.test\\.tsx$",
      "<rootDir>/components/layout/page-header\\.test\\.tsx$",
      "<rootDir>/lib/stores/(dashboard|environment|feedback|git|health-check|log|packages|plugin|project|settings|terminal|toolbox|wsl)\\.test\\.ts$",
      "<rootDir>/lib/(about.*|dashboard.*|downloads|environment-.*|envvar|log.*|onboarding.*|packages|plugin.*|provider.*|toolbox.*|wsl)\\.test\\.ts$",
    ],
  },
];

const coverageProjectBase = { ...baseJestConfig };
delete coverageProjectBase.collectCoverage;
delete coverageProjectBase.coverageProvider;
delete coverageProjectBase.forceExit;

const coverageProject = {
  ...coverageProjectBase,
  displayName: "all-coverage",
  collectCoverageFrom: baseJestConfig.collectCoverageFrom,
  coverageDirectory: "coverage",
  coverageThreshold: {
    global: baseGlobalThreshold,
    "./app/docs/": {
      branches: 90,
      functions: 90,
      lines: 90,
      statements: 90,
    },
    "./components/docs/": {
      branches: 90,
      functions: 90,
      lines: 90,
      statements: 90,
    },
    "./lib/docs/": {
      branches: 90,
      functions: 90,
      lines: 90,
      statements: 90,
    },
    "./app/settings/": {
      branches: 85,
      functions: 85,
      lines: 85,
      statements: 85,
    },
    "./components/settings/": {
      branches: 90,
      functions: 90,
      lines: 90,
      statements: 90,
    },
    "./lib/settings/": {
      branches: 90,
      functions: 90,
      lines: 90,
      statements: 90,
    },
    "./components/git/": {
      branches: 90,
      functions: 90,
      lines: 90,
      statements: 90,
    },
    "./lib/git/": {
      branches: 90,
      functions: 90,
      lines: 90,
      statements: 90,
    },
    "./components/dashboard/": {
      branches: 90,
      functions: 90,
      lines: 90,
      statements: 90,
    },
    "./components/environments/": {
      branches: 90,
      functions: 90,
      lines: 90,
      statements: 90,
    },
    "./lib/wsl/": {
      branches: 90,
      functions: 90,
      lines: 90,
      statements: 90,
    },
    "./components/projects/": {
      branches: 90,
      functions: 90,
      lines: 90,
      statements: 90,
    },
    "./hooks/projects/": {
      branches: 90,
      functions: 90,
      lines: 90,
      statements: 90,
    },
    "./lib/stores/project.ts": {
      branches: 90,
      functions: 90,
      lines: 90,
      statements: 90,
    },
  },
};

const resolvedProjects = await Promise.all(
  [...scopedProjects, coverageProject].map((project) =>
    createProjectJestConfig(project),
  ),
);

export default {
  clearMocks: true,
  collectCoverage: false,
  coverageProvider: "v8",
  forceExit: process.env.JEST_FORCE_EXIT === "true",
  projects: resolvedProjects,
  // Reporters are a global (not per-project) Jest option; this is the only
  // place a reporter entry takes effect. CI uploads coverage/junit.xml.
  reporters: [
    "default",
    [
      "jest-junit",
      {
        ...junitReporterOptions,
        outputDirectory: "coverage",
      },
    ],
  ],
} satisfies Config;
