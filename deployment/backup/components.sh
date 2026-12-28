#!/usr/bin/env bash
# Backup component list, sourced by `deployment/toolkit backup` (as root on the VPS, as a normal
# user for `backup check` and `backup drill` on a GitHub runner).
#
# Each component is one object: produce_<name with _> writes the plaintext to stdout and exits
# non-zero on any failure; the toolkit compresses, encrypts and uploads it. Nothing runs at source
# time. https://github.com/H7KZ/Toolkit/tree/main/docs/backups.md
# shellcheck disable=SC2034 # arrays are read by the toolkit

declare -gA BACKUP_EXT BACKUP_PAUSE BACKUP_MIN_BYTES BACKUP_DRILL

# Capture order: databases first, files last.
BACKUP_COMPONENTS=(cms-postgres cms-uploads)

# CMS content. Custom-format dump, so the drill and a restore use pg_restore.
# The tables without any content come out near 94 kB, the site's content far above: an emptied or
# freshly created database fails the run instead of becoming the newest backup.
BACKUP_EXT["cms-postgres"]=pgdump
BACKUP_MIN_BYTES["cms-postgres"]=150000
BACKUP_DRILL["cms-postgres"]="postgres deployment/production/docker-compose.production.yml"

# CMS media (/media/<file> on the site). Files are write-once, so nothing is paused.
# The floor applies to the compressed, encrypted object: an empty tar comes out near 300 bytes, a
# real media set far above, so an emptied volume fails the run.
BACKUP_EXT["cms-uploads"]=tar
BACKUP_MIN_BYTES["cms-uploads"]=1024
BACKUP_DRILL["cms-uploads"]="archive"

# Exactly one running container for a Compose project/service, found by label (names are not fixed).
_container() {
  local ids
  ids="$(docker ps --filter "label=com.docker.compose.project=$1" --filter "label=com.docker.compose.service=$2" --format '{{.ID}}')"
  [[ -n "$ids" && "$ids" != *$'
'* ]] || {
    echo "expected exactly one running container for $1/$2" >&2
    return 1
  }
  printf '%s
' "$ids"
}

# Credentials stay inside the container environment.
produce_cms_postgres() {
  local id
  id="$(_container portfolio postgres)" || return 1
  docker exec "$id" sh -ceu 'exec pg_dump -Fc --compress=0 --no-owner --no-privileges -U "$POSTGRES_USER" -d "$POSTGRES_DB"'
}

# Reads the volume, not the CMS container: a CMS that is down must not stop the backup every deploy
# starts with. The Postgres image is on the host already and has tar.
produce_cms_uploads() {
  local id image
  docker volume inspect portfolio-uploads-volume >/dev/null || return 1
  id="$(docker ps -aq --filter label=com.docker.compose.project=portfolio --filter label=com.docker.compose.service=postgres | head -n 1)" || return 1
  image="$(docker inspect -f '{{.Image}}' "$id")" || return 1
  docker run --rm --pull never --network none --read-only --log-driver none \
    -v portfolio-uploads-volume:/data/media:ro --entrypoint tar "$image" -C /data/media -cf - .
}

# Extra drill checks: the restored database holds the application's own bookkeeping table.
# Called with the throwaway container; the restore database is named `restored`.
_drill_has_table() {
  local found
  found="$(docker exec "$1" psql -U postgres -d restored -XAtc "SELECT to_regclass('public.$2') IS NOT NULL")" || return 1
  [[ "$found" == t ]] || {
    echo "restored database has no table $2" >&2
    return 1
  }
}

drill_check_cms_postgres() { _drill_has_table "$1" payload_migrations; }
