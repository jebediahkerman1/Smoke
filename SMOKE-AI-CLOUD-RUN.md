# SMOKE AI — Google Cloud deployment

SMOKE AI uses Google Cloud services only for its backend and personal-brain storage. It does not use Supabase.

## Architecture

- GitHub Pages hosts the SMOKE website.
- Cloud Run runs the custom Python API on demand and scales to zero when idle.
- Google Cloud Storage permanently stores each user's brain at `brains/{Firebase-UID}/brain.json`.
- Firebase Authentication (Google sign-in) supplies identity tokens. The API verifies each token before accessing that user's object.
- The AI engine is still a separate development step. This service currently provides health checks and private brain save/load; it does not yet generate answers or train a neural network.

## 1. Create/select a Google Cloud project

Open https://console.cloud.google.com/ and create or select a project. Attach a billing account. Cloud Run can scale to zero, but Google Cloud requires billing setup and usage may incur charges.

Enable these APIs:

```bash
gcloud services enable run.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com storage.googleapis.com
```

## 2. Create the storage bucket

Choose a globally unique bucket name and a location close to your users:

```bash
gcloud storage buckets create gs://YOUR_UNIQUE_BUCKET_NAME --location=europe-west1 --uniform-bucket-level-access
```

Keep the bucket private. Do not grant public access.

## 3. Set up Google sign-in

In the Firebase console for the same Google Cloud project, enable Authentication and the Google sign-in provider. Add the SMOKE GitHub Pages origin to the authorized domains. The frontend must use the Firebase web SDK to sign in and obtain an ID token; send it to this API as `Authorization: Bearer ID_TOKEN`.

The API verifies the ID token with the Firebase Admin SDK. It never trusts a user ID supplied by the browser.

## 4. Give Cloud Run access to the bucket

Use a dedicated runtime service account:

```bash
gcloud iam service-accounts create smoke-ai-runtime
gcloud storage buckets add-iam-policy-binding gs://YOUR_UNIQUE_BUCKET_NAME \
  --member="serviceAccount:smoke-ai-runtime@YOUR_PROJECT_ID.iam.gserviceaccount.com" \
  --role="roles/storage.objectUser"
```

## 5. Deploy the API

Run from the repository root:

```bash
gcloud run deploy smoke-ai-api \
  --source ./smoke-ai-service \
  --region europe-west1 \
  --allow-unauthenticated \
  --min 0 \
  --max 3 \
  --cpu 1 \
  --memory 512Mi \
  --concurrency 10 \
  --timeout 60 \
  --service-account smoke-ai-runtime@YOUR_PROJECT_ID.iam.gserviceaccount.com \
  --set-env-vars "GOOGLE_CLOUD_PROJECT=YOUR_PROJECT_ID,GCS_BUCKET=YOUR_UNIQUE_BUCKET_NAME,ALLOWED_ORIGIN=https://jebediahkerman1.github.io"
```

The API is publicly reachable so the browser can call it, but personal brain routes require a valid Google/Firebase ID token. The Cloud Run service account accesses the private bucket. Do not make the bucket public and do not put service-account keys in the website or repository.

## 6. Check it

Open the Cloud Run URL followed by `/health`. It should report the service online, Google authentication, Google Cloud Storage configured, and `engine: not_connected_yet`.

## Current status and next work

This is a Google Cloud storage/authentication foundation, not a deployed service or finished AI. Deployment requires access to your Google Cloud project. Next, connect Firebase Google sign-in to `smoke-ai.html`, point the page at the deployed API, then implement and test the from-scratch CPU model and its training loop.

Existing non-AI SMOKE features may still have their own integrations; this document describes the SMOKE AI backend only.
