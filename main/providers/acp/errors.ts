import { RequestError } from "@agentclientprotocol/sdk";
import type { ExecutionFailure } from "@shared/types/conversation/contracts.types";

/** ACP's `auth_required` error code: the agent needs `authenticate` before it will create or run sessions. */
const AUTH_REQUIRED = -32000;
const MAX_ERROR_MESSAGE_CHARS = 400;

const GENERIC_RPC_MESSAGES = new Set([
  "internal error",
  "invalid params",
  "invalid request",
  "method not found",
  "parse error",
  "server error",
  "request failed",
  "unknown error",
  "error"
]);

const USAGE_LIMIT_PATTERN = /\b(usage[- ]?based|usage limit|additional model|model usage|spend(?:ing)? limit|on-demand usage|quota(?:\s+exceeded|\s+reached)?|rate[- ]?limit(?:ed)?|too many requests|429|insufficient credits?|credit limit|plan limit|monthly limit|billing limit|limit reached|limit exceeded|upgrade your plan|resource_exhausted|hard limit)\b/i;

const AUTH_MESSAGE_PATTERN = /\b(auth(?:entication)? required|not signed in|sign in|unauthorized|invalid api key|expired (?:token|session)|login required)\b/i;

export function isAcpAuthRequired(error: unknown): error is RequestError {
  return error instanceof RequestError && error.code === AUTH_REQUIRED;
}

/** An error response means the agent answered, so the outcome is known; anything else (exit, timeout) is not. */
export function isAcpAgentResponse(error: unknown): error is RequestError {
  return error instanceof RequestError;
}

function cleanText(raw: string): string {
  return raw.replace(/\s+/g, " ").trim().slice(0, MAX_ERROR_MESSAGE_CHARS);
}

function isGenericMessage(text: string): boolean {
  return !text || GENERIC_RPC_MESSAGES.has(text.toLowerCase().replace(/[.!]+$/, ""));
}

function extractRecordMessage(value: unknown, depth = 0): string | null {
  if (depth > 4 || value === null || value === undefined) return null;
  if (typeof value === "string") {
    const cleaned = cleanText(value);
    return isGenericMessage(cleaned) ? null : cleaned;
  }
  if (typeof value !== "object") return null;
  if (Array.isArray(value)) {
    for (const entry of value) {
      const found = extractRecordMessage(entry, depth + 1);
      if (found) return found;
    }
    return null;
  }
  const record = value as Record<string, unknown>;
  for (const key of ["userMessage", "user_message", "detail", "details", "message", "reason", "errorMessage", "error_message", "description", "title", "error"]) {
    if (key in record) {
      const found = extractRecordMessage(record[key], depth + 1);
      if (found) return found;
    }
  }
  return null;
}

function parseTimestamp(value: unknown): string | null {
  if (typeof value === "number" && Number.isFinite(value) && value > 0) {
    const ms = value < 1e12 ? value * 1000 : value;
    const date = new Date(ms);
    return Number.isNaN(date.getTime()) ? null : date.toISOString();
  }
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed) return null;
    const parsed = Date.parse(trimmed);
    if (!Number.isNaN(parsed)) return new Date(parsed).toISOString();
  }
  return null;
}

function extractResetsAt(value: unknown, depth = 0): string | null {
  if (depth > 4 || value === null || value === undefined || typeof value !== "object") return null;
  if (Array.isArray(value)) {
    for (const entry of value) {
      const found = extractResetsAt(entry, depth + 1);
      if (found) return found;
    }
    return null;
  }
  const record = value as Record<string, unknown>;
  for (const key of ["resetsAt", "resets_at", "resetAt", "reset_at", "retryAt", "retry_at"]) {
    if (key in record) {
      const ts = parseTimestamp(record[key]);
      if (ts) return ts;
    }
  }
  for (const key of ["error", "details", "data"]) {
    if (key in record) {
      const found = extractResetsAt(record[key], depth + 1);
      if (found) return found;
    }
  }
  return null;
}

function extractStderrHint(stderr?: string): string | null {
  if (!stderr) return null;
  const lines = stderr.split(/\r?\n/).map((line) => cleanText(line)).filter(Boolean);
  for (let i = lines.length - 1; i >= 0; i--) {
    const line = lines[i];
    if (USAGE_LIMIT_PATTERN.test(line) || AUTH_MESSAGE_PATTERN.test(line)) return line;
  }
  for (let i = lines.length - 1; i >= 0; i--) {
    const line = lines[i];
    if (!isGenericMessage(line) && !/^at\s+/.test(line) && !/^\s*[{}[\]]\s*$/.test(line)) return line;
  }
  return null;
}

function prefixLabel(detail: string, label: string): string {
  const lower = detail.toLowerCase();
  const labelLower = label.toLowerCase();
  const firstWord = labelLower.split(/\s+/)[0] ?? labelLower;
  if (lower.includes(labelLower) || (firstWord.length >= 4 && lower.includes(firstWord))) return detail;
  return `${label}: ${detail}`;
}

export function acpFailure(error: unknown, label: string, stderr?: string): ExecutionFailure {
  if (isAcpAuthRequired(error)) {
    const detail = extractRecordMessage(error.data) ?? (!isGenericMessage(cleanText(error.message)) ? cleanText(error.message) : null);
    if (detail && USAGE_LIMIT_PATTERN.test(detail)) {
      const resetsAt = extractResetsAt(error.data);
      return { code: "usage-limit", message: prefixLabel(detail.replace(/\.+$/, ""), label), ...(resetsAt ? { resetsAt } : {}), retryable: true };
    }
    return { code: "authentication", message: `Sign in to ${label} before sending`, retryable: true };
  }

  if (error instanceof RequestError) {
    const dataMessage = extractRecordMessage(error.data);
    const rpcMessage = cleanText(error.message);
    const specificMessage = dataMessage ?? (!isGenericMessage(rpcMessage) ? rpcMessage : null) ?? extractStderrHint(stderr);
    const resetsAt = extractResetsAt(error.data);

    if (specificMessage) {
      if (USAGE_LIMIT_PATTERN.test(specificMessage)) {
        return {
          code: "usage-limit",
          message: prefixLabel(specificMessage.replace(/\.+$/, ""), label),
          ...(resetsAt ? { resetsAt } : {}),
          retryable: true
        };
      }
      if (AUTH_MESSAGE_PATTERN.test(specificMessage)) {
        return { code: "authentication", message: prefixLabel(specificMessage, label), retryable: true };
      }
      return { code: "provider", message: prefixLabel(specificMessage, label), retryable: true };
    }
  }

  const stderrHint = extractStderrHint(stderr);
  if (stderrHint) {
    if (USAGE_LIMIT_PATTERN.test(stderrHint)) {
      return { code: "usage-limit", message: prefixLabel(stderrHint.replace(/\.+$/, ""), label), retryable: true };
    }
    return { code: "provider", message: prefixLabel(stderrHint, label), retryable: true };
  }

  return { code: "provider", message: `${label} could not run this request; check its configuration and sign-in, then retry`, retryable: true };
}
