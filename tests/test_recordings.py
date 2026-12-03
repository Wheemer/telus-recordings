"""Verify camera scoping and playback URL validation for TELUS saved clips."""

import sys
from contextlib import asynccontextmanager
from datetime import date
from types import SimpleNamespace
from unittest.mock import MagicMock
from zoneinfo import ZoneInfo

import pytest
from custom_components.alarmdotcom_recordings import (
    ALARMCOM_API,
    TELUS_API,
    async_get_recordings,
)
from custom_components.alarmdotcom_recordings.recordings import (
    camera_clips,
    list_url,
    playback_url,
)
from yarl import URL


def test_clip_listing_is_scoped_to_camera_and_provider_permissions():
    """Exclude other cameras, deleted clips, denied clips and invalid IDs."""
    records = [
        {
            "id": clip_id,
            "relationships": {"camera": {"data": {"id": camera_id}}},
            "attributes": {
                "userHasPermissionToWatchEvent": allowed,
                "isEventDeleted": deleted,
                "description": "Camera-triggered (Person)",
                "timestamp": "2026-12-01T17:00:00Z",
                "timestampToStartClip": 11,
            },
        }
        for clip_id, camera_id, allowed, deleted in [
            ("101", "1-2", True, False),
            ("102", "1-3", True, False),
            ("103", "1-2", False, False),
            ("104", "1-2", True, True),
            ("../105", "1-2", True, False),
        ]
    ]
    assert camera_clips({"data": records, "meta": {"count": 50}}, "1-2", 1) == {
        "clips": [{
            "id": "101",
            "title": "Camera-triggered (Person)",
            "timestamp": "2026-12-01T17:00:00Z",
            "timestamp_is_end": False,
            "duration_ms": None,
            "detection_offset_seconds": 11,
            "detections": ["person"],
        }],
        "has_more": True,
    }


@pytest.mark.parametrize("url", [
    "http://relay.devicetask.com/clip",
    "https://relay.devicetask.com.example.test/clip",
    "https://user@relay.devicetask.com/clip",
    "https://relay.devicetask.com:8443/clip",
])
def test_unexpected_playback_urls_are_rejected(url):
    with pytest.raises(ValueError, match="Unexpected recording relay"):
        playback_url({"value": url})


def test_playback_link_is_preserved_verbatim():
    url = "https://relay.devicetask.com/clip?token=synthetic%2Fvalue"
    assert playback_url({"value": url}) == url


@pytest.mark.asyncio
async def test_recordings_access_requires_camera_permissions(hass):
    connection = MagicMock()
    connection.user.permissions.check_entity.return_value = False
    async_get_recordings(
        hass, connection, {"id": 1, "entity_id": "camera.front", "day": "2026-12-02", "page": 1, "clip_id": "101"}
    )
    await hass.async_block_till_done()
    connection.send_error.assert_called_once_with(1, "unauthorized", "Camera access denied")
    connection.send_result.assert_not_called()


@pytest.mark.asyncio
@pytest.mark.parametrize("clip_id", ["101", "102", None])
@pytest.mark.parametrize("api_url", [ALARMCOM_API, TELUS_API])
async def test_recordings_command_scopes_playback_to_the_camera(hass, monkeypatch, clip_id, api_url):

    formats = SimpleNamespace(JSONAPI="application/vnd.api+json", JSON="application/json")
    monkeypatch.setitem(
        sys.modules, "_pyalarmdotcomajax.const",
        SimpleNamespace(API_URL_BASE=ALARMCOM_API, ResponseTypes=formats),
    )
    calls = []
    relay = "https://relay.devicetask.com/clip?token=synthetic"
    listing = {"data": [{
        "id": record_id,
        "relationships": {"camera": {"data": {"id": camera_id}}},
        "attributes": {"userHasPermissionToWatchEvent": True},
    } for record_id, camera_id in [("101", "1-2"), ("102", "1-3")]]}

    @asynccontextmanager
    async def create_request(method, url, accept, **kwargs):
        calls.append((method, url, accept, kwargs))

        async def json():
            return {"value": relay} if url.endswith("getClipPlaybackUrl") else listing

        yield SimpleNamespace(status=200, json=json)

    bridge = SimpleNamespace(api_url=api_url, _login_generation=0, create_request=create_request)
    hass.data["alarmdotcom_camera_entities"] = {
        "camera.front": SimpleNamespace(_entry_id="entry", _id="1-2")
    }
    entry = SimpleNamespace(runtime_data=SimpleNamespace(hub=SimpleNamespace(api=bridge)))
    monkeypatch.setattr(hass.config_entries, "async_get_entry", lambda entry_id: entry)
    connection = MagicMock()
    connection.user.permissions.check_entity.return_value = True
    msg = {"id": 1, "entity_id": "camera.front", "day": "2026-12-02", "page": 1}
    if clip_id:
        msg["clip_id"] = clip_id
    async_get_recordings(hass, connection, msg)
    await hass.async_block_till_done()
    assert calls[0][1].startswith(f"{api_url}video/videoEvents?")
    if clip_id == "101":
        assert calls[1][1] == f"{api_url}video/videoEvents/101/getClipPlaybackUrl"
        connection.send_result.assert_called_once_with(1, {"url": relay})
    elif clip_id == "102":
        assert len(calls) == 1
        connection.send_error.assert_called_once_with(
            1, "clip_not_found", "Clip is no longer on this camera page"
        )
    else:
        assert len(calls) == 1
        assert [clip["id"] for clip in connection.send_result.call_args.args[1]["clips"]] == ["101"]


def test_day_filter_uses_home_assistant_timezone():
    url = URL(list_url(TELUS_API, 1, date(2026, 3, 8), ZoneInfo("America/Toronto")))
    assert url.query["startTime"] == "2026-03-08T05:00:00.000Z"
    assert url.query["endTime"] == "2026-03-09T04:00:00.000Z"
