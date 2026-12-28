import base64
import io
import json
import os
import re
import secrets
from pathlib import Path
from typing import Optional

import numpy as np
from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.concurrency import run_in_threadpool
from fastapi.middleware.cors import CORSMiddleware
from PIL import Image, ImageEnhance, ImageFilter, ImageOps
from pydantic import BaseModel, Field

app = FastAPI(title="Garden AI Portrait Service")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

_rembg_session: Optional[object] = None


def _get_rembg_session():
    global _rembg_session
    if _rembg_session is None:
        from rembg import new_session

        try:
            _rembg_session = new_session("u2net_human_seg")
        except Exception:
            _rembg_session = new_session("u2net")
    return _rembg_session


def _crop_head_and_shoulders(rgba_img: Image.Image) -> tuple[Image.Image, float, float]:
    """
    Tightly crop a background-removed human cutout to a flattering 4:5
    head-and-shoulders portrait so the person fills the 3D flower frame.
    """
    alpha_np = np.array(rgba_img.split()[3])
    h, w = alpha_np.shape
    ys, xs = np.where(alpha_np > 120)
    if len(xs) < 100:
        return rgba_img, 0.5, 0.42

    y_min, y_max = int(ys.min()), int(ys.max())
    x_min, x_max = int(xs.min()), int(xs.max())
    person_h = max(1, y_max - y_min)
    person_w = max(1, x_max - x_min)

    # Locate head centroid (upper 28% of silhouette)
    head_mask = ys <= (y_min + int(person_h * 0.28))
    head_cx = float(np.mean(xs[head_mask])) if np.any(head_mask) else (x_min + x_max) * 0.5

    # Build a 4:5 portrait crop around head + upper torso (skip waist/legs if full-body photo)
    crop_h = int(min(h, max(person_h * 0.62, person_w * 1.15)))
    crop_w = int(round(crop_h * 0.8))

    # Clamp crop box nicely around head_cx and y_min (with small headroom)
    headroom = int(crop_h * 0.08)
    top = max(0, y_min - headroom)
    if top + crop_h > h:
        top = max(0, h - crop_h)
    left = int(round(head_cx - crop_w * 0.5))
    left = max(0, min(max(0, w - crop_w), left))

    right = min(w, left + crop_w)
    bottom = min(h, top + crop_h)
    cropped = rgba_img.crop((left, top, right, bottom)).resize((720, 900), Image.Resampling.LANCZOS)

    # Compute normalized face center inside cropped 720x900 portrait
    fx = float(np.clip((head_cx - left) / max(1, right - left), 0.25, 0.75))
    fy = float(np.clip((y_min + person_h * 0.16 - top) / max(1, bottom - top), 0.22, 0.58))
    return cropped, round(fx, 4), round(fy, 4)


def _process_portrait_sync(raw_bytes: bytes) -> dict:
    if not raw_bytes:
        raise ValueError("Empty image file.")

    img = Image.open(io.BytesIO(raw_bytes))
    img = ImageOps.exif_transpose(img).convert("RGB")

    max_dim = 1024
    if max(img.size) > max_dim:
        img.thumbnail((max_dim, max_dim), Image.Resampling.LANCZOS)

    img = ImageEnhance.Contrast(img).enhance(1.08)
    img = ImageEnhance.Sharpness(img).enhance(1.22)

    # On Vercel serverless, skip the 168 MB runtime model download & heavy CPU cutout
    # so uploads finish in < 1s instead of hanging/timing out.
    if os.environ.get("VERCEL"):
        buf = io.BytesIO()
        img.save(buf, format="JPEG", quality=92)
        b64 = base64.b64encode(buf.getvalue()).decode("ascii")
        return {
            "imageDataUrl": f"data:image/jpeg;base64,{b64}",
            "cx": 0.5,
            "cy": 0.36,
            "zoom": 1.0,
            "width": img.width,
            "height": img.height,
            "segmented": False,
        }

    from rembg import remove

    session = _get_rembg_session()
    cutout = remove(img, session=session, post_process_mask=True).convert("RGBA")

    # Clean up faint stray background pixels & smooth alpha edges around hair/shoulders
    r, g, b, alpha = cutout.split()
    alpha_np = np.array(alpha, dtype=np.uint8)
    # Remove faint translucent background haze (< 24) and firm up core subject (> 235)
    alpha_np = np.where(alpha_np < 24, 0, alpha_np)
    alpha_np = np.where(alpha_np > 235, 255, alpha_np)
    alpha_clean = Image.fromarray(alpha_np, mode="L").filter(ImageFilter.MedianFilter(size=3))
    alpha_soft = alpha_clean.filter(ImageFilter.GaussianBlur(radius=0.7))
    clean_cutout = Image.merge("RGBA", (r, g, b, alpha_soft))

    # Tightly frame head & shoulders like the reference video
    portrait, fx, fy = _crop_head_and_shoulders(clean_cutout)

    buf = io.BytesIO()
    portrait.save(buf, format="PNG")
    b64 = base64.b64encode(buf.getvalue()).decode("ascii")

    return {
        "imageDataUrl": f"data:image/png;base64,{b64}",
        "cx": fx,
        "cy": fy,
        "zoom": 1.0,
        "width": portrait.width,
        "height": portrait.height,
        "segmented": True,
    }


@app.get("/api/health")
def health():
    return {"status": "ok", "service": "garden-ai-portrait", "model": "u2net_human_seg"}


@app.post("/api/process-portrait")
async def process_portrait(file: UploadFile = File(...)):
    raw_bytes = await file.read()
    try:
        return await run_in_threadpool(_process_portrait_sync, raw_bytes)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Portrait processing failed: {exc}") from exc


WISHES_DIR = (
    Path("/tmp/garden_wishes")
    if os.environ.get("VERCEL")
    else Path(__file__).resolve().parent / "wishes"
)
_WISH_ID_RE = re.compile(r"^[A-Za-z0-9_-]{4,16}$")


class WishPayload(BaseModel):
    p: str = Field(..., min_length=16, max_length=400_000)
    n: str = Field(default="Friend", max_length=40)
    m: str = Field(default="every flower led me to you", max_length=160)
    s: str = Field(default="heart", max_length=24)
    fx: float = Field(default=0.5, ge=0.0, le=1.0)
    fy: float = Field(default=0.35, ge=0.0, le=1.0)


@app.post("/api/wishes")
def create_wish(payload: WishPayload):
    if not payload.p.startswith("data:image/"):
        raise HTTPException(status_code=400, detail="Invalid portrait image data.")

    WISHES_DIR.mkdir(parents=True, exist_ok=True)
    wish_id = secrets.token_urlsafe(6)
    while (WISHES_DIR / f"{wish_id}.json").exists():
        wish_id = secrets.token_urlsafe(6)

    target = WISHES_DIR / f"{wish_id}.json"
    target.write_text(json.dumps(payload.model_dump()), encoding="utf-8")
    return {"id": wish_id}


@app.get("/api/wishes/{wish_id}")
def get_wish(wish_id: str):
    if not _WISH_ID_RE.match(wish_id):
        raise HTTPException(status_code=400, detail="Invalid wish ID.")

    target = WISHES_DIR / f"{wish_id}.json"
    if not target.is_file():
        raise HTTPException(status_code=404, detail="Wish link not found or expired.")

    try:
        return json.loads(target.read_text(encoding="utf-8"))
    except Exception as exc:
        raise HTTPException(status_code=500, detail="Failed to load wish.") from exc
