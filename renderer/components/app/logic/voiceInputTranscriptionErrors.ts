import { readIpcErrorMessage } from "@/components/app/logic/ipcErrorMessage";

export function isEmptyVoiceInputTranscriptionError(message: string): boolean {
  const normalized = message.toLowerCase();
  return normalized.includes("no audio was captured")
    || normalized.includes("returned no transcript")
    || normalized.includes("returned no text")
    || normalized.includes("silent or too short");
}

export function logEmptyVoiceInputTranscription(message: string): void {
  console.info("[nora] Voice input skipped:", message);
}

/** The message to show for a failed transcription, or null when the recording was just empty or silent. */
export function voiceInputFailureMessage(error: unknown): string | null {
  const message = readIpcErrorMessage(error, "Unknown transcription error.");
  if (isEmptyVoiceInputTranscriptionError(message)) {
    logEmptyVoiceInputTranscription(message);
    return null;
  }
  return `Voice input failed: ${message}`;
}
