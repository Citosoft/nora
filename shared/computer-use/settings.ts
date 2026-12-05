import type { ComputerUseSettings } from "@shared/types/computer-use/settings.types";

export const DEFAULT_COMPUTER_USE_SETTINGS: ComputerUseSettings = {
  enabled: false,
  allowBots: false,
  driverPath: null
};

export function parseComputerUseSettings(input: unknown): ComputerUseSettings {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return DEFAULT_COMPUTER_USE_SETTINGS;
  }
  const candidate = input as Partial<ComputerUseSettings>;
  const rawPath = typeof candidate.driverPath === "string" ? candidate.driverPath.trim() : "";
  return {
    enabled: candidate.enabled === true,
    allowBots: candidate.allowBots === true,
    driverPath: rawPath.length > 0 ? rawPath : null
  };
}
