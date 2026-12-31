import { useEffect, useState } from "react";
import { htmlPreviewClient } from "@/components/app/clients/htmlPreviewClient";
import { readIpcErrorMessage } from "@/components/app/logic/ipcErrorMessage";
import { HTML_PREVIEW_INITIAL_HEIGHT, htmlPreviewHeight } from "@/components/app/logic/htmlPreview";
import type { HtmlPreviewState } from "@/components/app/types/htmlPreview.types";

/** Opens the source as an isolated page and follows the height it reports. Each address loads once, so every mount opens a new one. */
export function useHtmlPreview(source: string, iframe: HTMLIFrameElement | null): { state: HtmlPreviewState; height: number } {
  const [state, setState] = useState<HtmlPreviewState>({ status: "loading" });
  const [height, setHeight] = useState(HTML_PREVIEW_INITIAL_HEIGHT);
  useEffect(() => {
    let current = true;
    setState({ status: "loading" });
    htmlPreviewClient.open({ html: source }).then(
      (url) => { if (current) setState({ status: "ready", url }); },
      (error: unknown) => { if (current) setState({ status: "unavailable", message: readIpcErrorMessage(error, "This HTML could not be previewed.") }); }
    );
    return () => { current = false; };
  }, [source]);
  useEffect(() => {
    if (!iframe) return;
    const onMessage = (event: MessageEvent<unknown>): void => {
      if (event.source !== iframe.contentWindow) return;
      const next = htmlPreviewHeight(event.data);
      if (next !== null) setHeight(next);
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [iframe]);
  return { state, height };
}
