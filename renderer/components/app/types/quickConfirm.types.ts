export interface QuickConfirmAction {
  id: string;
  label: string;
  reply: string;
  intent: "confirm" | "decline";
}

export interface QuickConfirmActionsProps {
  actions: readonly QuickConfirmAction[];
  onSelect(reply: string): Promise<void>;
}
