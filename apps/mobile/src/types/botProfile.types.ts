import type { RemoteBot, RuntimeInfo } from "@shared/types/remote-access/runtimeApi.types";
import type { BotRoutineActionRequest, RemoteRoutine } from "@shared/types/remote-access/botProfile.types";
import type { IconName } from "./icon.types";
import type { RuntimeSession } from "@shared/types/remote-access/client/runtimeSession.types";

/** How a routine reads in a bot's profile and its own sheet. */
export interface RoutinePresentation {
  icon: IconName;
  /** A word for what is unusual about it now; null when it simply waits for its next run. */
  status: string | null;
  nextRun: string;
  /** The label says how it ended when it did not go well. */
  lastRun: { label: string; at: string };
  /** Why it was paused for the user, or null. */
  notice: string | null;
}

export interface BotNotificationsPresentation {
  on: boolean;
  detail: string;
  /** The computer sends nothing at all, so this bot's choice has no effect. */
  locked: boolean;
}

export interface BotRoutinesProps {
  runtimeId: string;
  bot: RemoteBot;
  session: RuntimeSession;
  info: RuntimeInfo | null;
}

export interface RoutineSheetProps {
  /** Null before a routine has been opened. */
  routine: RemoteRoutine | null;
  visible: boolean;
  saving: boolean;
  error: string | null;
  onAction: (action: BotRoutineActionRequest["action"]) => void;
  onClose: () => void;
}
