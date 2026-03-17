"use strict";

const https = require("node:https");
const { URL } = require("node:url");
const { parseFlags } = require("./common");

function field(title, value) {
  return {
    type: "mrkdwn",
    text: `*${title}*\n${value || "-"}`,
  };
}

function buildPayload({
  kind,
  repoLabel,
  repository,
  triggerLabel,
  version,
  commitCount,
  prStatus,
  prUrl,
  workflowName,
  runUrl,
  audience,
  pendingReviewers,
}) {
  if (kind === "start") {
    return {
      text: `:rocket: \`${repoLabel}\` release process started`,
      blocks: [
        {
          type: "section",
          text: {
            type: "mrkdwn",
            text: `:rocket: \`${repoLabel}\` release process started`,
          },
        },
        {
          type: "section",
          fields: [
            field("Repository", repository),
            field("Trigger", triggerLabel),
            field("Version", `v${version}`),
            field("Changes", `${commitCount} commits`),
          ],
        },
      ],
    };
  }

  if (kind === "success") {
    const reviewersText =
      audience || pendingReviewers || "No mapped authors found";
    return {
      text: `\`${repoLabel}\` release PR is ready for review ${reviewersText}`.trim(),
      blocks: [
        {
          type: "section",
          text: {
            type: "mrkdwn",
            text: `\`${repoLabel}\` release PR is ready for review ${reviewersText}`.trim(),
          },
        },
        {
          type: "section",
          fields: [
            field("Repository", repository),
            field("Version", `v${version}`),
            field("PR Status", prStatus),
            field("Changes", `${commitCount} commits`),
            field("Required Approvers", reviewersText),
            field("Pull Request", prUrl),
          ],
        },
      ],
    };
  }

  if (kind === "failure") {
    return {
      text: `:x: \`${repoLabel}\` release workflow failed`,
      blocks: [
        {
          type: "section",
          text: {
            type: "mrkdwn",
            text: `:x: \`${repoLabel}\` release workflow failed`,
          },
        },
        {
          type: "section",
          fields: [
            field("Repository", repository),
            field("Workflow", workflowName),
            field("Run", runUrl),
          ],
        },
      ],
    };
  }

  return {
    text: `:information_source: \`${repoLabel}\` scheduled release check found no new changes`,
    blocks: [
      {
        type: "section",
        text: {
          type: "mrkdwn",
          text: `:information_source: \`${repoLabel}\` scheduled release check found no new changes`,
        },
      },
      {
        type: "section",
        fields: [
          field("Repository", repository),
          field("Status", "No commits ahead of main"),
        ],
      },
    ],
  };
}

function sendPayload(webhookUrl, payload) {
  return new Promise((resolve, reject) => {
    const body = JSON.stringify(payload);
    const url = new URL(webhookUrl);
    const request = https.request(
      {
        method: "POST",
        hostname: url.hostname,
        port: url.port || 443,
        path: `${url.pathname}${url.search}`,
        headers: {
          "Content-Type": "application/json",
          "Content-Length": Buffer.byteLength(body),
        },
      },
      (response) => {
        const chunks = [];
        response.on("data", (chunk) => chunks.push(chunk));
        response.on("end", () => {
          const responseBody = Buffer.concat(chunks).toString("utf8");
          if (
            response.statusCode &&
            response.statusCode >= 200 &&
            response.statusCode < 300
          ) {
            resolve(responseBody);
            return;
          }

          reject(
            new Error(
              `Slack webhook returned ${response.statusCode || "unknown"}: ${responseBody}`,
            ),
          );
        });
      },
    );

    request.on("error", reject);
    request.write(body);
    request.end();
  });
}

async function main() {
  const flags = parseFlags(process.argv);
  const webhookUrl = flags.webhook_url || process.env.SLACK_WEBHOOK_URL;

  if (!webhookUrl) {
    console.error("Expected --webhook-url or SLACK_WEBHOOK_URL");
    process.exit(1);
  }

  const payload = buildPayload({
    kind: flags.kind || "success",
    repoLabel: flags.repo_label || flags.repository || "release",
    repository: flags.repository || "unknown",
    triggerLabel: flags.trigger_label || "workflow_dispatch",
    version: flags.version || "0.0.0",
    commitCount: flags.commit_count || "0",
    prStatus: flags.pr_status || "Updated Existing PR",
    prUrl: flags.pr_url || "-",
    workflowName: flags.workflow_name || "Create Release PR",
    runUrl: flags.run_url || "-",
    audience: flags.audience || "",
    pendingReviewers: flags.pending_reviewers || "",
  });

  await sendPayload(webhookUrl, payload);
  console.log(JSON.stringify(payload, null, 2));
}

if (require.main === module) {
  main().catch((error) => {
    console.error(error.message);
    process.exit(1);
  });
}

module.exports = {
  buildPayload,
  sendPayload,
};
