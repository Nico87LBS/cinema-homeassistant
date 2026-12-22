"""Base commune des entités Cinema."""

from __future__ import annotations

from homeassistant.helpers.device_registry import DeviceEntryType, DeviceInfo
from homeassistant.helpers.update_coordinator import CoordinatorEntity

from .const import DOMAIN
from .coordinator import CinemaCoordinator


class CinemaEntity(CoordinatorEntity[CinemaCoordinator]):
    """Entité rattachée au service Cinema."""

    _attr_has_entity_name = True

    def __init__(self, coordinator: CinemaCoordinator, key: str) -> None:
        """Identifiant fondé sur l'installation, pas sur son adresse."""
        super().__init__(coordinator)
        data = coordinator.data
        self._attr_unique_id = f"{data.instance}_{key}"
        self._attr_device_info = DeviceInfo(
            identifiers={(DOMAIN, data.instance)},
            entry_type=DeviceEntryType.SERVICE,
            name="Cinema",
            manufacturer="Cinema",
            model=data.name,
            sw_version=data.version,
            configuration_url="homeassistant://cinema",
        )
