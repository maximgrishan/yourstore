import logging
import threading
import urllib.request
from io import BytesIO
from pathlib import Path

import numpy as np
from PIL import Image, ImageOps, UnidentifiedImageError

from bot.config import ROOT
from bot.texts import (
    BAD_TYPE,
    CHECK_FAILED,
    MANY_PEOPLE,
    NO_PERSON,
    NOT_FACING,
    NOT_FULL,
    TOO_BIG,
    TOO_SMALL,
)

logger = logging.getLogger(__name__)

MAX_BYTES = 10 * 1024 * 1024
MIN_HEIGHT = 1000
_MODELS = ROOT / "tryon" / "models"
_POSE_URL = (
    "https://storage.googleapis.com/mediapipe-models/pose_landmarker/"
    "pose_landmarker_lite/float16/1/pose_landmarker_lite.task"
)
_FACE_URL = (
    "https://storage.googleapis.com/mediapipe-models/face_landmarker/"
    "face_landmarker/float16/1/face_landmarker.task"
)
_LOCK = threading.Lock()
_POSE = None
_FACE = None

Image.MAX_IMAGE_PIXELS = 40_000_000


class PhotoRejected(Exception):
    def __init__(self, reason: str):
        super().__init__(reason)
        self.reason = reason


def normalize_photo(data: bytes) -> bytes:
    image = check_file(data)
    image.thumbnail((2048, 2048), Image.Resampling.LANCZOS)
    buffer = BytesIO()
    image.save(buffer, format="JPEG", quality=90, optimize=True)
    return buffer.getvalue()


def assert_wearable(path: Path) -> None:
    try:
        with Image.open(path) as image:
            prepared = _to_rgb(image)
            prepared.load()
        check_pose(prepared)
    except PhotoRejected:
        raise
    except Exception:
        logger.exception("pose check failed")
        raise PhotoRejected(CHECK_FAILED)


def check_file(data: bytes) -> Image.Image:
    if len(data) > MAX_BYTES:
        raise PhotoRejected(TOO_BIG)
    try:
        with Image.open(BytesIO(data)) as source:
            image = _to_rgb(source)
            image.load()
    except PhotoRejected:
        raise
    except (UnidentifiedImageError, OSError, Image.DecompressionBombError):
        raise PhotoRejected(BAD_TYPE)
    if image.height < MIN_HEIGHT:
        raise PhotoRejected(TOO_SMALL)
    return image


def check_pose(image: Image.Image) -> None:
    try:
        import mediapipe as mp
    except Exception:
        logger.exception("mediapipe import failed")
        raise PhotoRejected(CHECK_FAILED)

    array = np.ascontiguousarray(np.asarray(image.convert("RGB"), dtype=np.uint8))
    frame = mp.Image(image_format=mp.ImageFormat.SRGB, data=array)
    with _LOCK:
        pose, face = _landmarkers()
        pose_result = pose.detect(frame)
        face_result = face.detect(frame)
    people = [body for body in pose_result.pose_landmarks if _is_person(body)]
    if len(people) >= 2:
        raise PhotoRejected(MANY_PEOPLE)
    if len(people) == 0:
        raise PhotoRejected(NO_PERSON)
    if not _full_body(people[0]):
        raise PhotoRejected(NOT_FULL)
    facing = _facing_pose(people[0])
    if face_result.face_landmarks:
        facing = facing and _facing(face_result.face_landmarks[0])
    if not facing:
        raise PhotoRejected(NOT_FACING)


def _to_rgb(image: Image.Image) -> Image.Image:
    image = ImageOps.exif_transpose(image)
    if image.mode == "RGB":
        return image.copy()
    if image.mode in {"RGBA", "LA"}:
        background = Image.new("RGB", image.size, (255, 255, 255))
        background.paste(image, mask=image.getchannel("A"))
        return background
    return image.convert("RGB")


def _is_person(landmarks) -> bool:
    return all(_visible(landmarks, index, 0.5) for index in (0, 11, 12))


def _full_body(landmarks) -> bool:
    needed = (0, 11, 12, 23, 24)
    if not all(_visible(landmarks, index, 0.5) for index in needed):
        return False
    return _visible(landmarks, 27, 0.4) and _visible(landmarks, 28, 0.4)


def _visible(landmarks, index: int, minimum: float) -> bool:
    if index >= len(landmarks):
        return False
    point = landmarks[index]
    score = point.visibility
    if score is None:
        score = point.presence
    if score is None:
        return False
    return score >= minimum


def _facing_pose(landmarks) -> bool:
    if not all(_visible(landmarks, index, 0.4) for index in (0, 2, 5)):
        return False
    left = landmarks[2]
    right = landmarks[5]
    nose = landmarks[0]
    eye_dist = abs(left.x - right.x)
    if eye_dist < 0.012:
        return False
    mid = (left.x + right.x) / 2
    return abs(nose.x - mid) / eye_dist <= 0.65


def _facing(landmarks) -> bool:
    if len(landmarks) <= 263:
        return False
    left = landmarks[33]
    right = landmarks[263]
    nose = landmarks[1]
    eye_dist = abs(left.x - right.x)
    if eye_dist < 0.02:
        return False
    mid = (left.x + right.x) / 2
    return abs(nose.x - mid) / eye_dist <= 0.55


def _landmarkers():
    global _POSE, _FACE
    if _POSE is not None and _FACE is not None:
        return _POSE, _FACE
    _ensure_models()
    from mediapipe.tasks.python import BaseOptions
    from mediapipe.tasks.python.vision import (
        FaceLandmarker,
        FaceLandmarkerOptions,
        PoseLandmarker,
        PoseLandmarkerOptions,
        RunningMode,
    )

    pose_options = PoseLandmarkerOptions(
        base_options=BaseOptions(
            model_asset_buffer=(_MODELS / "pose_landmarker_lite.task").read_bytes()
        ),
        running_mode=RunningMode.IMAGE,
        num_poses=2,
        min_pose_detection_confidence=0.5,
        min_pose_presence_confidence=0.5,
    )
    face_options = FaceLandmarkerOptions(
        base_options=BaseOptions(
            model_asset_buffer=(_MODELS / "face_landmarker.task").read_bytes()
        ),
        running_mode=RunningMode.IMAGE,
        num_faces=1,
        min_face_detection_confidence=0.5,
        min_face_presence_confidence=0.5,
    )
    _POSE = PoseLandmarker.create_from_options(pose_options)
    _FACE = FaceLandmarker.create_from_options(face_options)
    return _POSE, _FACE


def _ensure_models() -> None:
    _MODELS.mkdir(parents=True, exist_ok=True)
    _download(_MODELS / "pose_landmarker_lite.task", _POSE_URL)
    _download(_MODELS / "face_landmarker.task", _FACE_URL)


def _download(path: Path, url: str) -> None:
    if path.is_file() and path.stat().st_size > 1000:
        return
    request = urllib.request.Request(url, headers={"User-Agent": "yourstore-mvp"})
    with urllib.request.urlopen(request, timeout=60) as response:
        path.write_bytes(response.read())
