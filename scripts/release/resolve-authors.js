"use strict";

const path = require("node:path");
const {
  collectHumanAuthorEmails,
  loadAuthorMap,
  parseFlags,
  resolveAuthors,
  writeGithubOutputs,
} = require("./common");

function main() {
  const flags = parseFlags(process.argv);
  const mappingPath = flags.mapping || ".github/release/author-map.json";
  const cwd = flags.cwd ? path.resolve(flags.cwd) : process.cwd();
  const baseRef = flags.base_ref || "main";
  const headRef = flags.head_ref || "HEAD";

  const authorMap = loadAuthorMap(mappingPath);
  const emails = collectHumanAuthorEmails({ baseRef, headRef, cwd });
  const result = resolveAuthors({ emails, authorMap });

  if (flags.write_github_output) {
    writeGithubOutputs({
      required_reviewers: result.reviewers.join(","),
      required_reviewers_json: JSON.stringify(result.reviewers),
      slack_mentions: result.slackMentions.join(" "),
      slack_mentions_json: JSON.stringify(result.slackMentions),
      slack_audience: result.slackAudience,
      unmapped_authors: result.unmappedEmails.join(","),
      unmapped_authors_json: JSON.stringify(result.unmappedEmails),
      required_author_emails_json: JSON.stringify(result.emails),
      mapped_authors_json: JSON.stringify(result.mappedAuthors),
    });
  }

  console.log(JSON.stringify(result, null, 2));

  if (flags.require_complete_mapping && result.unmappedEmails.length > 0) {
    console.error(
      `Missing GitHub mappings for human commit authors: ${result.unmappedEmails.join(", ")}`,
    );
    process.exit(1);
  }
}

if (require.main === module) {
  main();
}
