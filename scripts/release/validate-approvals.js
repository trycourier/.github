"use strict";

const path = require("node:path");
const { execFileSync } = require("node:child_process");
const {
  collectHumanAuthorEmails,
  loadAuthorMap,
  parseFlags,
  resolveAuthors,
  writeGithubOutputs,
} = require("./common");

const MEANINGFUL_STATES = new Set([
  "APPROVED",
  "CHANGES_REQUESTED",
  "DISMISSED",
]);

function fetchPullRequest(repo, prNumber) {
  const output = execFileSync(
    "gh",
    [
      "pr",
      "view",
      String(prNumber),
      "--repo",
      repo,
      "--json",
      "reviews,headRefOid,url",
    ],
    { encoding: "utf8" },
  );

  return JSON.parse(output);
}

function selectLatestRelevantReviews(reviews) {
  const latestByLogin = new Map();

  for (const review of reviews) {
    const state = String(review.state || "").toUpperCase();
    const login = review.author?.login || review.user?.login;
    if (!login || !MEANINGFUL_STATES.has(state)) {
      continue;
    }

    const submittedAt = review.submittedAt || review.submitted_at || "";
    const previous = latestByLogin.get(login);
    if (!previous || submittedAt >= previous.submittedAt) {
      latestByLogin.set(login, {
        login,
        state,
        submittedAt,
        commitOid: review.commit?.oid || review.commit_id || "",
      });
    }
  }

  return latestByLogin;
}

function evaluateApprovals({ mappedAuthors, reviews, headSha }) {
  const latestByLogin = selectLatestRelevantReviews(reviews);
  const approved = [];
  const pending = [];

  for (const author of mappedAuthors) {
    const review = latestByLogin.get(author.github);

    if (!review) {
      pending.push({ login: author.github, reason: "no review submitted" });
      continue;
    }

    if (review.state !== "APPROVED") {
      pending.push({
        login: author.github,
        reason: `latest review state is ${review.state}`,
      });
      continue;
    }

    if (review.commitOid && review.commitOid !== headSha) {
      pending.push({
        login: author.github,
        reason: "approval is for an outdated PR head",
      });
      continue;
    }

    approved.push(author.github);
  }

  return { approved, pending };
}

function main() {
  const flags = parseFlags(process.argv);
  const mappingPath = flags.mapping || ".github/release/author-map.json";
  const cwd = flags.cwd ? path.resolve(flags.cwd) : process.cwd();
  const baseRef = flags.base_ref || "origin/main";
  const headRef = flags.head_ref || "HEAD";
  const headSha = flags.head_sha;
  const prNumber = flags.pr_number;
  const repo = flags.repo || process.env.GITHUB_REPOSITORY;

  if (!headSha || !prNumber || !repo) {
    console.error("Expected --head-sha, --pr-number, and --repo");
    process.exit(1);
  }

  const authorMap = loadAuthorMap(mappingPath);
  const emails = collectHumanAuthorEmails({ baseRef, headRef, cwd });
  const resolved = resolveAuthors({ emails, authorMap });

  const outputs = {
    required_reviewers: resolved.reviewers.join(","),
    required_reviewers_json: JSON.stringify(resolved.reviewers),
    unmapped_authors: resolved.unmappedEmails.join(","),
    unmapped_authors_json: JSON.stringify(resolved.unmappedEmails),
  };

  if (resolved.unmappedEmails.length > 0) {
    if (flags.write_github_output) {
      outputs.pending_reviewers = resolved.unmappedEmails.join(",");
      outputs.pending_reviewers_json = JSON.stringify(resolved.unmappedEmails);
      writeGithubOutputs(outputs);
    }

    console.error(
      `Missing GitHub mappings for human commit authors: ${resolved.unmappedEmails.join(", ")}`,
    );
    process.exit(1);
  }

  const pullRequest = fetchPullRequest(repo, prNumber);
  const evaluation = evaluateApprovals({
    mappedAuthors: resolved.mappedAuthors,
    reviews: pullRequest.reviews || [],
    headSha,
  });

  if (flags.write_github_output) {
    writeGithubOutputs({
      ...outputs,
      pending_reviewers: evaluation.pending
        .map((entry) => entry.login)
        .join(","),
      pending_reviewers_json: JSON.stringify(evaluation.pending),
      approved_reviewers: evaluation.approved.join(","),
      approved_reviewers_json: JSON.stringify(evaluation.approved),
    });
  }

  console.log(
    JSON.stringify(
      {
        pullRequestUrl: pullRequest.url,
        headSha,
        requiredReviewers: resolved.reviewers,
        approvedReviewers: evaluation.approved,
        pendingReviewers: evaluation.pending,
      },
      null,
      2,
    ),
  );

  if (evaluation.pending.length > 0) {
    const details = evaluation.pending
      .map((entry) => `${entry.login}: ${entry.reason}`)
      .join("; ");
    console.error(`Missing required release approvals: ${details}`);
    process.exit(1);
  }
}

if (require.main === module) {
  main();
}

module.exports = {
  evaluateApprovals,
  selectLatestRelevantReviews,
};
