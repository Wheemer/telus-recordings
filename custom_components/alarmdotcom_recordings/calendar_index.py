"""Persistent month summaries for the recordings date picker."""

import asyncio
from datetime import date, datetime, timedelta, tzinfo
from time import time

from homeassistant.helpers.storage import Store

from .recordings import camera_clips, list_url


class CalendarIndex:
    """Store days with playable recordings, without storing clips or links."""

    def __init__(self, store: Store, data: dict) -> None:
        self.store = store
        self.data = data
        self.lock = asyncio.Lock()

    async def days(self, key, api_url, camera_id, day, zone, read_json):
        """Return a cached month or populate it through the provider."""
        start = day.replace(day=1)
        end = (start.replace(day=28) + timedelta(days=4)).replace(day=1)
        key = f"{key}:{zone}:{start}"
        cached = self.data.get(key)
        ttl = 300 if start == datetime.now(zone).date().replace(day=1) else 21600
        if cached and time() - cached["updated"] < ttl:
            return cached["days"]
        async with self.lock:
            cached = self.data.get(key)
            if cached and time() - cached["updated"] < ttl:
                return cached["days"]
            try:
                async with asyncio.timeout(40):
                    days = await self._fetch(api_url, camera_id, start, end, zone, read_json)
            except Exception:
                if cached:
                    return cached["days"]
                raise
            self.data[key] = {"updated": time(), "days": days}
            if len(self.data) > 120:
                del self.data[min(self.data, key=lambda item: self.data[item]["updated"])]
            self.store.async_delay_save(lambda: self.data, 5)
            return days

    @staticmethod
    async def _fetch(api_url, camera_id, start: date, end: date, zone: tzinfo, read_json):
        days = set()
        for page in range(1, 101):
            document = await read_json(list_url(api_url, page, start, zone, end_day=end))
            listing = camera_clips(document, camera_id, page)
            for clip in listing["clips"]:
                try:
                    timestamp = datetime.fromisoformat(clip["timestamp"])
                except (TypeError, ValueError):
                    continue
                if timestamp.tzinfo is None:
                    continue
                local_day = timestamp.astimezone(zone).date()
                if start <= local_day < end:
                    days.add(local_day.isoformat())
            if not listing["has_more"]:
                return sorted(days)
        raise ValueError("Recording calendar exceeded the provider page limit")
