import { renderToStaticMarkup } from "react-dom/server";
import { createElement } from "react";
import { describe, expect, it } from "vitest";
import type { Approval } from "@shared/types/org-server/approvals.types";
import { MarkdownText } from "@/components/MarkdownText";
import { currentApprovalStatus, isMarkdownDocument, reviewEdits, reviewSections } from "@/logic/approvalReview";

const approval: Approval = {
  id: "apr_aaaaaaaaaaaaaaaaaaaa", title: "Send the newsletter", message: "Please check.", requestedBy: "user_ada",
  approver: { kind: "role", role: "admin" }, source: { kind: "workflow", workflowName: "Newsletter", runId: "run", stageId: "stage" },
  attachments: [
    { kind: "document", title: "Draft", content: "# Hello", path: "drafts/hello.md" },
    { kind: "link", label: "Preview", url: "https://example.com" },
    { kind: "document", title: "Notes", content: "Background" }
  ],
  status: "pending", createdAt: "2026-12-22T09:00:00.000Z", expiresAt: "2026-12-25T09:00:00.000Z", response: null
};

describe("reviewing an approval", () => {
  it("sends back only text that changed and can be sent back", () => {
    const sections = reviewSections(approval);
    expect(sections.map(({ title, canEdit }) => [title, canEdit])).toEqual([["Request", true], ["Draft", true], ["Notes", false]]);
    expect(reviewEdits(sections, {})).toEqual({});
    expect(reviewEdits(sections, { message: "Please check.", "document-0": "# Hello", "document-2": "Changed" })).toEqual({});
    expect(reviewEdits(sections, { message: "Checked.", "document-0": "# Hi" })).toEqual({
      editedMessage: "Checked.", editedDocuments: [{ path: "drafts/hello.md", content: "# Hi" }]
    });
  });

  it("shows what the approver changed, and only there", () => {
    const sections = reviewSections({ ...approval, status: "approved", response: {
      decision: "approved", comment: "", editedDocuments: [{ path: "drafts/hello.md", content: "# Hi" }], respondedBy: "user_bob", respondedAt: "2026-12-22T10:00:00.000Z"
    } });
    expect(sections.map((section) => section.answeredContent)).toEqual([null, "# Hi", null]);
  });

  it("leaves out an empty message when there are documents to read", () => {
    expect(reviewSections({ ...approval, message: "" }).map((section) => section.title)).toEqual(["Draft", "Notes"]);
    expect(reviewSections({ ...approval, message: "", attachments: [] })).toHaveLength(1);
  });

  it("treats an overdue request as expired before the server marks it", () => {
    expect(currentApprovalStatus(approval, Date.parse("2026-12-24T09:00:00Z"))).toBe("pending");
    expect(currentApprovalStatus(approval, Date.parse("2026-12-25T09:00:00Z"))).toBe("expired");
    expect(currentApprovalStatus({ ...approval, status: "approved" }, Date.parse("2026-12-26T09:00:00Z"))).toBe("approved");
  });

  it("reads Markdown by name", () => {
    expect(["Draft", "a/README.MD", "page.mdx"].every(isMarkdownDocument)).toBe(true);
    expect(["data.csv", "script.ts"].some(isMarkdownDocument)).toBe(false);
  });
});

describe("Markdown from other members", () => {
  it("never renders HTML, images or unsafe links", () => {
    const html = renderToStaticMarkup(createElement(MarkdownText, null,
      "<img src=x onerror=alert(1)>\n\n![logo](https://tracker.example/p.png)\n\n[bad](javascript:alert(1)) [good](https://example.com)"));
    expect(html).not.toContain("<img");
    expect(html).not.toContain("tracker.example");
    expect(html).not.toContain("javascript:");
    expect(html).toContain('href="https://example.com" target="_blank" rel="noopener noreferrer"');
  });
});
