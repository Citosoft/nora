import { parseTaskLink } from "@shared/taskLink";
import { parseIssueReference } from "@/components/app/logic/forge-items/issueReference";
import { isComposerTagLink, parseComposerTag } from "@shared/conversations/composerTags";
import { ComposerTagPill } from "./ComposerTagPill";
import { IssueReferencePill } from "./IssueReferencePill";
import { memo, useMemo } from "react";
import type { MouseEvent, ReactNode } from "react";
import ReactMarkdown, { defaultUrlTransform, type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import { markdownHtmlPlugins } from "@/components/app/logic/markdownHtml";
import { messageHtmlPlugins } from "@/components/app/logic/messageHtml";
import { fencedHtml } from "@/components/app/logic/htmlPreview";
import { cn } from "@/lib/utils";
import type { MarkdownRendererProps } from "@/components/app/types/markdownRenderer.types";

import { resolveHomepageFaviconUrl } from "@/components/app/logic/projectHomepage";
import { openWebLink } from "@/components/app/logic/openWebLink";
import { markdownMentions } from "@/components/app/logic/markdownMentions";
import { ReferencePill } from "./ReferencePill";
import { HtmlBlock } from "./HtmlBlock";

function buildMarkdownComponents({ onLinkClick, showLinkIcons, mentions, renderHtml }: Pick<MarkdownRendererProps, "onLinkClick" | "showLinkIcons" | "mentions" | "renderHtml">): Components {
  return {
  h1: ({ children }: { children?: ReactNode }) => <h1 className="mt-5 text-2xl font-semibold tracking-tight text-foreground first:mt-0">{children}</h1>,
  h2: ({ children }: { children?: ReactNode }) => <h2 className="mt-4 text-xl font-semibold tracking-tight text-foreground first:mt-0">{children}</h2>,
  h3: ({ children }: { children?: ReactNode }) => <h3 className="mt-4 text-lg font-semibold text-foreground first:mt-0">{children}</h3>,
  h4: ({ children }) => <h4 className="mt-4 text-base font-semibold text-foreground first:mt-0">{children}</h4>,
  h5: ({ children }) => <h5 className="mt-4 text-sm font-semibold text-foreground first:mt-0">{children}</h5>,
  h6: ({ children }) => <h6 className="mt-4 text-sm font-medium text-muted-foreground first:mt-0">{children}</h6>,
  p: ({ children }: { children?: ReactNode }) => <p className="mt-3 whitespace-pre-wrap text-sm leading-7 text-foreground first:mt-0">{children}</p>,
  ul: ({ children, className }) => <ul className={cn("mt-3 list-disc space-y-2 pl-6 text-sm leading-7 text-foreground first:mt-0", className)}>{children}</ul>,
  ol: ({ children }: { children?: ReactNode }) => <ol className="mt-3 list-decimal space-y-2 pl-6 text-sm leading-7 text-foreground first:mt-0">{children}</ol>,
  li: ({ children, className }) => <li className={cn("pl-1 marker:text-muted-foreground [&.task-list-item]:list-none", className)}>{children}</li>,
  span: ({ node, children, ...props }) => {
    const bot = mentions?.find((candidate) => candidate.id === node?.properties.dataBotMention);
    return bot ? <ReferencePill icon={bot.icon} title={bot.detail}>{bot.name}</ReferencePill> : <span {...props}>{children}</span>;
  },
  a: ({ children, href, title }) => {
    const label = typeof children === "string" ? children : Array.isArray(children) ? children.filter((child) => typeof child === "string").join("") : "";
    const tag = parseComposerTag(href, label);
    if (tag) return <ComposerTagPill tag={tag} />;
    const reference = parseIssueReference(href, title, label);
    const favicon = showLinkIcons && !reference && href && /^https?:\/\//i.test(href) ? resolveHomepageFaviconUrl(href) : null;
    const handleClick = (event: MouseEvent<HTMLAnchorElement>) => {
      if (!href || href.startsWith("#")) {
        return;
      }

      // The window itself never follows links, so every one needs a handler.
      event.preventDefault();
      (onLinkClick ?? openWebLink)(href);
    };

    return (
      <a className={reference ? "inline rounded-full no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" : "text-primary underline underline-offset-4"} href={href} title={reference ? reference.webUrl : title} onClick={handleClick}>
        {favicon && <img key={favicon} className="mr-1.5 inline-block size-3.5 align-[-0.15em]" src={favicon} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer"
          onError={(event) => { event.currentTarget.hidden = true; }} />}
        {reference ? <IssueReferencePill reference={reference} /> : children}
      </a>
    );
  },
  blockquote: ({ children }: { children?: ReactNode }) => (
    <blockquote className="mt-4 border-l-2 border-border pl-4 italic text-muted-foreground first:mt-0">{children}</blockquote>
  ),
  hr: () => <hr className="mt-4 border-border/60 first:mt-0" />,
  table: ({ children }: { children?: ReactNode }) => (
    <div className="mt-4 overflow-x-auto first:mt-0">
      <table className="w-full border-collapse text-left text-sm">{children}</table>
    </div>
  ),
  thead: ({ children }: { children?: ReactNode }) => <thead className="border-b border-border/60">{children}</thead>,
  tbody: ({ children }: { children?: ReactNode }) => <tbody>{children}</tbody>,
  tr: ({ children }: { children?: ReactNode }) => <tr className="border-b border-border/40 last:border-b-0">{children}</tr>,
  th: ({ children, style }) => <th style={style} className="px-3 py-2 font-medium text-foreground">{children}</th>,
  td: ({ children, style }) => <td style={style} className="px-3 py-2 align-top text-foreground">{children}</td>,
  code: ({ children, className }) => <code className={cn("rounded bg-muted px-1.5 py-0.5 font-mono text-xs text-foreground", className)}>{children}</code>,
  // The pre element identifies every fenced block, including fences without a language.
  pre: ({ children, node }) => {
    const html = renderHtml ? fencedHtml(node) : null;
    return html !== null ? <HtmlBlock source={html} /> : <pre className="mt-3 max-w-full overflow-x-auto rounded-md border bg-muted/50 px-4 py-3 text-xs leading-6 first:mt-0 [&>code]:block [&>code]:rounded-none [&>code]:bg-transparent [&>code]:p-0">{children}</pre>;
  },
  input: ({ checked, disabled, type }: { checked?: boolean; disabled?: boolean; type?: string }) => {
    if (type !== "checkbox") {
      return null;
    }

    return <input type="checkbox" checked={checked} disabled={disabled ?? true} readOnly className="mr-2 translate-y-[1px]" />;
  }
  };
}

const REMARK_PLUGINS = [remarkGfm];

export const MarkdownRenderer = memo(function MarkdownRenderer({ children, className, onLinkClick, allowHtml = false, renderHtml = false, showLinkIcons, mentions }: MarkdownRendererProps) {
  const components = useMemo(() => buildMarkdownComponents({ onLinkClick, showLinkIcons, mentions, renderHtml }), [onLinkClick, showLinkIcons, mentions, renderHtml]);
  const rehypePlugins = useMemo(() => [
    ...(renderHtml ? messageHtmlPlugins : allowHtml ? markdownHtmlPlugins : []),
    ...(mentions?.length ? [markdownMentions(mentions)] : [])
  ], [allowHtml, renderHtml, mentions]);
  return (
    <div className={className}>
      <ReactMarkdown remarkPlugins={REMARK_PLUGINS} rehypePlugins={rehypePlugins} components={components}
        urlTransform={(url, key) => key === "href" && (isComposerTagLink(url) || (onLinkClick && (parseTaskLink(url) || /^(?:file:|[a-z]:[\\/])/i.test(url)))) ? url : defaultUrlTransform(url)}>
        {children}
      </ReactMarkdown>
    </div>
  );
});
