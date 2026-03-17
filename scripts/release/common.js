"use strict";

const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { execFileSync } = require("node:child_process");

const IGNORED_EMAIL_FRAGMENTS = ["[bot]", "noreply.github.com"];
const IGNORED_EMAILS = new Set(["action@github.com"]);

function uniquePreserve(values) {
  const seen = new Set();
  return values.filter((value) => {
    if (seen.has(value)) {
      return false;
    }
    seen.add(value);
    return true;
  });
}

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

function loadAuthorMap(mappingPath) {
  const absolutePath = path.resolve(mappingPath);
  const payload = readJson(absolutePath);
  const emailMap = {};

  for (const person of payload.people || []) {
    for (const email of person.emails || []) {
      emailMap[email.trim().toLowerCase()] = {
        name: person.name || person.github,
        github: person.github,
        slack: person.slack || "",
      };
    }
  }

  return emailMap;
}

function isIgnoredEmail(email) {
  const normalized = email.trim().toLowerCase();
  if (!normalized) {
    return true;
  }

  if (IGNORED_EMAILS.has(normalized)) {
    return true;
  }

  return IGNORED_EMAIL_FRAGMENTS.some((fragment) =>
    normalized.includes(fragment),
  );
}

function execGit(args, options = {}) {
  return execFileSync("git", args, {
    encoding: "utf8",
    ...options,
  }).trim();
}

function collectHumanAuthorEmails({
  baseRef,
  headRef = "HEAD",
  cwd = process.cwd(),
}) {
  const range = `${baseRef}..${headRef}`;
  const output = execGit(["log", "--no-merges", "--format=%ae", range], {
    cwd,
  });

  if (!output) {
    return [];
  }

  const emails = output
    .split(/\r?\n/)
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean)
    .filter((email) => !isIgnoredEmail(email));

  return uniquePreserve(emails);
}

function resolveAuthors({ emails, authorMap }) {
  const mappedAuthors = [];
  const reviewers = [];
  const slackMentions = [];
  const slackAudienceTokens = [];
  const unmappedEmails = [];
  const seenGithub = new Set();
  const seenSlack = new Set();

  for (const email of emails) {
    const entry = authorMap[email.toLowerCase()];
    if (!entry) {
      unmappedEmails.push(email);
      continue;
    }

    if (seenGithub.has(entry.github)) {
      continue;
    }

    seenGithub.add(entry.github);
    mappedAuthors.push({ email, ...entry });
    reviewers.push(entry.github);

    if (entry.slack) {
      const mention = `<@${entry.slack}>`;
      if (!seenSlack.has(mention)) {
        seenSlack.add(mention);
        slackMentions.push(mention);
      }
      slackAudienceTokens.push(mention);
    } else {
      slackAudienceTokens.push(`\`${entry.github}\``);
    }
  }

  return {
    emails,
    mappedAuthors,
    reviewers,
    slackMentions,
    slackAudience: slackAudienceTokens.join(" "),
    unmappedEmails: uniquePreserve(unmappedEmails),
  };
}

function parseFlags(argv) {
  const flags = {};

  for (let index = 2; index < argv.length; index += 1) {
    const current = argv[index];
    if (!current.startsWith("--")) {
      continue;
    }

    const key = current.slice(2).replace(/-/g, "_");
    const next = argv[index + 1];
    if (!next || next.startsWith("--")) {
      flags[key] = true;
      continue;
    }

    flags[key] = next;
    index += 1;
  }

  return flags;
}

function toBoolean(value) {
  if (typeof value === "boolean") {
    return value;
  }

  return String(value).trim().toLowerCase() === "true";
}

function writeGithubOutputs(outputs) {
  const outputPath = process.env.GITHUB_OUTPUT;
  if (!outputPath) {
    return;
  }

  const chunks = [];
  for (const [key, value] of Object.entries(outputs)) {
    const normalized = value == null ? "" : String(value);
    const delimiter = `EOF_${key}_${Math.random().toString(36).slice(2)}`;
    chunks.push(`${key}<<${delimiter}`, normalized, delimiter);
  }

  fs.appendFileSync(outputPath, `${chunks.join(os.EOL)}${os.EOL}`);
}

module.exports = {
  collectHumanAuthorEmails,
  isIgnoredEmail,
  loadAuthorMap,
  parseFlags,
  readJson,
  resolveAuthors,
  toBoolean,
  uniquePreserve,
  writeGithubOutputs,
};
