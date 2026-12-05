import type {
  ComputerUseAuthAnswer,
  ComputerUseAuthPrompt,
  ComputerUseStatus
} from "@shared/types/computer-use/computerUse.types";

export type AnswerComputerUsePrompt = (answer: ComputerUseAuthAnswer) => Promise<void>;

export interface ComputerUsePromptsState {
  prompts: readonly ComputerUseAuthPrompt[];
  answer: AnswerComputerUsePrompt;
}

export interface ComputerUseAuthPromptStackProps {
  conversationId: string;
}

export interface ComputerUseAuthCardProps {
  prompt: ComputerUseAuthPrompt;
  onAnswer: AnswerComputerUsePrompt;
}

import type { ComputerUsePermissionPane } from "@shared/ipc/types/computerUseGateway.types";

export interface ComputerUseStatusState {
  status: ComputerUseStatus | null;
  loading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
  installDriver: () => Promise<void>;
  revokeWindow: (windowId: string) => Promise<void>;
  revokeAllWindows: () => Promise<void>;
  openPermissionSettings: (permission: ComputerUsePermissionPane) => Promise<void>;
}
