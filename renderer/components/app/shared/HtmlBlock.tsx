import { useState } from "react";
import { Check, Code, Copy, Eye } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useCopyToClipboard } from "@/components/app/hooks/useCopyToClipboard";
import { isCompleteHtmlPage } from "@/components/app/logic/htmlPreview";
import type { HtmlBlockProps } from "@/components/app/types/htmlPreview.types";
import { HtmlPreviewFrame } from "./HtmlPreviewFrame";

/** A fenced HTML block: whole pages open as a preview, snippets as code, and either can be switched. */
export function HtmlBlock({ source }: HtmlBlockProps) {
  const [choice, setChoice] = useState<"preview" | "code" | null>(null);
  const { copied, copy } = useCopyToClipboard();
  const view = choice ?? (isCompleteHtmlPage(source) ? "preview" : "code");
  return <section aria-label="HTML" className="mt-3 max-w-full overflow-hidden rounded-md border bg-muted/50 first:mt-0">
    <div className="flex items-center gap-1 border-b px-2 py-1">
      <span className="min-w-0 flex-1 px-2 text-xs text-muted-foreground">HTML</span>
      <Button type="button" variant="ghost" size="sm" onClick={() => setChoice(view === "preview" ? "code" : "preview")}>
        {view === "preview" ? <Code className="size-3.5" aria-hidden="true" /> : <Eye className="size-3.5" aria-hidden="true" />}
        {view === "preview" ? "Show code" : "Preview"}
      </Button>
      <Button type="button" variant="ghost" size="sm" onClick={() => copy(source)}>
        {copied ? <Check className="size-3.5" aria-hidden="true" /> : <Copy className="size-3.5" aria-hidden="true" />}
        {copied ? "Copied" : "Copy"}
      </Button>
    </div>
    {view === "preview" ? <HtmlPreviewFrame source={source} />
      : <pre className="max-h-[640px] overflow-auto px-4 py-3 text-xs leading-6"><code className="block bg-transparent p-0 font-mono text-foreground">{source}</code></pre>}
  </section>;
}
