import os
from typing import Any

import httpx
from fastapi import FastAPI, Header, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

SUPABASE_URL = os.environ.get("SUPABASE_URL", "").rstrip("/")
SUPABASE_ANON_KEY = os.environ.get("SUPABASE_ANON_KEY", "")
ALLOWED_ORIGIN = os.environ.get("ALLOWED_ORIGIN", "https://jebediahkerman1.github.io/Smoke").rstrip("/")
MAX_BRAIN_BYTES = 500_000

app = FastAPI(title="SMOKE AI service", version="0.1.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=[ALLOWED_ORIGIN],
    allow_credentials=False,
    allow_methods=["GET", "PUT", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type"],
)


class BrainUpdate(BaseModel):
    brain_data: dict[str, Any] = Field(default_factory=dict)


def require_config() -> None:
    if not SUPABASE_URL or not SUPABASE_ANON_KEY:
        raise HTTPException(status_code=503, detail="SMOKE AI storage is not configured on the server.")


async def authenticated_user(authorization: str | None) -> tuple[str, str]:
    require_config()
    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(status_code=401, detail="Sign in to use your personal SMOKE AI brain.")
    access_token = authorization.split(" ", 1)[1].strip()
    if not access_token:
        raise HTTPException(status_code=401, detail="A valid sign-in token is required.")

    headers = {"apikey": SUPABASE_ANON_KEY, "Authorization": f"Bearer {access_token}"}
    try:
        async with httpx.AsyncClient(timeout=10) as client:
            response = await client.get(f"{SUPABASE_URL}/auth/v1/user", headers=headers)
    except httpx.HTTPError:
        raise HTTPException(status_code=503, detail="Could not reach the sign-in service.")
    if response.status_code != 200:
        raise HTTPException(status_code=401, detail="Your sign-in session is invalid or expired.")
    user = response.json()
    user_id = user.get("id")
    if not user_id:
        raise HTTPException(status_code=401, detail="The sign-in service did not return a user.")
    return str(user_id), access_token


async def supabase_request(method: str, path: str, access_token: str, **kwargs: Any) -> httpx.Response:
    headers = {
        "apikey": SUPABASE_ANON_KEY,
        "Authorization": f"Bearer {access_token}",
        "Content-Type": "application/json",
    }
    headers.update(kwargs.pop("headers", {}))
    try:
        async with httpx.AsyncClient(timeout=15) as client:
            return await client.request(method, f"{SUPABASE_URL}/rest/v1/{path}", headers=headers, **kwargs)
    except httpx.HTTPError:
        raise HTTPException(status_code=503, detail="Could not reach SMOKE AI storage.")


@app.get("/health")
async def health():
    return {
        "service": "SMOKE AI",
        "status": "online",
        "storage_configured": bool(SUPABASE_URL and SUPABASE_ANON_KEY),
        "engine": "not_connected_yet",
        "hosting": "Cloud Run scale-to-zero",
    }


@app.get("/v1/brain")
async def get_brain(authorization: str | None = Header(default=None)):
    _, token = await authenticated_user(authorization)
    response = await supabase_request(
        "GET", "smoke_ai_brains?select=brain_data,updated_at&limit=1", token
    )
    if response.status_code >= 400:
        raise HTTPException(status_code=502, detail="Could not load your saved brain.")
    rows = response.json()
    if not rows:
        return {"brain_data": {}, "updated_at": None, "is_new": True}
    return {**rows[0], "is_new": False}


@app.put("/v1/brain")
async def save_brain(payload: BrainUpdate, authorization: str | None = Header(default=None)):
    user_id, token = await authenticated_user(authorization)
    import json
    encoded = json.dumps(payload.brain_data, separators=(",", ":"), ensure_ascii=False).encode("utf-8")
    if len(encoded) > MAX_BRAIN_BYTES:
        raise HTTPException(status_code=413, detail="Brain save is too large (500 KB maximum for this prototype).")
    response = await supabase_request(
        "POST",
        "smoke_ai_brains?on_conflict=user_id",
        token,
        headers={"Prefer": "resolution=merge-duplicates,return=representation"},
        json={"user_id": user_id, "brain_data": payload.brain_data},
    )
    if response.status_code >= 400:
        raise HTTPException(status_code=502, detail="Could not save your brain. Check the SMOKE AI database setup.")
    rows = response.json()
    return {"saved": True, "updated": rows[0] if rows else None}
