"""Configure the recordings panel using the existing security integration."""

from homeassistant import config_entries

from . import DOMAIN


class RecordingsConfigFlow(config_entries.ConfigFlow, domain=DOMAIN):
    """Set up a single recordings panel for this Home Assistant instance."""

    VERSION = 1

    async def async_step_user(self, user_input=None):
        if self._async_current_entries():
            return self.async_abort(reason="single_instance_allowed")
        return self.async_create_entry(title="TELUS Recordings", data={})

    async def async_step_import(self, user_input):
        return await self.async_step_user(user_input)
