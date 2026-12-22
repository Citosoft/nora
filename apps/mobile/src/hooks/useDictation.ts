import { useCallback, useEffect, useRef, useState } from "react";
import { ExpoSpeechRecognitionModule, useSpeechRecognitionEvent } from "expo-speech-recognition";
import type { Dictation, DictationTranscript } from "@/types/dictation.types";
import { dictatedText, hearPhrase } from "@/state/dictation";

/** Recogniser codes that only mean "nothing was said" or "we stopped it". */
const quietErrors: ReadonlySet<string> = new Set(["aborted", "no-speech", "speech-timeout"]);

/** Speech to text into a draft, using the device's own recogniser. Events are global, so only the composer that started listens. */
export function useDictation(text: string, onText: (text: string) => void): Dictation {
  const [available] = useState(() => ExpoSpeechRecognitionModule.isRecognitionAvailable());
  const [listening, setListening] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const active = useRef(false);
  const transcript = useRef<DictationTranscript>({ settled: "", guess: "" });

  useSpeechRecognitionEvent("result", (event) => {
    if (!active.current) return;
    transcript.current = hearPhrase(transcript.current, event.results[0]?.transcript ?? "", event.isFinal);
    onText(dictatedText(transcript.current));
  });
  useSpeechRecognitionEvent("end", () => { active.current = false; setListening(false); });
  useSpeechRecognitionEvent("error", (event) => {
    if (!active.current) return;
    active.current = false;
    setListening(false);
    if (quietErrors.has(event.error)) return;
    setError(event.error === "not-allowed" ? "Allow microphone and speech recognition access to dictate." : "Dictation stopped working. Try again.");
  });

  /** Ends at once and ignores late results, so words still being recognised cannot land in the next message. */
  const stop = useCallback((): void => {
    if (!active.current) return;
    active.current = false;
    setListening(false);
    ExpoSpeechRecognitionModule.abort();
  }, []);
  useEffect(() => stop, [stop]);

  const start = async (): Promise<void> => {
    setError(null);
    try {
      const permission = await ExpoSpeechRecognitionModule.requestPermissionsAsync();
      if (!permission.granted) return setError("Allow microphone and speech recognition access to dictate.");
      transcript.current = { settled: text, guess: "" };
      active.current = true;
      setListening(true);
      ExpoSpeechRecognitionModule.start({ lang: Intl.DateTimeFormat().resolvedOptions().locale, interimResults: true, continuous: true, addsPunctuation: true });
    } catch {
      active.current = false;
      setListening(false);
      setError("Dictation isn't available right now.");
    }
  };
  return { available, listening, error, stop, toggle: () => { if (active.current) stop(); else void start(); } };
}
