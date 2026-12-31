import type { SettingsCategory } from "@/components/app/types/settingsSearch.types";
import {
  ArrowRightLeft,
  BarChart3,
  BookOpen,
  Bot,
  Building2,
  Cpu,
  FlaskConical,
  Globe,
  Keyboard,
  LayoutDashboard,
  Mic2,
  MessagesSquare,
  Monitor,
  CircleArrowUp,
  MonitorSmartphone,
  Palette,
  PanelTop,
  Plug,
  ScrollText,
  Smartphone,
  Server,
  Shield,
  SlidersHorizontal,
  TerminalSquare,
  Vault
} from "lucide-react";
import { detectKeybindingPlatform } from "@/components/app/logic/keybindings/keybindingSet";

/** The notch island exists only on macOS, so its settings appear only there. */
const isMac = detectKeybindingPlatform() === "darwin";

export const SETTINGS_CATEGORIES: readonly SettingsCategory[] = [
  {
    label: "App",
    items: [
      { value: "general", label: "General", icon: SlidersHorizontal },
      { value: "appearance", label: "Appearance", icon: Palette },
      { value: "workbench", label: "Workbench", icon: LayoutDashboard },
      { value: "terminal", label: "Terminal", icon: TerminalSquare },
      { value: "keybindings", label: "Keybindings", icon: Keyboard },
      { value: "browser", label: "Browser", icon: Globe },
      ...(isMac ? [{ value: "notchIsland" as const, label: "Notch island", icon: PanelTop }] : [])
    ]
  },
  {
    label: "Agents & AI",
    items: [
      { value: "cli", label: "Providers", icon: Bot },
      { value: "threads", label: "Threads", icon: MessagesSquare },
      { value: "bots", label: "Bots", icon: Bot },
      { value: "ai", label: "AI", icon: Bot },
      { value: "voice", label: "Voice", icon: Mic2 },
      { value: "agentUsage", label: "Agent usage", icon: BarChart3 }
    ]
  },
  {
    label: "Tools & devices",
    items: [
      { value: "integrations", label: "Integrations", icon: Plug },
      { value: "mcp", label: "MCP Servers", icon: Server },
      { value: "skills", label: "Skills", icon: ScrollText },
      { value: "vault", label: "Vault", icon: Vault },
      { value: "obsidian", label: "Obsidian", icon: BookOpen },
      { value: "computerUse", label: "Computer Use", icon: Monitor },
      { value: "organizations", label: "Organisations", icon: Building2 },
      { value: "devices", label: "Devices", icon: MonitorSmartphone },
      { value: "updates", label: "Updates", icon: CircleArrowUp },
      { value: "remoteAccess", label: "Nora Relay", icon: Smartphone }
    ]
  },
  {
    label: "Advanced",
    items: [
      { value: "privacy", label: "Privacy", icon: Shield },
      { value: "system", label: "System", icon: Cpu },
      { value: "migrate", label: "Migrate", icon: ArrowRightLeft },
      ...(!__NORA_IS_PRODUCTION__ ? [{ value: "dev" as const, label: "Dev", icon: FlaskConical }] : [])
    ]
  }
];

export const SETTINGS_GROUP_ITEMS = SETTINGS_CATEGORIES.flatMap((category) => category.items);
