#!/usr/bin/env bash
# One-time Google Cloud setup for Yoku. Run in Cloud Shell from the repo folder:
#   bash scripts/setup-gcp.sh
# Safe to run again: steps that are already done are skipped.
set -euo pipefail

REGION="australia-southeast1"
PROJECT_ID="${PROJECT_ID:-$(gcloud config get-value project 2>/dev/null || true)}"

if [[ -z "${PROJECT_ID}" || "${PROJECT_ID}" == "(unset)" || "${NEW_PROJECT:-}" == "1" ]]; then
  PROJECT_ID="yoku-app-$(date +%s | tail -c 5)"
  echo "==> Creating project ${PROJECT_ID}"
  gcloud projects create "${PROJECT_ID}" --name="Yoku"
fi
gcloud config set project "${PROJECT_ID}" >/dev/null
echo "==> Using project ${PROJECT_ID}"

echo "==> Checking billing"
if [[ "$(gcloud billing projects describe "${PROJECT_ID}" --format='value(billingEnabled)')" != "True" ]]; then
  BILLING="$(gcloud billing accounts list --filter='open=true' --format='value(name)' | head -n1)"
  if [[ -z "${BILLING}" ]]; then
    echo "No billing account found. Add one at https://console.cloud.google.com/billing then run this script again."
    exit 1
  fi
  gcloud billing projects link "${PROJECT_ID}" --billing-account="${BILLING}"
fi

echo "==> Turning on the services Yoku uses"
gcloud services enable run.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com \
  secretmanager.googleapis.com firestore.googleapis.com iam.googleapis.com

echo "==> Firestore database in Sydney"
if ! gcloud firestore databases describe --database="(default)" >/dev/null 2>&1; then
  gcloud firestore databases create --location="${REGION}" --type=firestore-native
fi

echo "==> Image repository"
if ! gcloud artifacts repositories describe yoku --location="${REGION}" >/dev/null 2>&1; then
  gcloud artifacts repositories create yoku --repository-format=docker --location="${REGION}"
fi

SA="yoku-api@${PROJECT_ID}.iam.gserviceaccount.com"
echo "==> Service account for the API (Firestore access only)"
if ! gcloud iam service-accounts describe "${SA}" >/dev/null 2>&1; then
  gcloud iam service-accounts create yoku-api --display-name="Yoku API"
  sleep 10
fi
gcloud projects add-iam-policy-binding "${PROJECT_ID}" --member="serviceAccount:${SA}" --role="roles/datastore.user" --condition=None >/dev/null

echo "==> Session secret"
if ! gcloud secrets describe yoku-session-secret >/dev/null 2>&1; then
  openssl rand -hex 32 | tr -d '\n' | gcloud secrets create yoku-session-secret --data-file=- --replication-policy=automatic
fi
gcloud secrets add-iam-policy-binding yoku-session-secret --member="serviceAccount:${SA}" --role="roles/secretmanager.secretAccessor" >/dev/null

echo "==> Letting Cloud Build deploy to Cloud Run"
NUMBER="$(gcloud projects describe "${PROJECT_ID}" --format='value(projectNumber)')"
for BUILDER in "${NUMBER}-compute@developer.gserviceaccount.com" "${NUMBER}@cloudbuild.gserviceaccount.com"; do
  if gcloud iam service-accounts describe "${BUILDER}" >/dev/null 2>&1 || [[ "${BUILDER}" == *cloudbuild* ]]; then
    for ROLE in roles/run.admin roles/artifactregistry.writer roles/logging.logWriter roles/storage.admin; do
      gcloud projects add-iam-policy-binding "${PROJECT_ID}" --member="serviceAccount:${BUILDER}" --role="${ROLE}" --condition=None >/dev/null 2>&1 || true
    done
    gcloud iam service-accounts add-iam-policy-binding "${SA}" --member="serviceAccount:${BUILDER}" --role="roles/iam.serviceAccountUser" >/dev/null 2>&1 || true
  fi
done

cat <<EOF

Done. Project: ${PROJECT_ID}

Next, create the Google sign-in client (about 2 minutes):
  1. https://console.cloud.google.com/auth/overview?project=${PROJECT_ID}
     Get started: app name "Yoku", your email, Audience "External", your email again, agree, Create.
  2. Audience → Test users → add your Gmail (and friends' later).
  3. Clients → Create client → Web application, name "Yoku web".
     Authorised JavaScript origins: http://localhost:3000  (the Vercel address gets added later)
  4. Copy the Client ID, then run:
       bash scripts/deploy.sh YOUR_CLIENT_ID
EOF
