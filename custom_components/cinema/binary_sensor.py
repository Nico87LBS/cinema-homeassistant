"""Capteurs binaires de Cinema : problème à traiter, connexion des services."""

from __future__ import annotations

from typing import override

from homeassistant.components.binary_sensor import BinarySensorDeviceClass, BinarySensorEntity
from homeassistant.const import EntityCategory
from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers.entity_platform import AddConfigEntryEntitiesCallback

from .coordinator import CinemaConfigEntry, CinemaCoordinator
from .entity import CinemaEntity

PARALLEL_UPDATES = 0


async def async_setup_entry(
    hass: HomeAssistant, entry: CinemaConfigEntry, async_add_entities: AddConfigEntryEntitiesCallback
) -> None:
    """Crée le capteur de problème, puis un capteur par service au fur et à mesure."""
    coordinator = entry.runtime_data
    async_add_entities([CinemaProblem(coordinator)])
    known: set[str] = set()

    @callback
    def add_services() -> None:
        new = set(coordinator.data.services) - known
        known.update(new)
        async_add_entities(CinemaServiceSensor(coordinator, name) for name in sorted(new))

    add_services()
    entry.async_on_unload(coordinator.async_add_listener(add_services))


class CinemaProblem(CinemaEntity, BinarySensorEntity):
    """Au moins un point demande une réparation ou une vérification."""

    _attr_translation_key = "problem"
    _attr_device_class = BinarySensorDeviceClass.PROBLEM

    def __init__(self, coordinator: CinemaCoordinator) -> None:
        """Identifiant fixe."""
        super().__init__(coordinator, "problem")

    @property
    @override
    def is_on(self) -> bool:
        return self.coordinator.data.problems > 0


class CinemaServiceSensor(CinemaEntity, BinarySensorEntity):
    """Connexion de Cinema à un service externe."""

    _attr_translation_key = "service"
    _attr_device_class = BinarySensorDeviceClass.CONNECTIVITY
    _attr_entity_category = EntityCategory.DIAGNOSTIC

    def __init__(self, coordinator: CinemaCoordinator, service: str) -> None:
        """Un capteur par service activé dans Cinema."""
        super().__init__(coordinator, f"service_{service}")
        self._service = service
        self._attr_translation_placeholders = {"service": service.replace("_", " ").title()}

    @property
    @override
    def available(self) -> bool:
        return super().available and self._service in self.coordinator.data.services

    @property
    @override
    def is_on(self) -> bool:
        return self.coordinator.data.services[self._service].connected
