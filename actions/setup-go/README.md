# Setup Go with Cache Control

A composite action that wraps `actions/setup-go` with fine-grained cache control.

## Why This Action Exists

The official `actions/setup-go` lacks sufficient control over caching behavior. Each of the following plays an important role:

1. Doesn't account for the presence of the `-race` flag (see explanation later)
2. The cache either matches or misses with no fallback lookup (e.g., a go.mod change results in a full cache miss)
3. Cannot use a cache without saving—if there's a cache miss, it always saves

## Go version

By default the action installs the latest patch release of the version in `go-version`. To use the version from `go.mod`
instead, set `go-version-file: go.mod`. `go-version` is then ignored.

The `go-version` output has the exact version that was installed, e.g., `1.27.5`. Use it in the keys of your own caches:

```yaml
- id: setup-go
  uses: spacelift-io/public-shared-actions/actions/setup-go@<sha>
  with:
    cache-prefix: build
    with-race: false
    go-version-file: go.mod

- uses: actions/cache@<sha>
  with:
    path: bin
    key: tools-go${{ steps.setup-go.outputs.go-version }}-${{ hashFiles('tools.mk') }}
```

## Private Go modules

`GITHUB_TOKEN` can only read the calling repo, so it can't download Go modules from other non-public repos.
With `private-modules-repos` set, the action creates a read-only token for the GitHub App given by
`private-modules-app-id` and `private-modules-app-key`, scoped to those repos, and runs `go mod download` with it.
The token goes to that one step only. Later steps read the modules from the module cache, so they never see the token.
The same list sets `GOPRIVATE`, so private module paths never reach the public proxy or checksum database.
With an empty `private-modules-repos` (the default) these steps are skipped.

```yaml
- uses: spacelift-io/public-shared-actions/actions/setup-go@<sha>
  with:
    cache-prefix: build
    with-race: false
    private-modules-repos: |
      my-private-repo
    private-modules-app-id: ${{ vars.APP_ID }}
    private-modules-app-key: ${{ secrets.APP_KEY }}
```

The GitHub App must be installed on every repo in the list, with read access to contents.

Don't use `cache-save: true` with private modules in a public repo: pull requests from forks can restore the cache and read the private code.

## Cache Key Structure

The cache key is automatically generated in this format allowing efficient prefix matches.
```
{prefix}-go-{version}-{OS}-{arch}-{race/without-race}-{go.sum hash}-{YYYY-MM-DD}
```

The hash comes before the date to prioritize dependency matching over recency.

A typo in `cache-prefix` silently causes cache misses. To catch it, list your prefixes in `valid-cache-prefixes`
(space-separated) and the action fails on any other value.

### Why the `-race` Flag Matters

The `-race` flag produces **completely different build artifacts** because:
- It instruments all memory accesses for race detection
- **Mixing race and non-race builds causes 100% cache misses**

### Prefix Matches

Having control over the prefix allows us to benefit from the cache even when there's no perfect match.
The restore process uses a hierarchical fallback strategy:

1. **Exact match**: `{prefix}-{go.sum hash}-{date}` - Perfect match for same dependencies and date
2. **Hash prefix match**: `{prefix}-{go.sum hash}-*` - Same dependencies, any date (benefits PRs with unchanged dependencies)
3. **Base prefix match**: `{prefix}-*` - Any dependencies, any date (partial cache is better than no cache)

This hierarchy ensures that:
- PRs with unchanged go.sum benefit from older caches with matching dependencies rather than newer caches with different dependencies
- If dependencies change, we still get partial cache hits from common packages
- Daily cache warmup keeps test caches current; the official `setup-go` would only generate a new cache when dependencies change

### One Cache per Commit

A cache can't be overwritten, so with a date in the key only the first merge of the day saves one (plus any that changes
`go.sum`). Later merges leave it outdated, and every branch that includes them has to run the affected tests again, even
if it didn't touch them.

With `cache-per-commit: true` the key ends with the commit instead:
```
{prefix}-go-{version}-{OS}-{arch}-{race/without-race}-{go.sum hash}-{commit SHA}
```

Every run on `main` then saves its own cache. The restore looks for, in this order:

1. The cache of the `main` commit the branch started from (the merge base).
2. The two prefix matches above, e.g., when that cache isn't saved yet, was evicted, or the branch changes `go.sum`.

Why not just the newest cache? Branches can be behind `main`. If yours started from merge B and `main` is now at D, the
newest cache has the results for D, so the tests affected by C and D run again. B's cache matches your code.

Each cache takes a few GB, and GitHub evicts the least recently used ones once the repository reaches its storage limit.
Use it where an outdated cache makes the job much slower.

### Controlling When a Cache Gets Saved

We split builds and tests, taking a lot of space and causing us to reach our quota. By having control,
we can have a cache warmup job where we save everything from `go test ./...` (i.e., all builds and tests).
This benefits all "split" test runs and build actions.

This way we can save the cache in a warmup job and not save it in regular test runs and builds—just benefit from it.
Also, we have the option to save caches only on the `main` branch, as other branches cannot share their caches.

## The Post-Hook Hack

### The Problem

We use `actions/cache/restore` and `actions/cache`, not `actions/cache/save`.
Composite actions **cannot define post-run hooks** (only JavaScript/Docker actions can).
This is a fundamental limitation:

- **JavaScript actions**: Can define `runs.post` to run after job completes
- **Docker actions**: Can define `runs.post-entrypoint` to run after job completes
- **Composite actions**: Can only define a sequence of `runs.steps` - no post-execution support

**Status**: [GitHub Issue #1478](https://github.com/actions/runner/issues/1478) requesting post-step support (349+ reactions, opened Nov 2021) remains open.

### The Solution

We exploit the fact that **JavaScript actions called FROM composite actions still execute their post hooks**.
The `actions/cache` action is a JavaScript action with a post action hook doing the saving.
This way, the cache is automatically saved after the job completes successfully, without requiring manual save steps in workflows.

The trim and size steps run in the post phase the same way, through the small JavaScript action in
[`post-action-hook/`](post-action-hook). `setup-go` references it as `$/actions/setup-go/post-action-hook`, which the
runner (v2.338.0+) resolves to the same repo at the same commit as `setup-go` itself.
