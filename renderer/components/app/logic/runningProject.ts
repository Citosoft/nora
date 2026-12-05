import type {
  RunningProjectProcess,
  RunningProjectTerminalInput
} from "@/components/app/types/runningProject.types";

const ENV_ASSIGNMENT_PREFIX = /^(?:[A-Za-z_][A-Za-z0-9_]*=(?:"[^"]*"|'[^']*'|[^\s]+)\s+)+/;
const RUNNER_PREFIX = /^(?:npx|pnpx|bunx|uv\s+run|poetry\s+run|bundle\s+exec)\s+/i;

const PACKAGE_MANAGER_SCRIPT_PATTERN =
  /^(?:npm|pnpm|yarn|bun)\s+(?:(?:run(?:-script)?|exec)\s+)?(?:-[^\s]+\s+)*([A-Za-z0-9_.:-]+)(?:\s|$)/i;

const LONG_RUNNING_SCRIPT_TOKENS = new Set([
  "dev",
  "develop",
  "start",
  "serve",
  "server",
  "preview",
  "watch",
  "electron",
  "storybook",
  "studio",
  "local",
  "app"
]);

const DIRECT_PROJECT_RUN_PATTERNS: readonly RegExp[] = [
  /^vite(?:\s+(?:dev|preview|serve))?(?:\s|$)/i,
  /^next\s+(?:dev|start)(?:\s|$)/i,
  /^nuxt\s+(?:dev|preview|start)(?:\s|$)/i,
  /^astro\s+(?:dev|preview)(?:\s|$)/i,
  /^remix\s+(?:dev|vite:dev|serve)(?:\s|$)/i,
  /^svelte-kit\s+(?:dev|preview)(?:\s|$)/i,
  /^webpack(?:-dev-server|\s+serve)(?:\s|$)/i,
  /^parcel(?:\s+serve|\s+watch)?(?:\s|$)/i,
  /^expo\s+start(?:\s|$)/i,
  /^react-native\s+start(?:\s|$)/i,
  /^electron(?:-forge\s+start)?(?:\s|$)/i,
  /^nodemon(?:\s|$)/i,
  /^tsx\s+watch(?:\s|$)/i,
  /^ts-node-dev(?:\s|$)/i,
  /^wrangler\s+dev(?:\s|$)/i,
  /^storybook\s+dev(?:\s|$)/i,
  /^(?:http-server|live-server|serve)(?:\s|$)/i,
  /^turbo\s+(?:run\s+)?(?:dev|start|serve|watch)(?:\s|$)/i,
  /^nx\s+(?:serve|dev)(?:\s|$)/i,
  /^cargo\s+(?:run|watch)(?:\s|$)/i,
  /^go\s+run(?:\s|$)/i,
  /^air(?:\s|$)/i,
  /^python3?\s+.*manage\.py\s+runserver(?:\s|$)/i,
  /^(?:uvicorn|gunicorn)(?:\s|$)/i,
  /^flask\s+run(?:\s|$)/i,
  /^fastapi\s+(?:dev|run)(?:\s|$)/i,
  /^rails\s+(?:s|server)(?:\s|$)/i,
  /^mix\s+phx\.server(?:\s|$)/i,
  /^dotnet\s+(?:run|watch)(?:\s|$)/i,
  /^php\s+artisan\s+serve(?:\s|$)/i,
  /^symfony\s+server:start(?:\s|$)/i,
  /^docker(?:\s+compose|-compose)\s+up(?:\s|$)/i,
  /^(?:make|just)\s+(?:dev|run|serve|start|watch)(?:\s|$)/i,
  /^flutter\s+run(?:\s|$)/i,
  /^swift\s+run(?:\s|$)/i,
  /^(?:\.\/)?gradlew?\s+.*bootRun(?:\s|$)/i,
  /^(?:\.\/)?mvnw?\s+.*spring-boot:run(?:\s|$)/i
];

function stripCommandPrefixes(command: string): string {
  let normalized = command.trim();
  while (ENV_ASSIGNMENT_PREFIX.test(normalized)) {
    normalized = normalized.replace(ENV_ASSIGNMENT_PREFIX, "").trim();
  }
  return normalized;
}

const STRONG_RUN_SCRIPT_TOKENS = new Set([
  "dev",
  "develop",
  "start",
  "serve",
  "preview",
  "storybook"
]);

const NON_RUN_SCRIPT_PREFIXES = new Set([
  "build",
  "test",
  "lint",
  "check",
  "typecheck",
  "format",
  "clean",
  "install",
  "deploy",
  "publish",
  "release"
]);

function isLongRunningScriptName(scriptName: string): boolean {
  const lower = scriptName.toLowerCase();
  if (LONG_RUNNING_SCRIPT_TOKENS.has(lower)) {
    return true;
  }
  const parts = lower.split(/[:_-]+/).filter(Boolean);
  if (parts.length === 0 || NON_RUN_SCRIPT_PREFIXES.has(parts[0] ?? "")) {
    return false;
  }
  return parts.some((part) => STRONG_RUN_SCRIPT_TOKENS.has(part));
}

/**
 * Returns true when a shell command looks like a long-running project dev/serve/run command
 * (for example `npm run dev`, `pnpm start`, `vite`, `cargo run`, or `PORT=3000 yarn dev`).
 */
export function isProjectRunCommand(command: string): boolean {
  const normalized = stripCommandPrefixes(command);
  if (!normalized) {
    return false;
  }

  const packageMatch = normalized.match(PACKAGE_MANAGER_SCRIPT_PATTERN);
  if (packageMatch?.[1]) {
    const scriptName = packageMatch[1];
    if (scriptName.toLowerCase() !== "run" && isLongRunningScriptName(scriptName)) {
      return true;
    }
  }

  const withoutRunner = normalized.replace(RUNNER_PREFIX, "").trim();
  return DIRECT_PROJECT_RUN_PATTERNS.some((pattern) => pattern.test(withoutRunner));
}

function getEffectiveRunningCommand(terminal: RunningProjectTerminalInput): string | null {
  const launchCommand = terminal.command.trim();
  if (launchCommand) {
    return launchCommand;
  }
  const activeCommand = terminal.activeCommand?.trim() || "";
  return activeCommand || null;
}

/**
 * Collects terminals in a workspace that appear to be running the project — either because they
 * exposed a local dev server URL/port or because they are executing a project dev/run command.
 */
export function collectRunningProjectProcesses(
  terminals: readonly RunningProjectTerminalInput[]
): RunningProjectProcess[] {
  return terminals
    .flatMap((terminal): RunningProjectProcess[] => {
      if (terminal.status !== "running") {
        return [];
      }

      const hasLocalServer = Boolean(terminal.detectedLocalUrl || terminal.detectedLocalPort);
      const effectiveCommand = getEffectiveRunningCommand(terminal);
      const isRunningProjectCommand = Boolean(effectiveCommand && isProjectRunCommand(effectiveCommand));

      if (!hasLocalServer && !isRunningProjectCommand) {
        return [];
      }

      return [
        {
          terminalId: terminal.id,
          projectId: terminal.projectId,
          terminalName: terminal.name,
          label: effectiveCommand || terminal.name,
          command: effectiveCommand,
          url: terminal.detectedLocalUrl ?? null,
          port: terminal.detectedLocalPort ?? null,
          isInteractiveShell: terminal.command.trim().length === 0
        }
      ];
    })
    .sort((left, right) => {
      const leftHasPort = left.port !== null ? 0 : 1;
      const rightHasPort = right.port !== null ? 0 : 1;
      if (leftHasPort !== rightHasPort) {
        return leftHasPort - rightHasPort;
      }
      if (left.port !== null && right.port !== null && left.port !== right.port) {
        return left.port - right.port;
      }
      return left.terminalName.localeCompare(right.terminalName);
    });
}
