import assert from "node:assert/strict";
import test from "node:test";
import { isDevServiceOverrideAllowed, resolveCloudOrgServer, resolveControlPlaneOrigin } from "@main/helpers/serviceEndpoints";
import { NORA_CLOUD_ORG_SERVER_URL } from "@shared/org-server/constants";
import { DEFAULT_CONTROL_PLANE_URL } from "@shared/remote-access/constants";

test("isDevServiceOverrideAllowed rejects packaged non-dev builds", () => {
  assert.equal(isDevServiceOverrideAllowed(true, {}), false);
  assert.equal(isDevServiceOverrideAllowed(true, { NORA_DEV_WATCH: "1" }), true);
  assert.equal(isDevServiceOverrideAllowed(false, {}), true);
});

test("resolveControlPlaneOrigin ignores overrides in packaged production mode and validates dev overrides", () => {
  assert.equal(resolveControlPlaneOrigin({ NORA_CONTROL_PLANE_URL: "https://evil.example" }, false), DEFAULT_CONTROL_PLANE_URL);
  assert.equal(resolveControlPlaneOrigin({}, true), DEFAULT_CONTROL_PLANE_URL);
  assert.equal(
    resolveControlPlaneOrigin({ NORA_CONTROL_PLANE_URL: "https://remote-api-dev.withnora.run/" }, true),
    "https://remote-api-dev.withnora.run"
  );
  assert.throws(() => resolveControlPlaneOrigin({ NORA_CONTROL_PLANE_URL: "http://remote-api-dev.withnora.run" }, true), /NORA_CONTROL_PLANE_URL/);
  assert.throws(() => resolveControlPlaneOrigin({ NORA_CONTROL_PLANE_URL: "https://remote-api-dev.withnora.run/v1" }, true), /NORA_CONTROL_PLANE_URL/);
});

test("resolveCloudOrgServer ignores overrides in packaged production mode and supports dev overrides", () => {
  assert.deepEqual(
    resolveCloudOrgServer({ NORA_ORG_SERVER_URL: "https://evil.example" }, false),
    { origin: NORA_CLOUD_ORG_SERVER_URL, name: "Nora Cloud" }
  );
  assert.deepEqual(resolveCloudOrgServer({}, true), { origin: NORA_CLOUD_ORG_SERVER_URL, name: "Nora Cloud" });
  assert.deepEqual(
    resolveCloudOrgServer({ NORA_ORG_SERVER_URL: "https://teams-dev.withnora.run/" }, true),
    { origin: "https://teams-dev.withnora.run", name: "Nora Cloud (Dev)" }
  );
  assert.deepEqual(
    resolveCloudOrgServer({ NORA_ORG_SERVER_URL: "http://localhost:8787", NORA_ORG_SERVER_NAME: "Local Teams" }, true),
    { origin: "http://localhost:8787", name: "Local Teams" }
  );
  assert.throws(() => resolveCloudOrgServer({ NORA_ORG_SERVER_URL: "http://teams-dev.withnora.run" }, true), /NORA_ORG_SERVER_URL/);
});
