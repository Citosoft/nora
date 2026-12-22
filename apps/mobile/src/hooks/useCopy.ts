import { useCallback, useEffect, useState } from "react";
import * as Clipboard from "expo-clipboard";
import { haptics } from "@/platform/haptics";

const confirmMs = 1_600;

/** Copies text and reports success briefly, so the button that did it can say so. */
export function useCopy(text: string): { copied: boolean; copy: () => void } {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return undefined;
    const timer = setTimeout(() => setCopied(false), confirmMs);
    return () => clearTimeout(timer);
  }, [copied]);
  const copy = useCallback(() => {
    Clipboard.setStringAsync(text).then(() => { haptics.select(); setCopied(true); }, () => undefined);
  }, [text]);
  return { copied, copy };
}
