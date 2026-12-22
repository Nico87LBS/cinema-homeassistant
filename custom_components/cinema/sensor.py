"""Capteurs de Cinema."""

from __future__ import annotations

from collections.abc import Callable
from dataclasses import dataclass
from datetime import datetime
from typing import override

from homeassistant.components.sensor import (
    SensorDeviceClass,
    SensorEntity,
    SensorEntityDescription,
    SensorStateClass,
)
from homeassistant.const import PERCENTAGE, EntityCategory
from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers.entity_platform import AddConfigEntryEntitiesCallback

from .coordinator import CinemaConfigEntry, CinemaCoordinator
from .entity import CinemaEntity
from .models import CinemaData

PARALLEL_UPDATES = 0


@dataclass(frozen=True, kw_only=True)
class CinemaSensorDescription(SensorEntityDescription):
    """Capteur et sa valeur dans le résumé."""

    value: Callable[[CinemaData], int | datetime | None]


def _count(key: str, value: Callable[[CinemaData], int], *, enabled: bool = True) -> CinemaSensorDescription:
    return CinemaSensorDescription(
        key=key,
        translation_key=key,
        state_class=SensorStateClass.MEASUREMENT,
        entity_registry_enabled_default=enabled,
        value=value,
    )


SENSORS = (
    _count("actions", lambda d: d.actions),
    _count("proposals", lambda d: d.proposals),
    _count("improvements", lambda d: d.improvements),
    _count("damaged", lambda d: d.damaged),
    _count("downloads", lambda d: d.downloads),
    _count("downloads_active", lambda d: d.downloads_active, enabled=False),
    _count("downloads_blocked", lambda d: d.downloads_blocked),
    _count("movies", lambda d: d.movies),
    _count("series", lambda d: d.series),
    _count("files", lambda d: d.files, enabled=False),
    _count("files_4k", lambda d: d.files_4k, enabled=False),
    CinemaSensorDescription(
        key="last_audit",
        translation_key="last_audit",
        device_class=SensorDeviceClass.TIMESTAMP,
        entity_category=EntityCategory.DIAGNOSTIC,
        value=lambda d: d.audit_at,
    ),
)


async def async_setup_entry(
    hass: HomeAssistant, entry: CinemaConfigEntry, async_add_entities: AddConfigEntryEntitiesCallback
) -> None:
    """Crée les capteurs fixes, puis un capteur par disque au fur et à mesure."""
    coordinator = entry.runtime_data
    async_add_entities(CinemaSensor(coordinator, d) for d in SENSORS)
    known: set[str] = set()

    @callback
    def add_disks() -> None:
        new = set(coordinator.data.disks) - known
        known.update(new)
        async_add_entities(CinemaDiskSensor(coordinator, name) for name in sorted(new))

    add_disks()
    entry.async_on_unload(coordinator.async_add_listener(add_disks))


class CinemaSensor(CinemaEntity, SensorEntity):
    """Valeur du résumé."""

    entity_description: CinemaSensorDescription

    def __init__(self, coordinator: CinemaCoordinator, description: CinemaSensorDescription) -> None:
        """Associe la description."""
        super().__init__(coordinator, description.key)
        self.entity_description = description

    @property
    @override
    def native_value(self) -> int | datetime | None:
        return self.entity_description.value(self.coordinator.data)


class CinemaDiskSensor(CinemaEntity, SensorEntity):
    """Occupation d'un disque de médias."""

    _attr_translation_key = "disk"
    _attr_native_unit_of_measurement = PERCENTAGE
    _attr_state_class = SensorStateClass.MEASUREMENT
    _attr_entity_category = EntityCategory.DIAGNOSTIC
    _attr_suggested_display_precision = 0

    def __init__(self, coordinator: CinemaCoordinator, disk: str) -> None:
        """Un capteur par point de montage."""
        super().__init__(coordinator, f"disk_{disk}")
        self._disk = disk
        self._attr_translation_placeholders = {"disk": disk}

    @property
    @override
    def available(self) -> bool:
        # Un disque non monté n'a pas d'occupation connue : ni zéro, ni l'ancienne valeur.
        return super().available and self.coordinator.data.disks.get(self._disk) is not None

    @property
    @override
    def native_value(self) -> float | None:
        return self.coordinator.data.disks.get(self._disk)
