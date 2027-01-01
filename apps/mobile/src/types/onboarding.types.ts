/** The artwork of a welcome page: a symbol on a tile shaped like Nora's mark. */
export type OnboardingArtName = "chat" | "approve" | "computer";

/** Artwork in the mark's 100-unit square, in white; `soft` strokes are half strength, like the mark's nose. */
export interface OnboardingArtSpec {
  stops: readonly { offset: number; color: string }[];
  strokes: readonly { path: string; width: number; soft?: boolean }[];
}

export interface OnboardingArtProps {
  name: OnboardingArtName;
  /** Edge length in points. */
  size: number;
}

/** One welcome page before sign-in. */
export interface OnboardingSlide {
  id: string;
  art: OnboardingArtName;
  /** Small caps label above the title, e.g. "Chat". */
  eyebrow: string;
  title: string;
  body: string;
}
