import type { AgentToolConfig } from "@shared/appTypes";
import { getToolEnvFromConfigs } from "./runtimeFacade";

export class ToolingRuntimeService {
  constructor(private readonly getToolConfigs: () => Record<string, AgentToolConfig>) {}

  getToolEnv(toolId: string): Record<string, string> {
    return getToolEnvFromConfigs(this.getToolConfigs(), toolId);
  }
}
