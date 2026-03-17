"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { buildPayload } = require("../scripts/release/send-slack");

test("buildPayload renders success messages with approvers and PR URL", () => {
  const payload = buildPayload({
    kind: "success",
    repoLabel: "backend",
    repository: "trycourier/backend",
    version: "1.2.3",
    commitCount: "5",
    prStatus: "New PR Created",
    prUrl: "https://github.com/trycourier/backend/pull/1",
    audience: "<@U123> `xehl`",
  });

  assert.match(payload.text, /release PR is ready for review/);
  assert.match(
    JSON.stringify(payload),
    /https:\/\/github.com\/trycourier\/backend\/pull\/1/,
  );
  assert.match(JSON.stringify(payload), /<@U123>/);
});

test("buildPayload renders failure messages with workflow and run URL", () => {
  const payload = buildPayload({
    kind: "failure",
    repoLabel: "services",
    repository: "trycourier/services",
    workflowName: "Create Release PR",
    runUrl: "https://github.com/trycourier/services/actions/runs/1",
  });

  assert.match(payload.text, /release workflow failed/);
  assert.match(JSON.stringify(payload), /Create Release PR/);
  assert.match(JSON.stringify(payload), /actions\/runs\/1/);
});
