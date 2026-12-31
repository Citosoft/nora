import { useDiffAnnotationsState } from "@/components/app/hooks/useDiffAnnotationsState";
import type { DiffAnnotationContextValue } from "@/components/app/types/diffAnnotationContext.types";
import { createContext, useContext, type ReactElement, type ReactNode } from "react";

const DiffAnnotationContext = createContext<DiffAnnotationContextValue | null>(null);

export function DiffAnnotationProvider({ children }: { children: ReactNode }): ReactElement {
  const value = useDiffAnnotationsState();
  return <DiffAnnotationContext.Provider value={value}>{children}</DiffAnnotationContext.Provider>;
}

const NO_ANNOTATIONS: DiffAnnotationContextValue = { annotationsEnabled: false, annotations: [], annotationCount: 0, composerTarget: null, isSendingReview: false,
  openComposer() {}, closeComposer() {}, addAnnotation() {}, updateAnnotation() {}, removeAnnotation() {}, clearAnnotations() {},
  getAnnotationsForLine: () => [], getAnnotationCountForPath: () => 0, async sendReviewToAgent() {}, runningAgentTargets: [] };

/** For diffs that cannot be reviewed, such as another computer's: review comments go to this computer's agents. */
export function WithoutDiffAnnotations({ children }: { children: ReactNode }): ReactElement {
  return <DiffAnnotationContext.Provider value={NO_ANNOTATIONS}>{children}</DiffAnnotationContext.Provider>;
}

export function useDiffAnnotations(): DiffAnnotationContextValue {
  const value = useContext(DiffAnnotationContext);
  if (!value) {
    throw new Error("useDiffAnnotations must be used within a DiffAnnotationProvider.");
  }
  return value;
}

export function useOptionalDiffAnnotations(): DiffAnnotationContextValue | null {
  return useContext(DiffAnnotationContext);
}
