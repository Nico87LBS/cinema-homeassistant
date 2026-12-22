"""Interrupteurs de Cinema : paliers d'améliorations automatiques."""

from __future__ import annotations

from typing import Any, override

from homeassistant.components.switch import SwitchEntity
from homeassistant.const import EntityCategory
from homeassistant.core import HomeAssistant
from homeassistant.helpers.entity_platform import AddConfigEntryEntitiesCallback

from .coordinator import CinemaConfigEntry, CinemaCoordinator
from .entity import CinemaEntity
from .helpers import async_write

PARALLEL_UPDATES = 1
TIERS = {"pistes": "auto_tracks", "sous_titres": "auto_subtitles", "recherches": "auto_searches"}


async def async_setup_entry(
    hass: HomeAssistant, entry: CinemaConfigEntry, async_add_entities: AddConfigEntryEntitiesCallback
) -> None:
    """Un interrupteur par palier ; aucun si Cinema est en lecture seule."""
    coordinator = entry.runtime_data
    if not coordinator.data.read_only:
        async_add_entities(CinemaTierSwitch(coordinator, k) for k in TIERS if k in coordinator.data.tiers)


class CinemaTierSwitch(CinemaEntity, SwitchEntity):
    """Autorise Cinema à traiter seul un palier, dans les limites de sa configuration."""

    _attr_entity_category = EntityCategory.CONFIG

    def __init__(self, coordinator: CinemaCoordinator, tier: str) -> None:
        """Palier de Cinema (pistes, sous-titres, recherches)."""
        super().__init__(coordinator, f"tier_{tier}")
        self._tier = tier
        self._attr_translation_key = TIERS[tier]

    @property
    @override
    def is_on(self) -> bool:
        return self.coordinator.data.tiers[self._tier].active

    async def _set(self, active: bool) -> None:
        await async_write(self.coordinator, "POST", "/ameliorations/paliers", {"palier": self._tier, "actif": active})

    @override
    async def async_turn_on(self, **kwargs: Any) -> None:
        await self._set(True)

    @override
    async def async_turn_off(self, **kwargs: Any) -> None:
        await self._set(False)
