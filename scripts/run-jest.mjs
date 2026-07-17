import { spawnSync } from "node:child_process";

function runCommand(command, args) {
  const isWindowsPnpm = process.platform === "win32" && command === "pnpm";
  const resolvedCommand = isWindowsPnpm
    ? (process.env.comspec ?? "cmd.exe")
    : command;
  const resolvedArgs = isWindowsPnpm
    ? ["/d", "/s", "/c", command, ...args]
    : args;

  return spawnSync(resolvedCommand, resolvedArgs, {
    cwd: process.cwd(),
    env: process.env,
    shell: false,
    stdio: "inherit",
  });
}

const forwardedArgs = process.argv.slice(2).filter((arg, index) => {
  return !(index === 0 && arg === "--");
});

// On Windows dev machines, cap workers at half the logical cores so the
// suite parallelizes without starving the rest of the machine. Elsewhere
// (including CI) Jest's own default applies. Skipped when the caller passes
// an explicit worker flag.
const hasWorkerFlag = forwardedArgs.some(
  (arg) =>
    arg === "-i" ||
    arg === "--runInBand" ||
    arg === "-w" ||
    arg.startsWith("--maxWorkers"),
);
const workerArgs =
  process.platform === "win32" && !hasWorkerFlag ? ["--maxWorkers=50%"] : [];
const jestArgs = [
  "exec",
  "jest",
  "--config",
  "jest.config.ts",
  ...workerArgs,
  ...forwardedArgs,
];

const result = runCommand("pnpm", jestArgs);

if (result.error) {
  throw result.error;
}

process.exit(result.status ?? 1);
