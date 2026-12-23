import { useId, useState } from "react";
import { MarkdownText } from "@/components/MarkdownText";
import type { ReviewSectionPanelProps } from "@/types/approvals.types";

export function ReviewSectionPanel({ section, draft, disabled, onChange }: ReviewSectionPanelProps) {
  const titleId = useId();
  const [editing, setEditing] = useState(false);
  const text = draft ?? section.answeredContent ?? section.content;
  const edited = draft === null ? section.answeredContent !== null : draft !== section.content;
  const showEditor = editing && draft !== null;
  return (
    <section className="panel" aria-labelledby={titleId}>
      <header>
        <h2 id={titleId}>{section.title}</h2>
        {edited && <span className="badge">{draft === null ? "Edited by the approver" : "Edited"}</span>}
        {draft !== null && (
          <div className="panel-actions">
            {edited && <button type="button" className="text-button" disabled={disabled} onClick={() => onChange(section.content)}>Undo edits</button>}
            <button type="button" className="text-button" disabled={disabled} onClick={() => setEditing((current) => !current)}>{editing ? "Preview" : "Edit"}</button>
          </div>
        )}
      </header>
      {showEditor
        ? <textarea className="input textarea editor" aria-labelledby={titleId} rows={16} maxLength={section.maxLength} value={draft} disabled={disabled} onChange={(event) => onChange(event.target.value)} />
        : text.trim() === "" ? <p className="none">{section.path === null ? "No message was included." : "This document is empty."}</p>
        : section.isMarkdown ? <MarkdownText>{text}</MarkdownText>
        : <pre className="document" tabIndex={0} aria-labelledby={titleId}>{text}</pre>}
    </section>
  );
}
