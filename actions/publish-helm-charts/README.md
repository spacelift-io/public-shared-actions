# Publish Helm Charts

Publish packaged Helm charts to a static Helm repository hosted in an S3-compatible bucket, such as AWS S3 or Cloudflare R2.

It does what `helm s3 push --force --relative` from the [helm-s3](https://github.com/hypnoglow/helm-s3) plugin did, without the plugin, so it works with Helm 4. It downloads the existing `index.yaml`, merges the new charts into it with `helm repo index --merge`, uploads the charts, then uploads the index.

## Usage

AWS S3, with credentials from `aws-actions/configure-aws-credentials`:

```yaml
- uses: azure/setup-helm@v5

- uses: aws-actions/configure-aws-credentials@v6
  with:
    aws-region: ${{ secrets.AWS_REGION }}
    role-to-assume: ${{ secrets.AWS_ROLE_TO_ASSUME }}

- run: helm package --destination build/chart my-chart/

- uses: spacelift-io/public-shared-actions/actions/publish-helm-charts@main
  with:
    charts_dir: build/chart
    bucket: ${{ secrets.AWS_S3_BUCKET }}
```

Cloudflare R2, with credentials passed as environment variables:

```yaml
- uses: spacelift-io/public-shared-actions/actions/publish-helm-charts@main
  env:
    AWS_ACCESS_KEY_ID: ${{ secrets.R2_ACCESS_KEY_ID }}
    AWS_SECRET_ACCESS_KEY: ${{ secrets.R2_SECRET_ACCESS_KEY }}
    AWS_SESSION_TOKEN: ""
    AWS_REGION: auto
    AWS_EC2_METADATA_DISABLED: "true"
  with:
    charts_dir: build/chart
    bucket: ${{ vars.R2_BUCKET }}
    endpoint_url: ${{ vars.R2_ENDPOINT_URL }}
```

## Inputs

| Input | Required | Default | Description |
|---|---|---|---|
| `charts_dir` | Yes | | Directory to search, recursively, for packaged charts (`*.tgz`). |
| `bucket` | Yes | | Bucket that hosts the Helm repository. |
| `prefix` | No | `helm` | Key prefix of the repository inside the bucket, without slashes. |
| `endpoint_url` | No | | S3 endpoint URL for non-AWS storage such as Cloudflare R2. Leave empty for AWS S3. |

## Behavior

- Chart URLs in the index are relative, so the repository works behind any domain or CDN.
- Publishing a chart version that already exists replaces it, like `--force`.
- The index must already exist. The action fails instead of creating a fresh one, because a fresh index would drop charts that other repositories published to the same bucket. To start a new repository, upload an empty index first, for example the output of `helm repo index` on an empty directory.
- Charts are uploaded with `Content-Type: application/gzip`, and the index is uploaded last.
- No locking: two workflows publishing to the same index at the same time can lose one update. A `concurrency` group only helps within one repository. It can't stop two repositories that share an index from racing, so if that's a real risk, publish from one repository or add your own lock.

## Requirements

`helm` and the AWS CLI on the runner. GitHub-hosted Ubuntu runners include the AWS CLI. Install Helm with `azure/setup-helm`.
