"""Écritures vers Cinema : une erreur devient un message traduit."""

from __future__ import annotations

from collections.abc import Mapping
from typing import Any

from homeassistant.exceptions import HomeAssistantError

from .api import CinemaAuthError, CinemaError
from .const import DOMAIN
from .coordinator import CinemaCoordinator


async def async_write(
    coordinator: CinemaCoordinator, method: str, path: str, body: Mapping[str, Any] | None = None
) -> dict[str, Any]:
    """Envoie une action puis relit l'état."""
    try:
        result = await coordinator.client.request(method, path, body or {})
    except CinemaAuthError as err:
        coordinator.config_entry.async_start_reauth(coordinator.hass)
        raise HomeAssistantError(translation_domain=DOMAIN, translation_key="auth_failed") from err
    except CinemaError as err:
        raise HomeAssistantError(
            translation_domain=DOMAIN, translation_key="action_failed", translation_placeholders={"error": str(err)}
        ) from err
    await coordinator.async_request_refresh()
    return result
