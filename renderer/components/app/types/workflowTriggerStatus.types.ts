export interface TriggerStatusFormat {
  locale?: string;
  timeZone?: string;
}

export type TriggerStatusTone = "neutral" | "ok" | "warning" | "error";

export interface TriggerStatusLine {
  tone: TriggerStatusTone;
  text: string;
}
