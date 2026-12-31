import { resolveGitlabHost } from "@shared/forgeHost";
import type { GitlabTokenVerificationResult } from "@shared/appTypes";
import { getJsonObject, getString } from "../../jsonValue";
import { isExpiredTokenResponse } from "./responseError";

/** Verifies a GitLab personal or project access token against `/api/v4/user` on the target host. */
export async function verifyGitlabPersonalAccessToken(
  host: string | null | undefined,
  token: string
): Promise<GitlabTokenVerificationResult> {
  const normalizedHost = resolveGitlabHost(host);
  const trimmedToken = token.trim();
  if (!trimmedToken) {
    return {
      status: "invalid",
      host: normalizedHost,
      message: "Paste a GitLab personal or project access token to connect."
    };
  }

  let response: Response;
  try {
    response = await fetch(`https://${normalizedHost}/api/v4/user`, {
      headers: {
        "PRIVATE-TOKEN": trimmedToken
      }
    });
  } catch {
    return {
      status: "unreachable",
      host: normalizedHost,
      message: `Couldn't connect to ${normalizedHost}. Check the GitLab host URL and try again.`
    };
  }

  if (response.ok) {
    const payload = getJsonObject(await response.json().catch(() => null));
    const accountLabel = getString(payload?.username) ?? getString(payload?.name) ?? null;
    return {
      status: "valid",
      host: normalizedHost,
      accountLabel
    };
  }

  const detail = await response.text().catch(() => "");
  if (isExpiredTokenResponse(response, detail)) {
    return {
      status: "expired",
      host: normalizedHost,
      message: `Your GitLab token on ${normalizedHost} has expired. Generate a new token and paste it above.`
    };
  }
  if (response.status === 401) {
    return {
      status: "invalid",
      host: normalizedHost,
      message: `GitLab on ${normalizedHost} rejected this token. Check the token and host URL, then try again.`
    };
  }
  if (response.status === 403) {
    return {
      status: "invalid",
      host: normalizedHost,
      message: `This GitLab token on ${normalizedHost} doesn't have enough permissions. Use a token with the api scope and try again.`
    };
  }
  return {
    status: "unreachable",
    host: normalizedHost,
    message: `Couldn't verify your GitLab token on ${normalizedHost}. Try again later.`
  };
}
