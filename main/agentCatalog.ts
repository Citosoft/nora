import { APP_SHORT_NAME } from "@shared/appMeta";
import { NORA_PROVIDER_KIND } from "@shared/providers/providerKinds";
import type { AgentDefinition, AgentExecutablePathCandidate, AgentSkillCatalogConfig } from "./types/internal.types";

export const SHARED_AGENT_SKILLS_TOOL_ID = "shared-agent-skills";
const INSTALL_SCRIPT_SHELL = "curl -fsSL";
const CURSOR_INSTALL_TEMPLATE =
  process.platform === "win32"
    ? "powershell -NoProfile -ExecutionPolicy Bypass -Command \"irm 'https://cursor.com/install?win32=true' | iex\""
    : "curl https://cursor.com/install -fsS | bash";
const CURSOR_WINDOWS_ROOT = "%LOCALAPPDATA%\\cursor-agent";
const AMP_INSTALL_TEMPLATE =
  process.platform === "win32"
    ? "powershell -c \"irm https://ampcode.com/install.ps1 | iex\""
    : `${INSTALL_SCRIPT_SHELL} https://ampcode.com/install.sh | bash`;
const GOOSE_INSTALL_TEMPLATE =
  process.platform === "win32"
    ? "powershell -NoProfile -ExecutionPolicy Bypass -Command \"Invoke-WebRequest -Uri 'https://raw.githubusercontent.com/aaif-goose/goose/main/download_cli.ps1' -OutFile 'download_cli.ps1'; .\\download_cli.ps1\""
    : `${INSTALL_SCRIPT_SHELL} https://github.com/aaif-goose/goose/releases/download/stable/download_cli.sh | bash`;
const GROK_INSTALL_TEMPLATE = `${INSTALL_SCRIPT_SHELL} https://x.ai/cli/install.sh | bash`;
const OPENCODE_INSTALL_TEMPLATE =
  process.platform === "win32"
    ? "npm install -g opencode-ai"
    : `${INSTALL_SCRIPT_SHELL} https://opencode.ai/install | bash`;
const QWEN_INSTALL_TEMPLATE =
  process.platform === "win32"
    ? "powershell -Command \"Invoke-WebRequest 'https://qwen-code-assets.oss-cn-hangzhou.aliyuncs.com/installation/install-qwen.bat' -OutFile (Join-Path $env:TEMP 'install-qwen.bat'); & (Join-Path $env:TEMP 'install-qwen.bat')\""
    : `${INSTALL_SCRIPT_SHELL} https://qwen-code-assets.oss-cn-hangzhou.aliyuncs.com/installation/install-qwen.sh | bash`;

type AgentDefinitionInput = Omit<AgentDefinition, "selfUpdate" | "releases" | "installer" | "usageNotes" | "authFields" | "skillCatalog" | "executablePathCandidates" | "supportsUsageStatus" | "usageDashboardUrl" | "supportsAccountSwitch" | "npmPackage"> & {
  npmPackage?: string | null;
  selfUpdate?: AgentDefinition["selfUpdate"];
  releases?: AgentDefinition["releases"];
  installer?: AgentDefinition["installer"];
  usageNotes?: string[];
  authFields?: AgentDefinition["authFields"];
  skillCatalog?: AgentDefinition["skillCatalog"];
  executablePathCandidates?: AgentExecutablePathCandidate[];
  supportsUsageStatus?: boolean;
  usageDashboardUrl?: string | null;
  supportsAccountSwitch?: boolean;
};

const POSIX_PLATFORMS: NodeJS.Platform[] = ["darwin", "linux"];

function withoutWindowsCommandExtension(alias: string): string {
  return alias.replace(/\.(cmd|exe)$/i, "");
}

