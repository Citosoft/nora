import type { OnboardingArtName, OnboardingArtSpec } from "@/types/onboarding.types";

/** Each page takes one stretch of the mark's sunrise, so swiping through them arrives at the full mark. */
export const onboardingArt: Readonly<Record<OnboardingArtName, OnboardingArtSpec>> = Object.freeze({
  chat: {
    stops: [{ offset: 0, color: "#3F2BE0" }, { offset: 1, color: "#A060F8" }],
    strokes: [{ path: "M36 29H64Q73 29 73 38V53Q73 62 64 62H49L38 72V62H36Q27 62 27 53V38Q27 29 36 29Z", width: 8 }, { path: "M41 45.5H59", width: 8, soft: true }]
  },
  approve: {
    stops: [{ offset: 0, color: "#A24BEA" }, { offset: 0.55, color: "#EE5F92" }, { offset: 1, color: "#FF8A78" }],
    strokes: [{ path: "M30 52L44 66L71 36", width: 12 }]
  },
  computer: {
    stops: [{ offset: 0, color: "#EE5F92" }, { offset: 0.5, color: "#FF8568" }, { offset: 1, color: "#FFB45C" }],
    strokes: [{ path: "M34 31H66Q72 31 72 37V52Q72 58 66 58H34Q28 58 28 52V37Q28 31 34 31Z", width: 8 }, { path: "M38 72H62", width: 8, soft: true }]
  }
});
