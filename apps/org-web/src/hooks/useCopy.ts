import { useCallback, useState } from "react";

/** Copies text and reports how it went, for a button that says "Copied". */
export function useCopy(): { readonly status: "idle" | "copied" | "failed"; readonly copy: (text: string) => void } {
  const [status, setStatus] = useState<"idle" | "copied" | "failed">("idle");
  const copy = useCallback((text: string) => {
    navigator.clipboard.writeText(text).then(() => setStatus("copied"), () => setStatus("failed"));
  }, []);
  return { status, copy };
}
