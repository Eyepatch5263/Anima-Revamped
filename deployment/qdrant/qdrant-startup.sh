#!/bin/bash

set -Eeuo pipefail

: "${S3_BUCKET:?Missing S3_BUCKET}"
: "${S3_KEY:?Missing S3_KEY}"
: "${COLLECTION_NAME:?Missing COLLECTION_NAME}"
: "${AWS_DEFAULT_REGION:=ap-south-1}"

SNAPSHOT_DIR=/qdrant/snapshots
SNAPSHOT_FILE="${SNAPSHOT_DIR}/anime.snapshot"
QDRANT_URL=http://127.0.0.1:6333

mkdir -p "$SNAPSHOT_DIR"

echo "Downloading snapshot from S3..."
aws s3 cp \
  "s3://${S3_BUCKET}/${S3_KEY}" \
  "$SNAPSHOT_FILE" \
  --region "$AWS_DEFAULT_REGION"

test -s "$SNAPSHOT_FILE" || {
  echo "Snapshot is missing or empty"
  exit 1
}

cd /qdrant

echo "Starting Qdrant with its original entrypoint..."
./entrypoint.sh &
QDRANT_PID=$!

cleanup() {
  kill -TERM "$QDRANT_PID" 2>/dev/null || true
  wait "$QDRANT_PID" 2>/dev/null || true
}
trap cleanup EXIT TERM INT

echo "Waiting for Qdrant..."
ready=0

for i in $(seq 1 120); do
  kill -0 "$QDRANT_PID" 2>/dev/null || {
    echo "Qdrant exited unexpectedly"
    exit 1
  }

  if curl -fsS "$QDRANT_URL/readyz" >/dev/null 2>&1; then
    ready=1
    break
  fi

  sleep 2
done

if [ "$ready" -ne 1 ]; then
  echo "Qdrant readiness timeout"
  exit 1
fi

echo "Requesting collection snapshot recovery..."
curl --fail-with-body -sS \
  -X PUT \
  "$QDRANT_URL/collections/${COLLECTION_NAME}/snapshots/recover" \
  -H "Content-Type: application/json" \
  -d "{\"location\":\"file://${SNAPSHOT_FILE}\"}"

echo
echo "Recovery request submitted."
echo "Collection: ${COLLECTION_NAME}"
echo "Check collection status before routing traffic."

wait "$QDRANT_PID"
