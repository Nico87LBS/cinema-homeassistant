"""Diagnostic téléchargeable, sans secret ni adresse."""

from __future__ import annotations

from dataclasses import asdict
from typing import Any

from homeassistant.components.diagnostics import async_redact_data
from homeassistant.const import CONF_TOKEN, CONF_URL
from homeassistant.core import HomeAssistant

from .coordinator import CinemaConfigEntry


async def async_get_config_entry_diagnostics(hass: HomeAssistant, entry: CinemaConfigEntry) -> dict[str, Any]:
    """Options, état de la dernière lecture et données utilisées par les entités."""
    coordinator = entry.runtime_data
    return {
        "entry": async_redact_data(dict(entry.data), {CONF_TOKEN, CONF_URL}),
        "options": dict(entry.options),
        "last_update_success": coordinator.last_update_success,
        "data": async_redact_data(asdict(coordinator.data), {"instance", "name"}),
    }
