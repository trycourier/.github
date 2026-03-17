"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const {
  isIgnoredEmail,
  resolveAuthors,
  uniquePreserve,
} = require("../scripts/release/common");

test("uniquePreserve keeps insertion order while deduplicating", () => {
  assert.deepEqual(uniquePreserve(["a", "b", "a", "c", "b"]), ["a", "b", "c"]);
});

test("isIgnoredEmail filters bot and noreply emails", () => {
  assert.equal(isIgnoredEmail("action@github.com"), true);
  assert.equal(
    isIgnoredEmail("41898282+github-actions[bot]@users.noreply.github.com"),
    true,
  );
  assert.equal(isIgnoredEmail("gabriel@courier.com"), false);
});

test("resolveAuthors deduplicates aliases to a single reviewer", () => {
  const result = resolveAuthors({
    emails: [
      "gabriel@courier.com",
      "gabriel.lima@courier.com",
      "samuel.rosignoli@gmail.com",
      "unknown@example.com",
    ],
    authorMap: {
      "gabriel@courier.com": {
        github: "Gabrielgvl",
        slack: "U08FY9J46SE",
        name: "Gabriel Lima",
      },
      "gabriel.lima@courier.com": {
        github: "Gabrielgvl",
        slack: "U08FY9J46SE",
        name: "Gabriel Lima",
      },
      "samuel.rosignoli@gmail.com": {
        github: "SamRosignoli",
        slack: "U08RXL4EFSP",
        name: "Sam Rosignoli",
      },
    },
  });

  assert.deepEqual(result.reviewers, ["Gabrielgvl", "SamRosignoli"]);
  assert.equal(result.slackAudience, "<@U08FY9J46SE> <@U08RXL4EFSP>");
  assert.deepEqual(result.unmappedEmails, ["unknown@example.com"]);
});
