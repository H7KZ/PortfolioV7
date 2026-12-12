#!/usr/bin/env bash
# Puts the GitHub CLI on PATH for the rest of a job. The self-hosted runner has none and no sudo, so when gh is missing this
# downloads one pinned release, checks its SHA-256 and adds it through GITHUB_PATH. GitHub-hosted runners keep their own gh.
# Usage: bash deployment/scripts/ensure-gh.sh (inside a GitHub Actions job)
set -Eeuo pipefail

here="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd -P)"
# shellcheck source=../vendor/toolkit/log.sh
source "$here/../vendor/toolkit/log.sh"

VERSION=2.107.0
SHA256=3ff57ee1d323cf8ccb836f8fa4e59b9490aec0ebf596478e90f2ddd796bbb270

if command -v gh >/dev/null 2>&1; then
  log_info "using the runner's $(gh --version | head -1)"
  exit 0
fi
dir="${RUNNER_TEMP:?RUNNER_TEMP is required}/gh-$VERSION"
archive="$dir/gh.tar.gz"
mkdir -p "$dir"
curl -fsSL --retry 3 -o "$archive" "https://github.com/cli/cli/releases/download/v$VERSION/gh_${VERSION}_linux_amd64.tar.gz"
echo "$SHA256  $archive" | sha256sum -c --quiet -
tar -xzf "$archive" -C "$dir" --strip-components=2 "gh_${VERSION}_linux_amd64/bin/gh"
echo "$dir" >>"${GITHUB_PATH:?GITHUB_PATH is required}"
log_ok "installed $("$dir/gh" --version | head -1)"
