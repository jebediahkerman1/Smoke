# SMOKE AI — on-demand backend setup

This adds the first backend layer for SMOKE AI. The website remains on GitHub Pages; Google Cloud Run runs the API only while requests are being handled and can scale to zero when idle.

## What this first backend does

- Provides a health endpoint.
- Requires a valid Supabase Auth access token for personal brain data.
- Reads and saves one private JSON brain record per signed-in Supabase user.
- Uses the visitor's own JWT for database requests, so Supabase Row Level Security remains in force.
- Does not contain an external AI API or a finished neural network yet. The model engine and the website sign-in/chat integration are the next development stage.

## 1. Prepare Supabase storage

Open the Supabase SQL Editor for the project already configured in `supabase-config.js` and run the new section titled **SMOKE AI private personal brains** from `supabase-setup.sql`.

Enable Supabase Authentication providers in the Supabase dashboard. The current SMOKE demo sign-in button is not a real account system; the API deliberately refuses requests without a valid Supabase access token.

## 2. Create a Google Cloud project

1. Open https://console.cloud.google.com/
2. Create or select a project and attach a billing account. Cloud Run may have a free usage allowance, but Google requires billing to be enabled for deployment and usage beyond free allowances can cost money.
3. Enable the Cloud Run, Cloud Build, and Artifact Registry APIs.
4. Install the Google Cloud CLI and run `gcloud auth login`, then `gcloud config set project YOUR_PROJECT_ID`.

## 3. Deploy from this repository

From the repository root, run:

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
  --set-env-vars "SUPABASE_URL=https://YOUR_PROJECT.supabase.co,ALLOWED_ORIGIN=https://jebediahkerman1.github.io"
```

Then set the public Supabase publishable/anon key as a Cloud Run environment variable (not a service-role key):

```bash
gcloud run services update smoke-ai-api \
  --region europe-west1 \
  --update-env-vars "SUPABASE_ANON_KEY=YOUR_SUPABASE_PUBLISHABLE_OR_ANON_KEY"
```

Cloud Run's URL is shown after deployment. Check it by opening `https://YOUR_CLOUD_RUN_URL/health`. The expected response reports `status: online` and `engine: not_connected_yet`.

## 4. Important

- Keep `--min 0` so idle instances can scale down. The first request after idle may take longer while a new instance starts.
- Do not add a Supabase service-role key to GitHub Pages or commit it to this repository.
- The current frontend has no real sign-in flow, so the private brain endpoints are not usable from the page until Supabase Auth is wired into SMOKE.
- This is a deployment-ready storage/API foundation, not a deployed service. A Google Cloud project and account authorization are required to create the live Cloud Run service.
