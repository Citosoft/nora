import { useState } from "react";
import { useHtmlPreview } from "@/components/app/hooks/useHtmlPreview";
import type { HtmlPreviewFrameProps } from "@/components/app/types/htmlPreview.types";

/** An agent's HTML running in a sandbox without access to Nora. White behind it, as pages expect of a browser. */
export function HtmlPreviewFrame({ source }: HtmlPreviewFrameProps) {
  const [iframe, setIframe] = useState<HTMLIFrameElement | null>(null);
  const { state, height } = useHtmlPreview(source, iframe);
  if (state.status === "unavailable") return <p role="alert" className="px-4 py-3 text-xs text-muted-foreground">{state.message}</p>;
  if (state.status === "loading") return <div role="status" aria-label="Loading HTML preview" style={{ height }} />;
  return <iframe ref={setIframe} src={state.url} title="HTML preview" sandbox="allow-scripts allow-forms" referrerPolicy="no-referrer"
    style={{ height }} className="block w-full bg-white" />;
}
