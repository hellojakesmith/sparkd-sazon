"""
mongodata.py — Download Everfit exercise videos/thumbnails and store in MongoDB GridFS.

Usage:
  python mongodata.py workouts.json

Requires:
  pip install pymongo requests
  (gridfs is bundled inside pymongo — no separate install needed)
"""

import os
import re
import sys
import json
import hashlib
import mimetypes
from io import BytesIO
from typing import Any, Dict, List, Optional, Tuple
from urllib.parse import urlparse

import requests
from pymongo import MongoClient
from pymongo.collection import Collection
from pymongo.database import Database
from pymongo.errors import PyMongoError
import gridfs
GridFS = gridfs.GridFS
from bson import ObjectId

# ------------------------------------------------------------
# Configuration
# ------------------------------------------------------------
MONGODB_URI = os.getenv(
    "MONGODB_URI",
    "mongodb://localhost:27017/sparkd-sazon",
)
MONGODB_DB_NAME = os.getenv("MONGODB_DB_NAME", "fitness")

DEFAULT_HEADERS = {
    "Accept": "*/*",
    "Accept-Encoding": "identity;q=1, *;q=0",
    "Accept-Language": "en-US,en;q=0.9",
    "Connection": "keep-alive",
    "DNT": "1",
    "Referer": "https://app.everfit.io/",
    "User-Agent": (
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) "
        "AppleWebKit/537.36 (KHTML, like Gecko) "
        "Chrome/145.0.0.0 Safari/537.36"
    ),
}

REQUEST_TIMEOUT = 60
CHUNK_SIZE = 1024 * 1024  # 1 MB


# ------------------------------------------------------------
# Helpers
# ------------------------------------------------------------
def slugify(value: str) -> str:
    value = (value or "").strip().lower()
    value = re.sub(r"[^a-z0-9]+", "-", value)
    value = re.sub(r"-{2,}", "-", value).strip("-")
    return value or "untitled"


