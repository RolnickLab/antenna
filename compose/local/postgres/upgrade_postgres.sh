#!/usr/bin/env bash
# Moves the local Postgres database to the major version in compose/local/postgres/Dockerfile.
# Run it after pulling the new version. It dumps the database with the old version, replaces
# only the database volume, and restores the dump into the new version.
#
#   compose/local/postgres/upgrade_postgres.sh                            # normal stack
#   compose/local/postgres/upgrade_postgres.sh -f docker-compose.ci.yml   # CI stack
#
# Any arguments are passed to "docker compose". See docs/development.md, "Updating Postgres version".
set -euo pipefail
cd "$(dirname "$0")/../../.."
COMPOSE=(docker compose "$@")
# Quote each argument, so a printed command can be copied and run as it is.
quote() { printf '%q ' "$@"; }

# Read the data volume, user and database of the postgres service from the compose config.
read -r VOLUME DB_USER DB_NAME < <("${COMPOSE[@]}" config --format json | python3 -c '
import json, sys
config = json.load(sys.stdin)
postgres = config["services"]["postgres"]
for mount in postgres["volumes"]:
    if mount["target"] == "/var/lib/postgresql":
        volume = config["volumes"][mount["source"]]["name"]
env = postgres["environment"]
print(volume, env["POSTGRES_USER"], env["POSTGRES_DB"])')

if ! docker volume inspect "$VOLUME" > /dev/null 2>&1; then
    echo "Volume $VOLUME does not exist. Nothing to do."
    exit 0
fi

# Postgres 17 and older keep their data, with a PG_VERSION file, at the root of the volume.
# Postgres 18 keeps it in a subdirectory, so an upgraded volume has no such file.
OLD=$(docker run --rm -v "$VOLUME":/v alpine sh -c 'cat /v/PG_VERSION 2> /dev/null || true')
if [ -z "$OLD" ]; then
    echo "Volume $VOLUME has no data from an older Postgres version. Nothing to do."
    exit 0
fi
NEW=$(sed -n 's/^FROM postgres:\([0-9]*\).*/\1/p' compose/local/postgres/Dockerfile)

# Not in data/db/snapshots: the backup and restore commands expect gzipped SQL there.
mkdir -p data/db/upgrades
DUMP="data/db/upgrades/postgres-$OLD-to-$NEW-$(date +%Y%m%d-%H%M%S).dump"
echo "Upgrading volume $VOLUME from Postgres $OLD to $NEW."

"${COMPOSE[@]}" down

# The old server needs pgvector to dump the vector columns.
echo "Dumping $DB_NAME with Postgres $OLD to $DUMP ..."
docker build -q -t "ami-postgres-old:$OLD" - > /dev/null <<EOF
FROM postgres:$OLD
RUN apt-get update \
    && apt-get install -y --no-install-recommends postgresql-$OLD-pgvector \
    && rm -rf /var/lib/apt/lists/*
EOF
OLD_SERVER=$(docker run -d -v "$VOLUME":/var/lib/postgresql/data "ami-postgres-old:$OLD")
trap 'docker rm -f "$OLD_SERVER" > /dev/null' EXIT
until docker exec "$OLD_SERVER" pg_isready -q -U "$DB_USER"; do sleep 1; done
docker exec "$OLD_SERVER" pg_dump -U "$DB_USER" -d "$DB_NAME" -Fc > "$DUMP"
docker stop "$OLD_SERVER" > /dev/null

# Check that the dump is readable before removing the only other copy of the data.
docker run --rm -i "ami-postgres-old:$OLD" pg_restore --list < "$DUMP" > /dev/null

echo "Replacing volume $VOLUME and restoring into Postgres $NEW ..."
docker rm "$OLD_SERVER" > /dev/null
trap - EXIT
docker volume rm "$VOLUME"
trap 'echo "The upgrade did not finish. Your data is in $DUMP. To restore it, run:"
      echo "  $(quote "${COMPOSE[@]}" up -d --build postgres)"
      echo "  $(quote "${COMPOSE[@]}" exec -T postgres pg_restore -U "$DB_USER" -d "$DB_NAME" --clean --if-exists)< $(quote "$DUMP")"' EXIT
"${COMPOSE[@]}" up -d --build postgres
# Wait on TCP: the server that runs during first-time setup listens on the socket only.
until "${COMPOSE[@]}" exec -T postgres pg_isready -q -h 127.0.0.1 -U "$DB_USER"; do sleep 1; done
"${COMPOSE[@]}" exec -T postgres pg_restore -U "$DB_USER" -d "$DB_NAME" --exit-on-error < "$DUMP"
trap - EXIT

echo "Done. Start the stack with: $(quote "${COMPOSE[@]}" up -d)"
echo "Delete $DUMP when you no longer need it."
