"""Bouton de Cinema : analyser la médiathèque."""

from __future__ import annotations

from typing import override

from homeassistant.components.button import ButtonEntity
from homeassistant.core import HomeAssistant
from homeassistant.helpers.entity_platform import AddConfigEntryEntitiesCallback

from .coordinator import CinemaConfigEntry
from .entity import CinemaEntity
from .helpers import async_write

PARALLEL_UPDATES = 1


async def async_setup_entry(
    hass: HomeAssistant, entry: CinemaConfigEntry, async_add_entities: AddConfigEntryEntitiesCallback
) -> None:
    """Crée le bouton, sauf si Cinema est en lecture seule."""
    if not entry.runtime_data.data.read_only:
        async_add_entities([CinemaAuditButton(entry.runtime_data, "audit")])


class CinemaAuditButton(CinemaEntity, ButtonEntity):
    """Relit les fichiers nouveaux ou modifiés."""

    _attr_translation_key = "audit"

    @override
    async def async_press(self) -> None:
        await async_write(self.coordinator, "POST", "/audit")
