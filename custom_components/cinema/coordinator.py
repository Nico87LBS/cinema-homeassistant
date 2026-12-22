"""Lecture périodique de Cinema, commune à toutes les entités."""

from __future__ import annotations

from typing import override

from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant
from homeassistant.exceptions import ConfigEntryAuthFailed, ConfigEntryError
from homeassistant.helpers.update_coordinator import DataUpdateCoordinator, UpdateFailed

from .api import CinemaAuthError, CinemaClient, CinemaError
from .const import API_VERSION, DOMAIN, LOGGER, SCAN_INTERVAL
from .models import CinemaData
from .repairs import async_update_issues

type CinemaConfigEntry = ConfigEntry[CinemaCoordinator]


class CinemaCoordinator(DataUpdateCoordinator[CinemaData]):
    """Résumé de Cinema, relu toutes les trente secondes."""

    config_entry: CinemaConfigEntry

    def __init__(self, hass: HomeAssistant, entry: CinemaConfigEntry, client: CinemaClient) -> None:
        """Prépare la lecture ; les entités ne sont prévenues que d'un vrai changement."""
        super().__init__(
            hass,
            LOGGER,
            config_entry=entry,
            name=DOMAIN,
            update_interval=SCAN_INTERVAL,
            always_update=False,
        )
        self.client = client

    @override
    async def _async_update_data(self) -> CinemaData:
        try:
            raw = await self.client.summary()
        except CinemaAuthError as err:
            raise ConfigEntryAuthFailed(translation_domain=DOMAIN, translation_key="auth_failed") from err
        except CinemaError as err:
            raise UpdateFailed(
                translation_domain=DOMAIN, translation_key="unreachable", translation_placeholders={"error": str(err)}
            ) from err
        try:
            data = CinemaData.from_api(raw)
        except (KeyError, TypeError, ValueError) as err:
            raise UpdateFailed(
                translation_domain=DOMAIN, translation_key="unreachable", translation_placeholders={"error": repr(err)}
            ) from err
        if data.api_version != API_VERSION:
            raise ConfigEntryError(
                translation_domain=DOMAIN,
                translation_key="unsupported_version",
                translation_placeholders={"version": data.version},
            )
        async_update_issues(self.hass, data)
        return data
