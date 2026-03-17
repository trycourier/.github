# Reusable Workflow Inventory

## Centralized now

- `automatic-release-pr.yml`
  - `backend`
  - `services`
  - `courier-push-provider`

- `release-author-approvals.yml`
  - new shared approval gate for release PRs to `main`

## Duplicated workflows to evaluate later

- `claude.yml`
  - duplicated in `backend` and `services`
  - candidate for centralization if the prompts and permissions stay aligned

- `auto-approve-docs.yml`
  - duplicated in `backend` and `services`
  - likely low-risk candidate for the next shared reusable workflow

- `deploy-staging.yml`
  - duplicated in `backend` and `services`
  - needs a deeper diff before centralizing because staging deploy steps usually drift fastest

- deploy and infra workflows
  - names overlap across repos, but the implementations diverge enough that they should be inventoried before centralizing
  - notable one-off files today include terraform, setup, and region-specific backend deploy workflows
