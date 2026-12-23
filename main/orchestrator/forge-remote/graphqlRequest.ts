import type { ForgeProvider } from "@shared/appTypes";
import { getJsonArray, getJsonObject, type JsonObject } from "../../jsonValue";
import { FORGE_PROVIDER_LABELS } from "@shared/forgeProvider";
import { ForgeRequestError, readForgeResponseError } from "./responseError";

/** GraphQL reports failures inside a 200 response, so a missing `data` object counts as a failed request. */
export async function requestForgeGraphql(
  provider: ForgeProvider,
  url: string,
  headers: Record<string, string>,
  query: string,
  variables: Record<string, string>
): Promise<JsonObject> {
  const response = await fetch(url, { method: "POST", headers, body: JSON.stringify({ query, variables }) });
  if (!response.ok) {
    throw await readForgeResponseError(provider, response);
  }
  const payload = getJsonObject(await response.json());
  const label = FORGE_PROVIDER_LABELS[provider];
  if (getJsonArray(payload?.errors).length) {
    console.warn(`${label} query reported errors`, JSON.stringify(payload?.errors).slice(0, 1000));
  }
  const data = getJsonObject(payload?.data);
  if (!data) {
    throw new ForgeRequestError(provider, `Couldn't load your work from ${label}. Try again later.`);
  }
  return data;
}