def sha256_bytes(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def get_file_extension_from_url(url: str) -> str:
    parsed = urlparse(url)
    path = parsed.path or ""
    _, ext = os.path.splitext(path)
    return ext.lower()


def guess_content_type(url: str, response_headers: Dict[str, Any]) -> str:
    content_type = response_headers.get("Content-Type") or response_headers.get("content-type")
    if content_type:
        return content_type.split(";")[0].strip()
    ext = get_file_extension_from_url(url)
    guessed, _ = mimetypes.guess_type(f"file{ext}")
    return guessed or "application/octet-stream"


def extract_uuidish_from_url(url: str) -> str:
    filename = os.path.basename(urlparse(url).path)
    base = filename.split(".")[0]
    base = base.replace("thumbnail", "").strip("-_")
    return base or sha256_bytes(url.encode("utf-8"))[:24]


def make_asset_key(title: str, asset_type: str, source_url: str) -> str:
    base_id = extract_uuidish_from_url(source_url)
    title_slug = slugify(title)
    return f"{asset_type}-{title_slug}-{base_id}"


def normalize_input_json(payload: Any) -> List[Dict[str, Any]]:
    if isinstance(payload, list):
        return [item for item in payload if isinstance(item, dict)]
    if isinstance(payload, dict):
        if isinstance(payload.get("data"), list):
            return [item for item in payload["data"] if isinstance(item, dict)]
        return [payload]
    raise ValueError("Unsupported JSON format. Expected a list or an object with a 'data' array.")


def safe_str(value: Any) -> str:
    if value is None:
        return ""
    return str(value).strip()


# ------------------------------------------------------------
# Stripe product auto-tagging
# ------------------------------------------------------------
# Active products (3):
#   sparkd_sazon_product_6  — 30 Minute Express Workout (free)
#   sparkd_sazon_product_1  — Beginner Shred (4 weeks)
#   sparkd_sazon_product_2  — Advanced Shred (8 weeks)
#
# Tagging is based on equipment/intensity, NOT body part, so all
# exercises are gender-neutral and available to any user.

# Exact titles belonging to the free 30-minute express workout
_EXPRESS_TITLES = {
    "abductions (banded)",
    "hip thrust ( bw)",
    "sumo squat (db)",
    "hip thrust + 1 pulse db",
    "reverse lunge to balance",
    "rdl dumbbells",
}

# Bodyweight categories signal beginner-accessible difficulty
_BODYWEIGHT_CATEGORIES = {"bodyweight", "plyometric", "stretching/flexibility", "yoga/pilates"}


def auto_tag_stripe_product(item: Dict[str, Any]) -> str:
    """Return the Stripe product ID that best fits this exercise.

    Logic (3-product, gender-neutral):
      1. Explicit stripe_product_id on the item → honour it
      2. Title in _EXPRESS_TITLES → free Express Workout
      3. Bodyweight/plyometric/flexibility category OR 'Full Body' body part
         → Beginner Shred (equipment-free, lower intensity)
      4. Everything else → Advanced Shred (weighted/equipment-based)
    """
    title     = (item.get("title")    or "").strip().lower()
    body_part = (item.get("body_part") or "").strip().lower()
    category  = (item.get("category") or "").strip().lower()

    # 1. Explicit tag wins
    if item.get("stripe_product_id"):
        return str(item["stripe_product_id"]).strip()

    # 2. Free express workout — specific curated titles
    if title in _EXPRESS_TITLES:
        return "sparkd_sazon_product_6"

    # 3. Beginner Shred — bodyweight / equipment-free movements
    if category in _BODYWEIGHT_CATEGORIES or body_part == "full body":
        return "sparkd_sazon_product_1"

    # 4. Advanced Shred — all weighted / strength / HIIT exercises
    return "sparkd_sazon_product_2"


# ------------------------------------------------------------
# Download logic
# ------------------------------------------------------------
def download_asset(
    url: str, session: requests.Session, is_video: bool = False
) -> Tuple[bytes, str, str]:
    headers = dict(DEFAULT_HEADERS)
    if is_video:
        headers["Range"] = "bytes=0-"

    response = session.get(url, headers=headers, timeout=REQUEST_TIMEOUT, stream=True)
    response.raise_for_status()

    buffer = BytesIO()
    for chunk in response.iter_content(chunk_size=CHUNK_SIZE):
        if chunk:
            buffer.write(chunk)

    data = buffer.getvalue()
    content_type = guess_content_type(url, response.headers)
    ext = get_file_extension_from_url(url)
    if not ext:
        guessed_ext = mimetypes.guess_extension(content_type) or ""
        ext = guessed_ext.lower()

    return data, content_type, ext


# ------------------------------------------------------------
# MongoDB / GridFS logic
# ------------------------------------------------------------
def get_db() -> Database:
    client = MongoClient(MONGODB_URI)
    return client[MONGODB_DB_NAME]


def ensure_indexes(db: Database) -> None:
    workouts: Collection = db["workouts"]
    workouts.create_index("source_video_url", unique=True, sparse=True)
    workouts.create_index("title")
    workouts.create_index("body_part")
    workouts.create_index("category")
    workouts.create_index("muscle_group")
    workouts.create_index("asset_keys.video_asset_key", unique=True, sparse=True)
    workouts.create_index("asset_keys.thumbnail_asset_key", unique=True, sparse=True)
    db["fs.files"].create_index("metadata.asset_key", unique=True, sparse=True)
    db["fs.files"].create_index("metadata.source_url")
    db["fs.files"].create_index("metadata.asset_type")
    db["fs.files"].create_index("metadata.sha256")


def find_existing_gridfs_file_by_asset_key(
    db: Database, asset_key: str
) -> Optional[Dict[str, Any]]:
    return db["fs.files"].find_one({"metadata.asset_key": asset_key})


def find_existing_gridfs_file_by_source_url(
    db: Database, source_url: str, asset_type: str
) -> Optional[Dict[str, Any]]:
    return db["fs.files"].find_one(
        {"metadata.source_url": source_url, "metadata.asset_type": asset_type}
    )


def upload_to_gridfs_if_needed(
    db: Database,
    fs: GridFS,
    *,
    binary_data: bytes,
    filename: str,
    content_type: str,
    asset_type: str,
    asset_key: str,
    source_url: str,
    title: str,
) -> ObjectId:
    existing = find_existing_gridfs_file_by_asset_key(db, asset_key)
    if existing:
        return existing["_id"]

    existing_by_source = find_existing_gridfs_file_by_source_url(db, source_url, asset_type)
    if existing_by_source:
        return existing_by_source["_id"]

    file_id = fs.put(
        binary_data,
        filename=filename,
        contentType=content_type,
        metadata={
            "asset_type": asset_type,
            "asset_key": asset_key,
            "source_url": source_url,
            "title": title,
            "sha256": sha256_bytes(binary_data),
        },
    )
    return file_id


def build_filename(asset_key: str, ext: str, fallback_ext: str) -> str:
    ext = (ext or fallback_ext or "").strip()
    if ext and not ext.startswith("."):
        ext = f".{ext}"
    if not ext:
        ext = fallback_ext
    return f"{asset_key}{ext}"


def upsert_workout(
    workouts: Collection,
    *,
    title: str,
    body_part: str,
    category: str,
    muscle_group: str,
    section: str,
    sets,
    reps,
    reps_note: str,
    stripe_product_id: str,
    video_url: str,
    thumbnail_url: str,
    video_file_id: ObjectId,
    thumbnail_file_id: ObjectId,
    video_asset_key: str,
    thumbnail_asset_key: str,
    video_content_type: str,
    thumbnail_content_type: str,
) -> None:
    doc = {
        "title": title,
        "body_part": body_part,
        "category": category,
        "muscle_group": muscle_group,
        "section": section,
        "sets": sets,
        "reps": reps,
        "reps_note": reps_note,
        "stripe_product_id": stripe_product_id,
        "source_video_url": video_url,
        "source_thumbnail_url": thumbnail_url,
        "video_file_id": video_file_id,
        "thumbnail_file_id": thumbnail_file_id,
        "video_content_type": video_content_type,
        "thumbnail_content_type": thumbnail_content_type,
        "asset_keys": {
            "video_asset_key": video_asset_key,
            "thumbnail_asset_key": thumbnail_asset_key,
        },
    }
    workouts.update_one({"source_video_url": video_url}, {"$set": doc}, upsert=True)


# ------------------------------------------------------------
# Processing
# ------------------------------------------------------------
def process_workout_item(
    db: Database,
    fs: GridFS,
    workouts: Collection,
    session: requests.Session,
    item: Dict[str, Any],
    index: int,
) -> None:
    title = safe_str(item.get("title"))
    body_part = safe_str(item.get("body_part"))
    category = safe_str(item.get("category"))
    muscle_group = safe_str(item.get("muscle_group"))
    section = safe_str(item.get("section")) or "strength"
    sets = item.get("sets")
    reps = item.get("reps")
    reps_note = safe_str(item.get("reps_note"))
    stripe_product_id = auto_tag_stripe_product(item)
    video_url = safe_str(item.get("video"))
    thumbnail_url = safe_str(item.get("thumbnail"))

    if not title:
        raise ValueError(f"Item {index}: missing title")
    if not video_url:
        raise ValueError(f"Item {index}: missing video URL")
    if not thumbnail_url:
        raise ValueError(f"Item {index}: missing thumbnail URL")

    video_asset_key = make_asset_key(title, "video", video_url)
    thumbnail_asset_key = make_asset_key(title, "image", thumbnail_url)

    print(f"[{index}] Processing: {title}")

    # Download video
    video_bytes, video_content_type, video_ext = download_asset(video_url, session, is_video=True)
    video_filename = build_filename(video_asset_key, video_ext, ".mp4")

    # Download thumbnail
    thumb_bytes, thumb_content_type, thumb_ext = download_asset(
        thumbnail_url, session, is_video=False
    )
    thumb_filename = build_filename(thumbnail_asset_key, thumb_ext, ".jpg")

    # Store assets in GridFS
    video_file_id = upload_to_gridfs_if_needed(
        db,
        fs,
        binary_data=video_bytes,
        filename=video_filename,
        content_type=video_content_type,
        asset_type="video",
        asset_key=video_asset_key,
        source_url=video_url,
        title=title,
    )

    thumbnail_file_id = upload_to_gridfs_if_needed(
        db,
        fs,
        binary_data=thumb_bytes,
        filename=thumb_filename,
        content_type=thumb_content_type,
        asset_type="image",
        asset_key=thumbnail_asset_key,
        source_url=thumbnail_url,
        title=title,
    )

    # Upsert workout metadata document
    upsert_workout(
        workouts,
        title=title,
        body_part=body_part,
        category=category,
        muscle_group=muscle_group,
        section=section,
        sets=sets,
        reps=reps,
        reps_note=reps_note,
        stripe_product_id=stripe_product_id,
        video_url=video_url,
        thumbnail_url=thumbnail_url,
        video_file_id=video_file_id,
        thumbnail_file_id=thumbnail_file_id,
        video_asset_key=video_asset_key,
        thumbnail_asset_key=thumbnail_asset_key,
        video_content_type=video_content_type,
        thumbnail_content_type=thumb_content_type,
    )

    print(f"[{index}] ✅ Saved: {title}  →  {stripe_product_id}")
    print(f"       video_file_id:     {video_file_id}")
    print(f"       thumbnail_file_id: {thumbnail_file_id}")


def process_file(json_file_path: str) -> None:
    if not os.path.exists(json_file_path):
        raise FileNotFoundError(f"JSON file not found: {json_file_path}")

    with open(json_file_path, "r", encoding="utf-8") as f:
        payload = json.load(f)

    items = normalize_input_json(payload)
    if not items:
        print("No workout items found in the JSON file.")
        return

    db = get_db()
    fs = GridFS(db)
    workouts = db["workouts"]
    ensure_indexes(db)

    session = requests.Session()
    success_count = 0
    fail_count = 0

    for index, item in enumerate(items, start=1):
        try:
            process_workout_item(db, fs, workouts, session, item, index)
            success_count += 1
        except requests.HTTPError as e:
            fail_count += 1
            response = getattr(e, "response", None)
            status_code = response.status_code if response is not None else "unknown"
            print(f"[{index}] ❌ HTTP error for '{item.get('title', '')}': {status_code} - {e}")
        except Exception as e:
            fail_count += 1
            print(f"[{index}] ❌ Failed for '{item.get('title', '')}': {e}")

    print(f"\n✅ Done. Successful: {success_count}  |  Failed: {fail_count}")


# ------------------------------------------------------------
# Main
# ------------------------------------------------------------
def main() -> None:
    if len(sys.argv) < 2:
        print("Usage:")
        print("  python mongodata.py workouts.json")
        sys.exit(1)

    json_file_path = sys.argv[1]
    try:
        process_file(json_file_path)
    except (FileNotFoundError, ValueError, PyMongoError, requests.RequestException) as e:
        print(f"Fatal error: {e}")
        sys.exit(1)


if __name__ == "__main__":
    main()
