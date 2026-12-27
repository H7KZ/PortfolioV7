#!/usr/bin/env bash
# The committed migrations and generated types match the CMS config.
# Needs DATABASE_URI pointing at an empty Postgres, and a checkout without changes to either.
set -euo pipefail
cd "$(dirname "$0")/../.."
: "${DATABASE_URI:?set DATABASE_URI to an empty Postgres}"

migrations=apps/cms/src/migrations
types=packages/content/src/payload-types.ts
# The cleanup below removes whatever this script created, so it must not start on top of local work.
[[ -z "$(git status --porcelain -- "$migrations" "$types")" ]] || { echo "::error::commit $migrations and $types first"; exit 1; }
log="$(mktemp)"
trap 'rm -f -- "$log"; git checkout -q -- "$migrations" "$types"; git clean -qf -- "$migrations"' EXIT

echo 'Migrations on an empty database'
pnpm --filter @portfolio/cms run migrate </dev/null

echo 'Generated types'
pnpm --filter @portfolio/cms run generate:types </dev/null
git diff --exit-code -- "$types" || { echo "::error::$types is stale: run generate:types and commit it"; exit 1; }

echo 'Schema changes without a migration'
# Nobody answers a question from the generator (a possible rename) here: that must fail, so the run has to
# end well and reach its last step. Either failure leads to the message.
# shellcheck disable=SC2015
pnpm --filter @portfolio/cms run migrate:create ci_drift --skip-empty </dev/null 2>&1 | tee "$log" &&
	grep -q 'Migration DOWN statements generation complete' "$log" ||
	{ echo '::error::migrate:create did not finish: run it locally and commit the migration'; exit 1; }
[[ -z "$(git status --porcelain -- "$migrations")" ]] || { echo '::error::the schema changed without a migration: run migrate:create and commit it'; exit 1; }
echo 'Migrations and types match the config'
