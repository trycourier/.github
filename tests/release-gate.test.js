"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const {
  evaluateApprovals,
  selectLatestRelevantReviews,
} = require("../scripts/release/validate-approvals");

test("selectLatestRelevantReviews keeps the latest meaningful review per reviewer", () => {
  const reviews = [
    {
      author: { login: "Gabrielgvl" },
      state: "APPROVED",
      submittedAt: "2026-03-17T18:00:00Z",
      commit: { oid: "old-head" },
    },
    {
      author: { login: "Gabrielgvl" },
      state: "CHANGES_REQUESTED",
      submittedAt: "2026-03-17T19:00:00Z",
      commit: { oid: "new-head" },
    },
    {
      author: { login: "xehl" },
      state: "COMMENTED",
      submittedAt: "2026-03-17T19:00:00Z",
      commit: { oid: "new-head" },
    },
  ];

  const latest = selectLatestRelevantReviews(reviews);
  assert.equal(latest.get("Gabrielgvl").state, "CHANGES_REQUESTED");
  assert.equal(latest.has("xehl"), false);
});

test("evaluateApprovals rejects outdated approvals and missing reviewers", () => {
  const result = evaluateApprovals({
    mappedAuthors: [{ github: "Gabrielgvl" }, { github: "xehl" }],
    headSha: "current-head",
    reviews: [
      {
        author: { login: "Gabrielgvl" },
        state: "APPROVED",
        submittedAt: "2026-03-17T18:00:00Z",
        commit: { oid: "old-head" },
      },
    ],
  });

  assert.deepEqual(result.approved, []);
  assert.deepEqual(result.pending, [
    { login: "Gabrielgvl", reason: "approval is for an outdated PR head" },
    { login: "xehl", reason: "no review submitted" },
  ]);
});

test("evaluateApprovals passes when all required reviewers approved the current head", () => {
  const result = evaluateApprovals({
    mappedAuthors: [{ github: "Gabrielgvl" }, { github: "SamRosignoli" }],
    headSha: "current-head",
    reviews: [
      {
        author: { login: "Gabrielgvl" },
        state: "APPROVED",
        submittedAt: "2026-03-17T18:00:00Z",
        commit: { oid: "current-head" },
      },
      {
        author: { login: "SamRosignoli" },
        state: "APPROVED",
        submittedAt: "2026-03-17T18:05:00Z",
        commit: { oid: "current-head" },
      },
    ],
  });

  assert.deepEqual(result.pending, []);
  assert.deepEqual(result.approved, ["Gabrielgvl", "SamRosignoli"]);
});
