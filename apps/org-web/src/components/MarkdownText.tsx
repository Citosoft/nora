import Markdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";

/**
 * Other people's Markdown. HTML in it is shown as text, unsafe link schemes are dropped, and images become their
 * description, so opening a page never contacts an address the author chose.
 */
const COMPONENTS: Components = {
  a: ({ href, children }) => href ? <a href={href} target="_blank" rel="noopener noreferrer">{children}</a> : <span>{children}</span>,
  img: ({ alt }) => <span className="image-text">{alt ? `Image: ${alt}` : "Image"}</span>,
  table: ({ children }) => <div className="table-scroll"><table>{children}</table></div>
};

export function MarkdownText({ children }: { readonly children: string }) {
  return <div className="prose"><Markdown remarkPlugins={[remarkGfm]} components={COMPONENTS}>{children}</Markdown></div>;
}
