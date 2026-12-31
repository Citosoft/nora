import { useDiffAnnotations } from "@/components/app/context/diffAnnotationContext";
import {
  readDiffAnnotationIntroSeen,
  writeDiffAnnotationIntroSeen
} from "@/components/app/logic/diffAnnotationIntroPersistence";
import { useCallback, useEffect, useState } from "react";

export function useDiffAnnotationIntroDialog() {
  const { annotationsEnabled } = useDiffAnnotations();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!annotationsEnabled || readDiffAnnotationIntroSeen()) {
      return;
    }

    writeDiffAnnotationIntroSeen();
    setOpen(true);
  }, [annotationsEnabled]);

  const onOpenChange = useCallback((nextOpen: boolean) => {
    setOpen(nextOpen);
  }, []);

  return { open, onOpenChange };
}
