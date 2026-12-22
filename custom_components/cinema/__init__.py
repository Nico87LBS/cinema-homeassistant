"""Cinema dans Home Assistant : panneau, entités, actions et réparations."""

from __future__ import annotations

from homeassistant.const import CONF_TOKEN, CONF_URL, Platform
from homeassistant.core import Event, HomeAssistant, callback
from homeassistant.exceptions import HomeAssistantError
from homeassistant.helpers import config_validation as cv
from homeassistant.helpers.aiohttp_client import async_get_clientsession
from homeassistant.helpers.device_registry import DeviceEntry
from homeassistant.helpers.typing import ConfigType

from .api import CinemaClient
from .const import DOMAIN, LOGGER, NOTIFICATION_EVENT, NOTIFICATION_PREFIX
from .coordinator import CinemaConfigEntry, CinemaCoordinator
from .helpers import async_write
from .panel import async_hide, async_register_files, async_show
from .repairs import async_clear_issues
from .services import async_setup_services

CONFIG_SCHEMA = cv.config_entry_only_config_schema(DOMAIN)
PLATFORMS = [Platform.BINARY_SENSOR, Platform.BUTTON, Platform.SENSOR, Platform.SWITCH]


async def async_setup(hass: HomeAssistant, config: ConfigType) -> bool:
    """Actions, fichiers et commande WebSocket : une fois par démarrage."""
    async_setup_services(hass)
    await async_register_files(hass)
    return True


async def async_setup_entry(hass: HomeAssistant, entry: CinemaConfigEntry) -> bool:
    """Première lecture, entités, panneau, boutons des notifications."""
    client = CinemaClient(async_get_clientsession(hass), entry.data[CONF_URL], entry.data[CONF_TOKEN])
    coordinator = CinemaCoordinator(hass, entry, client)
    await coordinator.async_config_entry_first_refresh()
    entry.runtime_data = coordinator
    await hass.config_entries.async_forward_entry_setups(entry, PLATFORMS)
    await async_show(hass, entry)

    @callback
    def is_ours(event_data: dict[str, object]) -> bool:
        return str(event_data.get("action") or "").startswith(NOTIFICATION_PREFIX)

    async def decide(event: Event[dict[str, object]]) -> None:
        try:
            await async_write(coordinator, "POST", "/propositions/decision", {"action": event.data["action"]})
        except HomeAssistantError as err:
            LOGGER.warning("Décision depuis une notification non appliquée : %s", err)

    entry.async_on_unload(hass.bus.async_listen(NOTIFICATION_EVENT, decide, event_filter=is_ours))
    return True


async def async_unload_entry(hass: HomeAssistant, entry: CinemaConfigEntry) -> bool:
    """Retire les entités, le panneau et les réparations."""
    if unloaded := await hass.config_entries.async_unload_platforms(entry, PLATFORMS):
        async_hide(hass)
        async_clear_issues(hass)
    return unloaded


async def async_remove_config_entry_device(hass: HomeAssistant, entry: CinemaConfigEntry, device: DeviceEntry) -> bool:
    """Un ancien appareil peut être supprimé ; celui de l'installation actuelle, non."""
    return (DOMAIN, entry.runtime_data.data.instance) not in device.identifiers
