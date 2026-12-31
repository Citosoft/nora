import { ForgeRequestError, readForgeResponseError } from "@main/orchestrator/forge-remote/responseError";
import assert from "node:assert/strict";
import test from "node:test";

function jsonResponse(status: number, body: unknown, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", ...headers } });
}

async function readSilently(...args: Parameters<typeof readForgeResponseError>): Promise<ForgeRequestError> {
  const originalWarn = console.warn;
  console.warn = () => {};
  try {
    return await readForgeResponseError(...args);
  } finally {
    console.warn = originalWarn;
  }
}

test("rate-limited GitHub responses become a short message without the raw payload", async () => {
  const error = await readSilently("github", jsonResponse(403, {
    message: "API rate limit exceeded for 90.213.76.180. (But here's the good news: Authenticated requests get a higher rate limit.)",
    documentation_url: "https://docs.github.com/rest/overview/resources-in-the-rest-api#rate-limiting"
  }, { "x-ratelimit-remaining": "0" }));

  assert.ok(error instanceof ForgeRequestError);
  assert.equal(error.provider, "github");
  assert.equal(error.message, "GitHub is temporarily limiting requests. Reconnect your account or try again later.");
  assert.doesNotMatch(error.message, /90\.213|documentation_url/);
});

test("authorization failures ask the user to reconnect", async () => {
  const error = await readSilently("gitlab", jsonResponse(401, { message: "401 Unauthorized" }));
  assert.equal(error.provider, "gitlab");
  assert.equal(error.message, "Couldn't access this repository on GitLab. Reconnect your account and try again.");
});

test("expired GitLab tokens report expiry and identify gitlab for reconnect", async () => {
  const error = await readSilently("gitlab", jsonResponse(401, {
    error: "invalid_token",
    error_description: "Token is expired. You can either do re-authorization or token refresh."
  }));
  assert.equal(error.provider, "gitlab");
  assert.equal(error.message, "Your GitLab token expired. Reconnect your account and try again.");
  assert.doesNotMatch(error.message, /invalid_token|re-authorization/);
});

test("validation failures keep the provider's specific reason", async () => {
  const github = await readSilently("github", jsonResponse(422, {
    message: "Validation Failed",
    errors: [{ message: "A pull request already exists for owner:feature." }]
  }));
  assert.equal(github.message, "A pull request already exists for owner:feature.");

  const gitlab = await readSilently("gitlab", jsonResponse(409, { message: ["Another open merge request already exists for this source branch: !12"] }));
  assert.equal(gitlab.message, "Another open merge request already exists for this source branch: !12");
});

test("the first failed response is described when several requests run together", async () => {
  const error = await readSilently("github", new Response("[]", { status: 200 }), null, new Response("boom", { status: 502 }));
  assert.equal(error.message, "Couldn't connect to GitHub. Try again later.");
});
