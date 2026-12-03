"""Browse saved camera clips through an existing Alarm.com integration."""

import asyncio
import logging
import sys
from datetime import date
from hashlib import sha256
from pathlib import Path

import voluptuous as vol
from homeassistant.auth.permissions.const import POLICY_READ
from homeassistant.components import frontend, panel_custom, websocket_api
from homeassistant.components.http import StaticPathConfig
from homeassistant.components.websocket_api import ActiveConnection
from homeassistant.config_entries import SOURCE_IMPORT, ConfigEntry
from homeassistant.core import HomeAssistant
from homeassistant.helpers import entity_registry as er
from homeassistant.helpers.storage import Store
from homeassistant.helpers.typing import ConfigType
from homeassistant.util import dt as dt_util

from .calendar_index import CalendarIndex
from .recordings import camera_clips, list_url, onboard_status, playback_url

DOMAIN = "alarmdotcom_recordings"
CARD_URL = "/alarmdotcom_recordings/alarm-recordings-card.js"
LOGGER = logging.getLogger(__name__)
TELUS_API = "https://smarthome-security.telus.com/web/api/"
ALARMCOM_API = "https://www.alarm.com/web/api/"
CONFIG_SCHEMA = vol.Schema({DOMAIN: vol.Schema({})}, extra=vol.ALLOW_EXTRA)


def build_revision(root: Path) -> str:
    """Fingerprint all runtime source files and assets in this integration."""
    digest = sha256()
    for path in sorted(root.rglob("*")):
        if path.is_file() and path.suffix in {".py", ".js", ".json", ".css", ".html"}:
            digest.update(path.relative_to(root).as_posix().encode())
            digest.update(b"\0")
            digest.update(sha256(path.read_bytes()).digest())
    return digest.hexdigest()[:12]


async def async_setup(hass: HomeAssistant, config: ConfigType) -> bool:
    """Register shared endpoints and migrate legacy YAML to a config entry."""
    root = Path(__file__).parent
    hass.data[DOMAIN] = {"asset_revisions": set()}
    await hass.http.async_register_static_paths([
        StaticPathConfig(CARD_URL, str(root / "www" / "alarm-recordings-card.js"), False),
    ])
    websocket_api.async_register_command(hass, async_get_recordings)
    websocket_api.async_register_command(hass, async_get_cameras)
    if DOMAIN in config and not hass.config_entries.async_entries(DOMAIN):
        hass.async_create_task(hass.config_entries.flow.async_init(DOMAIN, context={"source": SOURCE_IMPORT}))
    return True


async def async_setup_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    """Load calendar state and register the panel for the current asset revision."""
    root = Path(__file__).parent
    runtime = hass.data[DOMAIN]
    store = Store(hass, 1, f"{DOMAIN}.calendar")
    index = CalendarIndex(store, await store.async_load() or {})
    revision = await hass.async_add_executor_job(build_revision, root)
    module_url = f"/alarmdotcom_recordings/alarm-recordings-card-{revision}.js"
    if revision not in runtime["asset_revisions"]:
        await hass.http.async_register_static_paths([
            StaticPathConfig(module_url, str(root / "www" / "alarm-recordings-card.js"), True),
        ])
        runtime["asset_revisions"].add(revision)
    legacy_api = getattr(sys.modules.get("_pyalarmdotcomajax.const"), "API_URL_BASE", None)
    default_provider = "telus" if legacy_api == TELUS_API else "alarmdotcom"
    providers = {
        entry.data.get("provider", default_provider)
        for entry in hass.config_entries.async_entries("alarmdotcom")
        if not entry.disabled_by
    }
    if providers == {"telus"}:
        panel_path, title = "telus-recordings", "TELUS Recordings"
    else:
        panel_path, title = "alarmdotcom-recordings", "Alarm.com Recordings"
    await panel_custom.async_register_panel(
        hass,
        frontend_url_path=panel_path,
        webcomponent_name=f"alarm-recordings-panel-{revision}",
        sidebar_title=title,
        sidebar_icon="mdi:video-box",
        module_url=module_url,
        config={"title": title},
    )
    runtime["panel_path"] = panel_path
    hass.data[f"{DOMAIN}_calendar"] = index
    return True


async def async_unload_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    """Remove the sidebar panel and preserve the calendar cache before reload."""
    panel_path = hass.data[DOMAIN].pop("panel_path")
    frontend.async_remove_panel(hass, panel_path)
    index = hass.data.pop(f"{DOMAIN}_calendar")
    async with index.lock:
        await index.store.async_save(index.data)
    return True


async def _read_json(bridge, url: str, accept):
    """Read via the loaded integration and repair its session on auth failure."""
    generation = bridge._login_generation
    async with bridge.create_request("get", url, accept, allow_redirects=False) as response:
        if response.status == 200:
            return await response.json()
        if response.status not in (401, 403):
            raise ValueError("Provider request failed")
    await bridge._repair_session(generation)
    async with bridge.create_request("get", url, accept, allow_redirects=False) as response:
        if response.status != 200:
            raise ValueError("Provider request failed after session repair")
        return await response.json()


