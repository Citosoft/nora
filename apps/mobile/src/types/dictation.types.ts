export interface DictationTranscript {
  settled: string;
  guess: string;
}

export interface Dictation {
  /** False where the device or browser has no speech recognition, so no microphone is offered. */
  available: boolean;
  listening: boolean;
  error: string | null;
  toggle(): void;
  stop(): void;
}