function standardExecutablePathCandidates(aliases: string[]): AgentExecutablePathCandidate[] {
  return aliases.flatMap((alias) => {
    const windowsAlias = withoutWindowsCommandExtension(alias);
    return [
      { path: `%APPDATA%\\npm\\${windowsAlias}.cmd`, platforms: ["win32"] },
      { path: `%APPDATA%\\npm\\${windowsAlias}.exe`, platforms: ["win32"] },
      { path: `/opt/homebrew/bin/${alias}`, platforms: ["darwin"] },
      { path: `/usr/local/bin/${alias}`, platforms: POSIX_PLATFORMS },
      { path: `/usr/bin/${alias}`, platforms: ["linux"] },
      { path: `~/.local/bin/${alias}`, platforms: POSIX_PLATFORMS },
      { path: `~/bin/${alias}`, platforms: POSIX_PLATFORMS }
    ];
  });
}

function agent(input: AgentDefinitionInput): AgentDefinition {
  return {
    ...input,
    usageNotes: input.usageNotes || [],
    authFields: input.authFields || [],
    supportsUsageStatus: input.supportsUsageStatus ?? false,
    usageDashboardUrl: input.usageDashboardUrl ?? null,
    supportsAccountSwitch: input.supportsAccountSwitch ?? false,
    skillCatalog: input.skillCatalog ?? null,
    npmPackage: input.npmPackage ?? null,
    selfUpdate: input.selfUpdate ?? null,
    releases: input.releases ?? null,
    installer: input.installer ?? null,
    executablePathCandidates: [
      ...standardExecutablePathCandidates(input.aliases),
      ...(input.executablePathCandidates || [])
    ]
  };
}

function npmAgent({ packageName, ...input }: Omit<AgentDefinitionInput, "installTemplate" | "npmPackage"> & { packageName: string }): AgentDefinition {
  return agent({
    ...input,
    npmPackage: packageName,
    installTemplate: `npm install -g ${packageName}`
  });
}

const ANTIGRAVITY_INSTALL_TEMPLATE =
  process.platform === "win32"
    ? "powershell -c \"irm https://antigravity.google/cli/install.ps1 | iex\""
    : "curl -fsSL https://antigravity.google/cli/install.sh | bash";
const DROID_INSTALL_TEMPLATE = "curl -fsSL https://app.factory.ai/cli | sh";
const KIMI_INSTALL_TEMPLATE =
  process.platform === "win32"
    ? "powershell -c \"irm https://code.kimi.com/kimi-code/install.ps1 | iex\""
    : "curl -fsSL https://code.kimi.com/kimi-code/install.sh | bash";
const KIRO_INSTALL_TEMPLATE =
  process.platform === "win32"
    ? "powershell -c \"irm https://cli.kiro.dev/install.ps1 | iex\""
    : "curl -fsSL https://cli.kiro.dev/install | bash";
const MISTRAL_VIBE_INSTALL_TEMPLATE =
  process.platform === "win32"
    ? "uv tool install mistral-vibe"
    : "curl -LsSf https://mistral.ai/vibe/install.sh | bash";

const SHARED_AGENT_SKILLS_CONFIG: AgentSkillCatalogConfig = {
  rootDir: "~/.agents/skills",
  entryFileName: "SKILL.md",
  sourceLabel: "Shared agent skills",
  installHint: "skills add --global installs into ~/.agents/skills. These shared skills are available across supported agent environments."
};

