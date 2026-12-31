export interface ServerBotsNotice {
  ended: boolean;
  text: string;
  upgradeUrl: string | null;
  /** The trial's end date when this only says that it has started, which is said until dismissed. */
  startOf: string | null;
}
/** `choosing` is where a server is being picked for a bot, so the terms are always said; elsewhere only what needs attention soon. */
export type ServerBotsNoticePlace = "choosing" | "list";
export interface ServerBotsPlanNoticeProps { place: ServerBotsNoticePlace; className?: string }
export interface UpgradeActionsProps { url: string }
