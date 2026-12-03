"""Read-only access to TELUS saved video clips."""

import re
from datetime import UTC, date, datetime, time, timedelta, tzinfo
from typing import Any

from yarl import URL

PAGE_SIZE = 48


def onboard_status(payload: dict[str, Any], camera_id: str) -> str:
    """Interpret the provider's camera capability and readiness flags."""
    for record in payload["data"]:
        if record.get("id") != camera_id:
            continue
        attributes = record["attributes"]
        if attributes.get("supportsSdCardRecording") is False:
            return "unsupported"
        if attributes.get("hasInstalledSdCard") is False:
            return "no_card"
        if attributes.get("hasSdRecordingSchedule") is False:
            return "no_schedule"
        if all(attributes.get(key) is True for key in (
            "supportsSdCardRecording", "hasInstalledSdCard", "hasSdRecordingSchedule"
        )):
            return "configured"
        return "unknown"
    return "unknown"
DETECTION_NAMES = {
    "person": "person", "human": "person", "vehicle": "vehicle",
    "animal": "animal", "package": "package", "parcel": "package",
}
DETECTION_IDS = {
    0: "person", 104: "person", 105: "person", 1: "vehicle",
    102: "vehicle", 103: "vehicle", 101: "animal", 4: "package",
}


def clip_detections(attrs: dict[str, Any]) -> list[str]:
    """Read structured classifications, falling back to explicit clip labels."""
    classifications = attrs.get("ovClassifications")
    if isinstance(classifications, list):
        detections = {
            DETECTION_IDS[value] for value in classifications
            if type(value) is int and value in DETECTION_IDS
        }
        if detections:
            return sorted(detections)
    description = attrs.get("description")
    if not isinstance(description, str):
        return []
    labels = re.findall(r"\(([^()]*)\)", description)
    return sorted({
        DETECTION_NAMES[word]
        for label in labels
        for word in re.findall(r"[a-z]+", label.lower())
        if word in DETECTION_NAMES
    })


def list_url(api_url: str, page: int, day: date, zone: tzinfo, *, end_day: date | None = None) -> str:
    """Request the chosen local calendar day, including DST transitions."""
    start = datetime.combine(day, time.min, zone).astimezone(UTC)
    end = datetime.combine(end_day or day + timedelta(days=1), time.min, zone).astimezone(UTC)
    return str(URL(f"{api_url}video/videoEvents").with_query({
        "BroadSightSearchText": "",
        "BroadSightSortBy": "Relevance",
        "detectionFilters": "2098204",
        "endTime": end.isoformat(timespec="milliseconds").replace("+00:00", "Z"),
        "page": page,
        "pageSize": PAGE_SIZE,
        "search": "",
        "startTime": start.isoformat(timespec="milliseconds").replace("+00:00", "Z"),
        "status": "384",
        "thirdPartyDetection": "",
        "trigger": "16451",
    }))


def camera_clips(
    payload: dict[str, Any], camera_id: str, page: int, *, timestamp_is_end: bool = False
) -> dict[str, Any]:
    """Return only playable clips belonging to the requested camera."""
    records = payload["data"]
    clips = []
    for record in records:
        camera = record["relationships"].get("camera", {}).get("data") or {}
        attrs = record["attributes"]
        clip_id = record["id"]
        if (
            camera.get("id") == camera_id
            and attrs.get("userHasPermissionToWatchEvent") is True
            and not attrs.get("isEventDeleted")
            and isinstance(clip_id, str)
            and clip_id.isascii()
            and clip_id.isdecimal()
        ):
            clips.append({
                "id": clip_id,
                "title": attrs.get("description") or "Saved clip",
                "timestamp": attrs.get("timestamp"),
                "timestamp_is_end": timestamp_is_end,
                "duration_ms": attrs.get("clipDurationMs"),
                "detection_offset_seconds": attrs.get("timestampToStartClip"),
                "detections": clip_detections(attrs),
            })
    total = payload.get("meta", {}).get("count")
    return {
        "clips": clips,
        "has_more": page * PAGE_SIZE < total if isinstance(total, int) else len(records) == PAGE_SIZE,
    }


def playback_url(payload: dict[str, Any]) -> str:
    """Allow only HTTPS links to the provider's video relay."""
    url = URL(payload["value"])
    if (
        url.scheme != "https"
        or not (url.host or "").endswith(".devicetask.com")
        or url.port != 443
        or url.user is not None
        or url.password is not None
    ):
        raise ValueError("Unexpected recording relay")
    return payload["value"]
