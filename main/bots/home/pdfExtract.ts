import { BOT_KNOWLEDGE_EXTRACTED_MAX_CHARS } from "@shared/bots/home";
import type { UnpdfModule } from "@main/types/bots/pdfText.types";

const NO_TEXT = "(No extractable text was found in this PDF. It may be scanned or image-only.)";

let unpdf: UnpdfModule | null = null;
/** `unpdf` is ESM-only; Electron's Node loads it through require(), on first use so app startup does not pay for pdf.js. */
function loadUnpdf(): UnpdfModule {
  unpdf ??= require("unpdf") as UnpdfModule;
  return unpdf;
}

function readFailure(error: unknown): Error {
  if (error instanceof Error && error.name === "PasswordException") return new Error("This PDF is password-protected. Remove the password and add it again.");
  return new Error(`This PDF could not be read${error instanceof Error && error.message ? `: ${error.message}` : "."}`);
}

/** The text of a bot knowledge PDF, via pdf.js, tidied and capped like other knowledge files; image-only PDFs get a short note instead. */
export async function extractPdfText(buffer: Buffer): Promise<string> {
  if (!buffer.subarray(0, 5).toString("latin1").startsWith("%PDF-")) throw new Error("The file does not appear to be a valid PDF.");
  const { getDocumentProxy, extractText } = loadUnpdf();
  const document = await getDocumentProxy(new Uint8Array(buffer)).catch((error: unknown) => { throw readFailure(error); });
  try {
    const { text } = await extractText(document, { mergePages: true }).catch((error: unknown) => { throw readFailure(error); });
    const tidy = text.replace(/\u0000/g, "").replace(/[ \t]{2,}/g, " ").replace(/\n{3,}/g, "\n\n").trim();
    return tidy ? tidy.slice(0, BOT_KNOWLEDGE_EXTRACTED_MAX_CHARS) : NO_TEXT;
  } finally {
    await document.loadingTask.destroy().catch(() => undefined);
  }
}
