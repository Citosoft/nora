import type { DictationTranscript } from "@/types/dictation.types";

const join = (left: string, right: string): string => {
  const next = right.trim();
  if (!next) return left;
  return left && !/\s$/.test(left) ? `${left} ${next}` : `${left}${next}`;
};

/** Recognisers send growing guesses for the current phrase, then its final wording; finished phrases are kept as heard. */
export function hearPhrase(transcript: DictationTranscript, phrase: string, final: boolean): DictationTranscript {
  return final ? { settled: join(transcript.settled, phrase), guess: "" } : { ...transcript, guess: phrase };
}

/** The message field's text while dictating, starting from whatever had been typed. */
export const dictatedText = (transcript: DictationTranscript): string => join(transcript.settled, transcript.guess);
