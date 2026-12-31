import type { ForgeProvider } from "@shared/appTypes";
import { getJsonArray, getJsonObject, getString, type JsonObject } from "../../jsonValue";
import { FORGE_PROVIDER_LABELS } from "@shared/forgeProvider";

const MAX_VALIDATION_MESSAGE_LENGTH = 200;

/** A failed forge API response, reduced to a short message that is safe to show the user. */
export class ForgeRequestError extends Error {
  constructor(readonly provider: ForgeProvider, message: string) {
    super(message);
    this.name = "ForgeRequestError";
  }
}

function isRateLimited(response: Response, detail: string): boolean {
  if (response.status === 429) {
    return true;
  }
  return response.status === 403 && (response.headers.get("x-ratelimit-remaining") === "0" || /rate limit/i.test(detail));
}

/** Detects a 401 response whose provider payload reports an expired access token. */
export function isExpiredTokenResponse(response: Response, detail: string): boolean {
  if (response.status !== 401) {
    return false;
  }
  const payload = parseJsonObject(detail);
  const fields = [
    getString(payload?.error),
    getString(payload?.error_description),
    getString(payload?.message),
    detail
  ];
  return fields.some((value) => !!value && (value === "expired_token" || /\bexpired\b/i.test(value)));
}

function parseJsonObject(detail: string): JsonObject | null {
  try {
    return getJsonObject(JSON.parse(detail));
  } catch {
    return null;
  }
}

function joinMessages(entries: unknown[]): string {
  return entries
    .map((entry) => getString(entry)?.trim())
    .filter((entry): entry is string => !!entry)
    .join(" ");
}

/** Validation failures (e.g. "A pull request already exists") carry a message worth showing; everything else stays generic. */
function readValidationMessage(detail: string): string | null {
  const payload = parseJsonObject(detail);
  const specific = joinMessages(getJsonArray(payload?.errors).map((entry) => getJsonObject(entry)?.message));
  // GitLab reports validation failures as a `message` string array.
  const listed = joinMessages(getJsonArray(payload?.message));
  const message = specific || listed || getString(payload?.message)?.trim();
  return message && message.length <= MAX_VALIDATION_MESSAGE_LENGTH ? message : null;
}

function unreachableMessage(provider: ForgeProvider): string {
  return `Couldn't connect to ${FORGE_PROVIDER_LABELS[provider]}. Try again later.`;
}

export function describeForgeResponseFailure(provider: ForgeProvider, response: Response, detail: string): string {
  const label = FORGE_PROVIDER_LABELS[provider];
  if (isRateLimited(response, detail)) {
    return `${label} is temporarily limiting requests. Reconnect your account or try again later.`;
  }
  if (isExpiredTokenResponse(response, detail)) {
    return `Your ${label} token expired. Reconnect your account and try again.`;
  }
  if (response.status === 401 || response.status === 403 || response.status === 404) {
    return `Couldn't access this repository on ${label}. Reconnect your account and try again.`;
  }
  if (response.status === 400 || response.status === 409 || response.status === 422) {
    const message = readValidationMessage(detail);
    if (message) {
      return message;
    }
  }
  return unreachableMessage(provider);
}

/**
 * Builds a `ForgeRequestError` for the first failed response. The raw provider body is logged for
 * diagnosis but never reaches the UI.
 */
export async function readForgeResponseError(
  provider: ForgeProvider,
  ...responses: Array<Response | null>
): Promise<ForgeRequestError> {
  const failed = responses.find((response): response is Response => !!response && !response.ok)
    ?? responses.find((response): response is Response => !!response);
  if (!failed) {
    return new ForgeRequestError(provider, unreachableMessage(provider));
  }
  const detail = await failed.text().catch(() => "");
  console.warn(`${FORGE_PROVIDER_LABELS[provider]} request failed (${failed.status} ${failed.url})`, detail || failed.statusText);
  return new ForgeRequestError(provider, describeForgeResponseFailure(provider, failed, detail));
}