@websocket_api.websocket_command({
    vol.Required("type"): "alarmdotcom_recordings/cameras",
})
@websocket_api.async_response
async def async_get_cameras(hass: HomeAssistant, connection: ActiveConnection, msg: dict) -> None:
    """List only Alarm.com camera entities this Home Assistant user can read."""
    if DOMAIN in hass.data and "panel_path" not in hass.data[DOMAIN]:
        connection.send_error(msg["id"], "not_loaded", "Recordings integration is unloaded")
        return
    registry = er.async_get(hass)
    cameras = []
    for entity_id, camera in hass.data.get("alarmdotcom_camera_entities", {}).items():
        if not connection.user.permissions.check_entity(entity_id, POLICY_READ):
            continue
        sensors = {}
        if (camera_entry := registry.async_get(entity_id)) and camera_entry.device_id:
            for entry in er.async_entries_for_device(registry, camera_entry.device_id):
                category = (entry.original_name or "").removesuffix(" detected").lower()
                if (
                    category in ("person", "vehicle", "animal", "package")
                    and entry.domain == "binary_sensor"
                    and entry.platform == "alarmdotcom"
                    and connection.user.permissions.check_entity(entry.entity_id, POLICY_READ)
                ):
                    sensors[category] = entry.entity_id
        cameras.append({"entity_id": entity_id, "name": camera.name or entity_id, "sensors": sensors})
    connection.send_result(msg["id"], cameras)


@websocket_api.websocket_command({
    vol.Required("type"): "alarmdotcom_recordings/clips",
    vol.Required("entity_id"): str,
    vol.Required("day"): vol.Match(r"^\d{4}-\d{2}-\d{2}$"),
    vol.Required("page"): vol.All(int, vol.Range(min=1, max=1000)),
    vol.Optional("clip_id"): vol.Match(r"^[0-9]{1,32}$"),
    vol.Optional("include_onboard_status"): bool,
    vol.Optional("calendar"): bool,
    vol.Optional("usage"): bool,
})
@websocket_api.async_response
async def async_get_recordings(hass: HomeAssistant, connection: ActiveConnection, msg: dict) -> None:
    """Read clip metadata or a short-lived playback URL for one camera."""
    if DOMAIN in hass.data and "panel_path" not in hass.data[DOMAIN]:
        connection.send_error(msg["id"], "not_loaded", "Recordings integration is unloaded")
        return
    entity_id = msg["entity_id"]
    if not entity_id.startswith("camera.") or not connection.user.permissions.check_entity(
        entity_id, POLICY_READ
    ):
        connection.send_error(msg["id"], "unauthorized", "Camera access denied")
        return
    camera = hass.data.get("alarmdotcom_camera_entities", {}).get(entity_id)
    if camera is None:
        connection.send_error(msg["id"], "not_found", "Alarm.com camera not found")
        return

    # Import only after the source integration has registered a camera. Its
    # compatibility shim initializes the vendored library on import.
    from _pyalarmdotcomajax.const import API_URL_BASE, ResponseTypes

    entry = hass.config_entries.async_get_entry(camera._entry_id)
    hub = getattr(getattr(entry, "runtime_data", None), "hub", None)
    if hub is None:
        connection.send_error(msg["id"], "not_found", "Camera account is unavailable")
        return

    bridge = hub.api
    api_url = getattr(bridge, "api_url", API_URL_BASE)
    if api_url not in (ALARMCOM_API, TELUS_API):
        connection.send_error(msg["id"], "unsupported_provider", "Camera provider is unavailable")
        return
    page = msg["page"]
    try:
        if msg.get("usage"):
            if not connection.user.is_admin:
                connection.send_error(msg["id"], "unauthorized", "Account usage requires administrator access")
                return
            system_id = str(bridge.active_system.id)
            if not system_id.isascii() or not system_id.isdecimal():
                raise ValueError("Invalid video system ID")
            async with asyncio.timeout(8):
                document = await _read_json(
                    bridge, f"{api_url}video/videoUsages/{system_id}", ResponseTypes.JSONAPI
                )
            attributes = document["data"]["attributes"]
            used, limit = attributes["uploadsThisMonth"], attributes["uploadQuota"]
            if type(used) is not int or type(limit) is not int or used < 0 or limit <= 0:
                raise ValueError("Invalid monthly video quota")
            connection.send_result(msg["id"], {"used": used, "limit": limit})
            return
        day = date.fromisoformat(msg["day"])
        zone = dt_util.get_time_zone(hass.config.time_zone) or dt_util.UTC
        if msg.get("calendar"):
            async def read_calendar_page(url: str):
                return await _read_json(bridge, url, ResponseTypes.JSONAPI)

            index = hass.data[f"{DOMAIN}_calendar"]
            days = await index.days(
                f"{entry.entry_id}:{camera._id}", api_url, camera._id, day, zone, read_calendar_page
            )
            connection.send_result(msg["id"], {"days": days})
            return
        async with asyncio.timeout(20):
            document = await _read_json(bridge, list_url(api_url, page, day, zone), ResponseTypes.JSONAPI)
            result = camera_clips(document, camera._id, page, timestamp_is_end=api_url == TELUS_API)
            if clip_id := msg.get("clip_id"):
                if not any(clip["id"] == clip_id for clip in result["clips"]):
                    connection.send_error(msg["id"], "clip_not_found", "Clip is no longer on this camera page")
                    return
                document = await _read_json(
                    bridge,
                    f"{api_url}video/videoEvents/{clip_id}/getClipPlaybackUrl",
                    ResponseTypes.JSON,
                )
                result = {"url": playback_url(document)}
    except Exception as exc:
        LOGGER.warning(
            "Saved recording %s failed (%s)",
            "playback lookup" if msg.get("clip_id") else "listing",
            type(exc).__name__,
        )
        connection.send_error(msg["id"], "recordings_unavailable", "Saved recordings unavailable")
        return
    if msg.get("include_onboard_status") and "clips" in result and api_url == TELUS_API:
        result["onboard_status"] = "unknown"
        try:
            async with asyncio.timeout(4):
                sd_cameras = await _read_json(
                    bridge, f"{api_url}video/devices/sdCardCameras", ResponseTypes.JSONAPI
                )
                result["onboard_status"] = onboard_status(sd_cameras, camera._id)
        except Exception as exc:
            LOGGER.debug("Onboard status unavailable (%s)", type(exc).__name__)
    connection.send_result(msg["id"], result)
