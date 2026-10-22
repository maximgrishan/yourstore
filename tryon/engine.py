import asyncio
import logging
import time
from dataclasses import dataclass
from pathlib import Path

import httpx

from bot.config import settings
from bot.texts import FAIL
from tryon.cache import lookup, put

logger = logging.getLogger(__name__)

_MODEL = "prunaai/p-image-try-on"
_PREDICT_URL = f"https://api.replicate.com/v1/models/{_MODEL}/predictions"
_FILES_URL = "https://api.replicate.com/v1/files"
_MIME = {
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".png": "image/png",
    ".webp": "image/webp",
}


class TryOnError(Exception):
    def __init__(self, reason: str = FAIL):
        super().__init__(reason)
        self.reason = reason


@dataclass(frozen=True)
class TryOnResult:
    image: Path
    cost_usd: float
    predict_time_s: float
    cache_hit: bool


async def try_on(person_image: Path, garment_image: Path, category: str, garment_id: str) -> TryOnResult:
    cached = lookup(person_image, garment_id)
    if cached is not None:
        return TryOnResult(cached, 0.0, 0.0, True)
    if not settings.replicate_token:
        logger.error("REPLICATE_API_TOKEN пуст")
        raise TryOnError(FAIL)
    timeout = httpx.Timeout(80.0, connect=20.0)
    async with httpx.AsyncClient(timeout=timeout) as client:
        uploaded: list[str] = []
        prediction_id: str | None = None
        finished = False
        try:
            started = time.monotonic()
            person_url = await _upload(client, person_image, uploaded)
            garment_url = await _upload(client, garment_image, uploaded)
            deadline = started + settings.tryon_timeout_sec
            if deadline - time.monotonic() < 5:
                raise TryOnError(FAIL)
            prediction = await _create(client, person_url, garment_url, deadline)
            prediction_id = prediction.get("id")
            prediction = await _wait(client, prediction, deadline)
            finished = True
            if prediction.get("status") != "succeeded":
                logger.warning("replicate status=%s error=%s", prediction.get("status"), prediction.get("error"))
                raise TryOnError(FAIL)
            data = await _download_output(client, prediction.get("output"))
            path = put(person_image, garment_id, data)
            metrics = prediction.get("metrics") or {}
            predict_time = float(metrics.get("predict_time") or 0)
            return TryOnResult(path, settings.usd_per_run, predict_time, False)
        except TryOnError:
            raise
        except Exception:
            logger.exception("try-on failed")
            raise TryOnError(FAIL)
        finally:
            if prediction_id and not finished:
                await _cancel(client, prediction_id)
            for file_id in uploaded:
                await _delete_file(client, file_id)


async def _upload(client: httpx.AsyncClient, path: Path, uploaded: list[str]) -> str:
    mime = _MIME.get(path.suffix.lower(), "image/jpeg")
    response = await client.post(
        _FILES_URL,
        headers=_auth(),
        files={"content": (path.name, path.read_bytes(), mime)},
    )
    _check(response)
    body = response.json()
    file_id = body.get("id")
    url = (body.get("urls") or {}).get("get")
    if not file_id or not url:
        logger.warning("replicate file response %s", body)
        raise TryOnError(FAIL)
    uploaded.append(file_id)
    return url


async def _create(
    client: httpx.AsyncClient,
    person_url: str,
    garment_url: str,
    deadline: float,
) -> dict:
    wait = max(1, min(55, int(deadline - time.monotonic())))
    response = await client.post(
        _PREDICT_URL,
        headers={**_auth(), "Prefer": f"wait={wait}"},
        json={
            "input": {
                "person_image": person_url,
                "garment_images": [garment_url],
                "preserve_input_size": True,
                "turbo": False,
            }
        },
    )
    _check(response)
    return response.json()


async def _wait(client: httpx.AsyncClient, prediction: dict, deadline: float) -> dict:
    while prediction.get("status") not in {"succeeded", "failed", "canceled"}:
        if time.monotonic() >= deadline:
            raise TryOnError(FAIL)
        await asyncio.sleep(2)
        prediction_id = prediction.get("id")
        if not prediction_id:
            raise TryOnError(FAIL)
        response = await client.get(
            f"https://api.replicate.com/v1/predictions/{prediction_id}",
            headers=_auth(),
        )
        _check(response)
        prediction = response.json()
    return prediction


async def _download_output(client: httpx.AsyncClient, output) -> bytes:
    if isinstance(output, list) and output:
        url = output[0]
    elif isinstance(output, str):
        url = output
    else:
        logger.warning("empty replicate output %s", output)
        raise TryOnError(FAIL)
    response = await client.get(url, follow_redirects=True)
    _check(response)
    if not response.content:
        raise TryOnError(FAIL)
    return response.content


async def _cancel(client: httpx.AsyncClient, prediction_id: str) -> None:
    try:
        await client.post(
            f"https://api.replicate.com/v1/predictions/{prediction_id}/cancel",
            headers=_auth(),
        )
    except Exception:
        logger.info("cancel failed", exc_info=True)


async def _delete_file(client: httpx.AsyncClient, file_id: str) -> None:
    try:
        await client.delete(f"{_FILES_URL}/{file_id}", headers=_auth())
    except Exception:
        logger.info("file delete failed", exc_info=True)


def _auth() -> dict[str, str]:
    return {"Authorization": f"Bearer {settings.replicate_token}"}


def _check(response: httpx.Response) -> None:
    try:
        response.raise_for_status()
    except httpx.HTTPStatusError as exc:
        logger.warning(
            "replicate http %s %s",
            exc.response.status_code,
            exc.response.text[:500],
        )
        raise TryOnError(FAIL) from exc
