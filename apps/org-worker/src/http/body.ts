import { ORG_LIMITS } from "@shared/org-server/constants";
import { OrgFailure } from "../core/orgFailure";
import type { z } from "zod";

async function readTextBounded(request: Request, maxBytes: number): Promise<string> {
  const lengthHeader = request.headers.get("Content-Length");
  if (lengthHeader !== null) {
    const declared = Number(lengthHeader);
    if (Number.isFinite(declared) && declared > maxBytes) throw new OrgFailure("invalid", "Request body too large.");
  }
  if (request.body === null) return "";
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel();
        throw new OrgFailure("invalid", "Request body too large.");
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const combined = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    combined.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder().decode(combined);
}

export async function readJsonBody<T extends z.ZodType>(request: Request, schema: T): Promise<z.output<T>> {
  const text = await readTextBounded(request, ORG_LIMITS.requestBodyMaxBytes);
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    throw new OrgFailure("invalid", "Request body must be JSON.");
  }
  const parsed = schema.safeParse(json);
  if (!parsed.success) throw new OrgFailure("invalid", "Request body failed validation.");
  return parsed.data;
}

/** Decodes and validates one path segment. */
export function pathId<T extends z.ZodType>(raw: string, schema: T, message: string): z.output<T> {
  let decoded: string;
  try {
    decoded = decodeURIComponent(raw);
  } catch {
    throw new OrgFailure("invalid", message);
  }
  const parsed = schema.safeParse(decoded);
  if (!parsed.success) throw new OrgFailure("invalid", message);
  return parsed.data;
}

/** Validates a request's query string as a flat object of its parameters. */
export function readQuery<T extends z.ZodType>(request: Request, schema: T, message: string): z.output<T> {
  const parsed = schema.safeParse(Object.fromEntries(new URL(request.url).searchParams));
  if (!parsed.success) throw new OrgFailure("invalid", message);
  return parsed.data;
}
