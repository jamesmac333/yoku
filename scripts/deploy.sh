#!/usr/bin/env bash
# Build and deploy the Yoku API to Cloud Run (Sydney). Run in Cloud Shell from the repo folder:
#   bash scripts/deploy.sh YOUR_GOOGLE_CLIENT_ID
set -euo pipefail

CLIENT_ID="${1:-${GOOGLE_CLIENT_ID:-}}"
if [[ -z "${CLIENT_ID}" ]]; then
  echo "Usage: bash scripts/deploy.sh YOUR_GOOGLE_CLIENT_ID"
  exit 1
fi

PROJECT_ID="$(gcloud config get-value project)"
echo "==> Building and deploying to ${PROJECT_ID} (takes 3–5 minutes)"
gcloud builds submit --config cloudbuild.yaml --substitutions="_GOOGLE_CLIENT_ID=${CLIENT_ID}"

URL="$(gcloud run services describe yoku-api --region=australia-southeast1 --format='value(status.url)')"
echo
echo "Checking ${URL}/api/health"
curl -fsS "${URL}/api/health" && echo
echo
echo "API address: ${URL}"
echo "Send this address to Claude so it can point the Vercel site at it."
