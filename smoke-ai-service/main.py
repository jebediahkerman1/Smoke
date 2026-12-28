import json
import os
from typing import Any

from fastapi import FastAPI, Header, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from google.auth.transport import requests as google_requests
from google.cloud import storage
from google.oauth2 import id_token
from pydantic import BaseModel, Field

PROJECT_ID = os.environ.get("GOOGLE_CLOUD_PROJECT", "")
BUCKET_NAME = os.environ.get("GCS_BUCKET", "")
GOOGLE_CLIENT_ID = os.environ.get("GOOGLE_CLIENT_ID", "")
ALLOWED_ORIGIN = os.environ.get(
    "ALLOWED_ORIGIN", "https://jebediahkerman1.github.io"
).rstrip("/")
MAX_BRAIN_BYTES = 5_000_000

app = FastAPI(title="SMOKE AI service", version="0.3.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=[ALLOWED_ORIGIN],
    allow_credentials=False,
    allow_methods=["GET", "PUT", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type"],
)

storage_client = storage.Client(project=PROJECT_ID or None)
google_token_request = google_requests.Request()


class BrainUpdate(BaseModel):
    brain_data: dict[str, Any] = Field(default_factory=dict)


def require_storage():
    if not BUCKET_NAME:
        raise HTTPException(status_code=503, detail="Google Cloud Storage is not configured.")


def get_user_id(authorization: str | None) -> str:
    if not GOOGLE_CLIENT_ID:
        raise HTTPException(status_code=503, detail="Google sign-in is not configured on the server.")
    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(status_code=401, detail="Sign in with Google to use your personal SMOKE AI brain.")
    token = authorization.split(" ", 1)[1].strip()
    if not token:
        raise HTTPException(status_code=401, detail="A Google sign-in token is required.")
    try:
        claims = id_token.verify_oauth2_token(token, google_token_request, GOOGLE_CLIENT_ID)
    except Exception:
        raise HTTPException(status_code=401, detail="Your Google sign-in session is invalid or expired.")
    if not claims.get("sub"):
        raise HTTPException(status_code=401, detail="Google did not provide a user identity.")
    return str(claims["sub"])


def brain_blob(user_id: str):
    require_storage()
    bucket = storage_client.bucket(BUCKET_NAME)
    return bucket.blob(f"brains/{user_id}/brain.json")


@app.get("/health")
async def health():
    return {
        "service": "SMOKE AI",
        "status": "online",
        "storage_configured": bool(BUCKET_NAME),
        "authentication": "Google OAuth 2.0",
        "engine": "not_connected_yet",
        "hosting": "Google Cloud Run scale-to-zero",
    }


@app.get("/v1/brain")
async def get_brain(authorization: str | None = Header(default=None)):
    user_id = get_user_id(authorization)
    blob = brain_blob(user_id)
    try:
        if not blob.exists():
            return {"brain_data": {}, "updated_at": None, "is_new": True}
        data = json.loads(blob.download_as_text())
        return {
            "brain_data": data,
            "updated_at": blob.updated.isoformat() if blob.updated else None,
            "is_new": False,
        }
    except HTTPException:
        raise
    except Exception:
        raise HTTPException(status_code=503, detail="Could not load your saved brain from Google Cloud Storage.")


@app.put("/v1/brain")
async def save_brain(payload: BrainUpdate, authorization: str | None = Header(default=None)):
    user_id = get_user_id(authorization)
    encoded = json.dumps(payload.brain_data, separators=(",", ":"), ensure_ascii=False)
    if len(encoded.encode("utf-8")) > MAX_BRAIN_BYTES:
        raise HTTPException(status_code=413, detail="Brain save is too large (5 MB maximum for this prototype).")
    blob = brain_blob(user_id)
    try:
        blob.upload_from_string(encoded, content_type="application/json")
        blob.reload()
        return {"saved": True, "updated_at": blob.updated.isoformat() if blob.updated else None}
    except HTTPException:
        raise
    except Exception:
        raise HTTPException(status_code=503, detail="Could not save your brain to Google Cloud Storage.")