export const AGENT_DEFINITIONS: AgentDefinition[] = [
  npmAgent({
    id: "codex",
    label: "Codex",
    aliases: ["codex"],
    launchCommand: "codex --no-alt-screen",
    packageName: "@openai/codex",
    selfUpdate: ["update"],
    description: "OpenAI coding agent CLI",
    supportsUsageStatus: true,
    supportsAccountSwitch: true,
    usageNotes: [
      "Launches Codex inside a Nora-managed worktree for coding tasks.",
      "Set an OpenAI API key if the CLI is not already authenticated on this machine."
    ],
    authFields: [],
    skillCatalog: {
      rootDir: "skills",
      entryFileName: "SKILL.md",
      sourceLabel: "Codex global skills",
      installHint: "Codex-specific skills are loaded from $CODEX_HOME/skills."
    }
  }),
  npmAgent({
    id: "claude",
    label: "Claude Code",
    aliases: ["claude", "claude-code"],
    launchCommand: "claude",
    packageName: "@anthropic-ai/claude-code",
    selfUpdate: ["update"],
    description: "Anthropic coding workflow CLI",
    supportsUsageStatus: true,
    supportsAccountSwitch: true,
    usageNotes: [
      "Runs Claude Code from the selected repository worktree.",
      "Provide an Anthropic API key if the CLI needs direct API authentication."
    ],
    authFields: [],
    skillCatalog: {
      rootDir: "~/.claude/skills",
      entryFileName: "SKILL.md",
      sourceLabel: "Claude Code skills",
      installHint: "Claude Code-specific skills are loaded from ~/.claude/skills."
    }
  }),
  npmAgent({
    id: "pi",
    label: "Pi",
    aliases: ["pi"],
    launchCommand: "pi",
    packageName: "@earendil-works/pi-coding-agent",
    description: "Pi coding harness",
    usageNotes: [
      "Runs Pi in the selected worktree.",
      "Install Pi separately and make sure the `pi` command is on PATH."
    ]
  }),
  agent({
    id: "cursor",
    label: "Cursor Agent",
    aliases: process.platform === "win32" ? ["cursor-agent.cmd", "cursor-agent", "agent.cmd", "agent"] : ["cursor-agent"],
    launchCommand: process.platform === "win32" ? `"${CURSOR_WINDOWS_ROOT}\\cursor-agent.cmd"` : "cursor-agent",
    installTemplate: CURSOR_INSTALL_TEMPLATE,
    selfUpdate: ["update"],
    releases: { url: "https://cursor.com/install", pattern: /downloads\.cursor\.com\/[^/\s]+\/(\d+\.\d+\.\d+)/, from: "text" },
    // Older versions refuse to update themselves while signed out.
    installer: { folder: "/.local/share/cursor-agent/", script: "curl -fsSL https://cursor.com/install | bash" },
    description: "Cursor agent shell entrypoint",
    usageDashboardUrl: "https://www.cursor.com/dashboard",
    supportsUsageStatus: true,
    supportsAccountSwitch: true,
    usageNotes: [
      "Launches the Cursor agent entrypoint inside the current worktree.",
      "Authentication is usually managed by the local Cursor installation."
    ],
    authFields: [],
    executablePathCandidates: [
      { path: `${CURSOR_WINDOWS_ROOT}\\cursor-agent.cmd`, platforms: ["win32"] },
      { path: `${CURSOR_WINDOWS_ROOT}\\agent.cmd`, platforms: ["win32"] }
    ],
    windowsLaunchCommand: `"${CURSOR_WINDOWS_ROOT}\\cursor-agent.cmd"`
  }),
  agent({
    id: "goose",
    label: "Goose",
    aliases: ["goose"],
    launchCommand: "goose session",
    installTemplate: GOOSE_INSTALL_TEMPLATE,
    selfUpdate: ["update"],
    releases: { url: "https://github.com/aaif-goose/goose/releases/latest", pattern: /\/tag\/v(\d+\.\d+\.\d+)$/, from: "address" },
    description: "Open source local AI agent CLI from AAIF",
    usageNotes: [
      "Starts a Goose session in the active repository worktree.",
      "Run goose configure if the CLI has not been connected to a model provider yet."
    ]
  }),
  agent({
    id: "qwen",
    label: "Qwen Code",
    aliases: ["qwen", "qwen-code"],
    launchCommand: "qwen-code",
    installTemplate: QWEN_INSTALL_TEMPLATE,
    npmPackage: "@qwen-code/qwen-code",
    description: "Qwen Code terminal coding agent",
    usageNotes: [
      "Runs Qwen Code in the selected worktree.",
      "Choose an authentication method on first launch or configure the CLI ahead of time."
    ]
  }),
  agent({
    id: "opencode",
    label: "OpenCode",
    aliases: ["opencode"],
    launchCommand: "opencode",
    installTemplate: OPENCODE_INSTALL_TEMPLATE,
    npmPackage: "opencode-ai",
    selfUpdate: ["upgrade"],
    description: "Open source terminal coding agent",
    usageNotes: [
      "Launches OpenCode's terminal interface in the selected worktree.",
      "Configure model provider credentials in OpenCode before starting larger tasks."
    ],
    executablePathCandidates: [
      { path: "~/.opencode/bin/opencode", platforms: ["darwin", "linux", "win32"] }
    ]
  }),
  agent({
    id: "antigravity",
    label: "Antigravity",
    aliases: ["agy"],
    launchCommand: "agy",
    installTemplate: ANTIGRAVITY_INSTALL_TEMPLATE,
    selfUpdate: ["update"],
    // Each platform has its own list, all naming the same version.
    releases: { url: "https://antigravity-cli-auto-updater-974169037036.us-central1.run.app/manifests/linux_amd64.json", pattern: /"version":\s*"(\d+\.\d+\.\d+)"/, from: "text" },
    description: "Antigravity CLI coding agent",
    supportsUsageStatus: true,
    usageNotes: [
      "Runs Antigravity in the selected worktree.",
      "Install Antigravity separately and make sure the `agy` command is on PATH."
    ]
  }),
  agent({
    id: "grok",
    label: "Grok Build",
    aliases: ["grok"],
    launchCommand: "grok",
    installTemplate: GROK_INSTALL_TEMPLATE,
    selfUpdate: ["update"],
    releases: { url: "https://x.ai/cli/stable", pattern: /^\s*(\d+\.\d+\.\d+)\s*$/, from: "text" },
    description: "xAI coding agent CLI",
    usageNotes: [
      "Runs Grok Build in the selected worktree.",
      "Sign in on first launch or set GROK_CODE_XAI_API_KEY for API key authentication."
    ]
  }),
  npmAgent({
    id: "copilot",
    label: "GitHub Copilot CLI",
    aliases: ["copilot"],
    launchCommand: "copilot",
    packageName: "@github/copilot",
    description: "GitHub Copilot coding agent for the command line",
    usageNotes: [
      "Runs Copilot CLI from the active repository worktree.",
      "Requires an active Copilot plan and CLI authentication on first use."
    ]
  }),
  npmAgent({
    id: "cline",
    label: "Cline",
    aliases: ["cline"],
    launchCommand: "cline",
    packageName: "cline",
    description: "Cline terminal coding agent",
    usageNotes: [
      "Runs Cline in the selected worktree.",
      "Install Cline separately and make sure the `cline` command is on PATH."
    ]
  }),
  agent({
    id: "amp",
    label: "Amp",
    aliases: ["amp"],
    launchCommand: "amp",
    installTemplate: AMP_INSTALL_TEMPLATE,
    npmPackage: "@sourcegraph/amp",
    selfUpdate: ["update"],
    description: "Amp terminal coding agent",
    usageNotes: [
      "Runs Amp interactively from the selected worktree.",
      "Sign in to Amp before first use if the CLI is not already authenticated."
    ]
  }),
  npmAgent({
    id: "kilo",
    label: "Kilocode",
    aliases: ["kilo", "kilocode"],
    launchCommand: "kilo",
    packageName: "@kilocode/cli",
    description: "Kilo CLI coding agent",
    usageNotes: [
      "Runs Kilocode in the selected worktree.",
      "Install Kilo Code separately and make sure the `kilo` command is on PATH."
    ]
  }),
  agent({
    id: "kiro",
    label: "Kiro",
    aliases: ["kiro-cli", "kiro"],
    launchCommand: "kiro-cli",
    installTemplate: KIRO_INSTALL_TEMPLATE,
    description: "Kiro CLI coding agent",
    usageNotes: [
      "Runs Kiro in the selected worktree.",
      "Install Kiro separately and make sure the `kiro-cli` command is on PATH."
    ]
  }),
  npmAgent({
    id: "aug",
    label: "Auggie",
    aliases: ["auggie", "aug"],
    launchCommand: "auggie",
    packageName: "@augmentcode/auggie",
    description: "Auggie CLI coding agent",
    usageNotes: [
      "Runs Auggie in the selected worktree.",
      "Install Auggie separately and make sure the `auggie` command is on PATH."
    ]
  }),
  npmAgent({
    id: "autohand",
    label: "Autohand Code",
    aliases: ["autohand"],
    launchCommand: "autohand",
    packageName: "autohand-cli",
    description: "Autohand Code CLI",
    usageNotes: [
      "Runs Autohand Code in the selected worktree.",
      "Install Autohand Code separately and make sure the `autohand` command is on PATH."
    ]
  }),
  agent({
    id: "droid",
    label: "Droid",
    aliases: ["droid"],
    launchCommand: "droid",
    installTemplate: DROID_INSTALL_TEMPLATE,
    description: "Droid CLI coding agent",
    usageNotes: [
      "Runs Droid in the selected worktree.",
      "Install Droid separately and make sure the `droid` command is on PATH."
    ]
  }),
  agent({
    id: "kimi",
    label: "Kimi",
    aliases: ["kimi"],
    launchCommand: "kimi",
    installTemplate: KIMI_INSTALL_TEMPLATE,
    releases: { url: "https://code.kimi.com/kimi-code/latest", pattern: /^\s*(\d+\.\d+\.\d+)\s*$/, from: "text" },
    // `kimi upgrade` reports success without doing anything when nobody can answer it.
    installer: { folder: "/.kimi-code/", script: "curl -fsSL https://code.kimi.com/kimi-code/install.sh | KIMI_NO_MODIFY_PATH=1 bash" },
    description: "Kimi CLI coding agent",
    usageNotes: [
      "Runs Kimi in the selected worktree.",
      "Install Kimi separately and make sure the `kimi` command is on PATH."
    ]
  }),
  agent({
    id: "mistral-vibe",
    label: "Mistral Vibe",
    aliases: ["vibe", "mistral-vibe"],
    launchCommand: "vibe",
    installTemplate: MISTRAL_VIBE_INSTALL_TEMPLATE,
    description: "Mistral Vibe CLI coding agent",
    usageNotes: [
      "Runs Mistral Vibe in the selected worktree.",
      "Install Mistral Vibe separately and make sure the `vibe` command is on PATH."
    ]
  })
];

/** The catalog's display name for a tool or provider kind; Nora's own coordinator is the app, and unknown ids show as-is. */
export function agentToolLabel(toolId: string): string {
  if (toolId === NORA_PROVIDER_KIND) return APP_SHORT_NAME;
  return AGENT_DEFINITIONS.find((tool) => tool.id === toolId)?.label ?? toolId;
}

export function getDefaultToolCommand(tool: Pick<AgentDefinition, "installTemplate">, action: "install" | "remove"): string {
  const installTemplate = tool.installTemplate.trim();
  if (!installTemplate) {
    return "";
  }

  if (action === "install") {
    return installTemplate;
  }

  if (installTemplate.startsWith("npm install -g ")) {
    return installTemplate.replace("npm install -g ", "npm uninstall -g ");
  }

  return "";
}

export function getAgentSkillCatalogConfig(
  toolId: string
): AgentSkillCatalogConfig | null {
  return AGENT_DEFINITIONS.find((tool) => tool.id === toolId)?.skillCatalog || null;
}

export function getSharedAgentSkillCatalogConfig(): AgentSkillCatalogConfig {
  return SHARED_AGENT_SKILLS_CONFIG;
}

export type { AgentSkillCatalogConfig } from "./types/internal.types";
