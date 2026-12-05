import { BOT_KNOWLEDGE_MAX_BYTES } from "@shared/bots/home";
import type { BotKnowledgeUploadResult } from "@/components/app/types/botHome.types";

const BASE64_CHUNK = 0x8000;

/** Only PDFs travel as binary; the main process validates every other type and decodes it as UTF-8 text. */
export function isPdfKnowledgeFile(fileName: string): boolean {
  return fileName.toLowerCase().endsWith(".pdf");
}

export function formatKnowledgeSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function base64Of(bytes: Uint8Array): string {
  let binary = "";
  for (let offset = 0; offset < bytes.length; offset += BASE64_CHUNK) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + BASE64_CHUNK));
  }
  return btoa(binary);
}

/** Reads a picked file into an `import-knowledge` payload, rejecting empty or oversized files before they cross IPC. */
export async function readKnowledgeUpload(file: File): Promise<BotKnowledgeUploadResult> {
  if (file.size === 0) return { ok: false, message: `${file.name} is empty.` };
  if (file.size > BOT_KNOWLEDGE_MAX_BYTES) {
    return { ok: false, message: `${file.name} is larger than ${formatKnowledgeSize(BOT_KNOWLEDGE_MAX_BYTES)}.` };
  }
  try {
    return isPdfKnowledgeFile(file.name)
      ? { ok: true, upload: { fileName: file.name, content: base64Of(new Uint8Array(await file.arrayBuffer())), encoding: "base64" } }
      : { ok: true, upload: { fileName: file.name, content: await file.text(), encoding: "utf8" } };
  } catch {
    return { ok: false, message: `${file.name} could not be read.` };
  }
}
