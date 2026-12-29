# shared-actions

Shared GitHub Actions for Spacelift. This repository provides reusable composite actions that can be consumed across repositories.

## Usage

Reference actions from your workflows:

```yaml
- uses: spacelift-io/shared-actions/actions/<action-name>@main
```

## Available Actions

| Action | Description |
|--------|-------------|
| [notify-workflow-failure](actions/notify-workflow-failure) | Sends Slack notifications when a workflow fails, tracking the first failure and commit authors |
| [publish-helm-charts](actions/publish-helm-charts) | Publishes packaged Helm charts to a static Helm repository in an S3-compatible bucket |
| [purge-cloudflare-cache](actions/purge-cloudflare-cache) | Purges the Cloudflare edge cache for one or more URL prefixes in a single zone |
| [refresh-workerpool-asg](actions/refresh-workerpool-asg) | Starts an EC2 Auto Scaling Group instance refresh and waits for it to complete |
| [setup-go](actions/setup-go) | Sets up Go with controlled caching and optional private Go module download |
| [upload-artifacts-parallel](actions/upload-artifacts-parallel) | Uploads each subdirectory of a path as a separate artifact in parallel |

## Adding a New Action

1. Create a new directory under `actions/` using kebab-case naming
2. Add an `action.yml` defining a composite action
3. Add a `README.md` documenting usage, inputs, and behavior
