"""Actions de Cinema, utilisables dans les automatisations et les scripts."""

from __future__ import annotations

from enum import StrEnum
from typing import Any

from homeassistant.config_entries import ConfigEntryState
from homeassistant.core import HomeAssistant, ServiceCall, ServiceResponse, SupportsResponse, callback
from homeassistant.exceptions import HomeAssistantError, ServiceValidationError
from homeassistant.helpers import config_validation as cv
import probatio as vol

from .api import CinemaError
from .const import DOMAIN
from .coordinator import CinemaConfigEntry, CinemaCoordinator
from .helpers import async_write


class Decision(StrEnum):
    """Décisions possibles sur une nouveauté."""

    ADULTS = "adults"
    CHILDREN = "children"
    REFUSE = "refuse"
    POSTPONE = "postpone"


VERBS = {
    Decision.ADULTS: "adulte",
    Decision.CHILDREN: "enfant",
    Decision.REFUSE: "refuser",
    Decision.POSTPONE: "reporter",
}
MEDIA = {"movie": "radarr", "series": "sonarr"}
AUDIENCES = {"everyone": "tous", "children": "enfants", "adults": "adultes"}
PROPOSAL_KEYS = {
    "id": "id",
    "titre": "title",
    "annee": "year",
    "type": "type",
    "note": "rating",
    "genres": "genres",
    "synopsis": "overview",
    "affiche": "poster",
    "listes": "sources",
}


def _coordinator(hass: HomeAssistant) -> CinemaCoordinator:
    entries: list[CinemaConfigEntry] = hass.config_entries.async_entries(DOMAIN)
    if not entries or entries[0].state is not ConfigEntryState.LOADED:
        raise ServiceValidationError(translation_domain=DOMAIN, translation_key="not_loaded")
    return entries[0].runtime_data


async def _proposals(coordinator: CinemaCoordinator) -> list[dict[str, Any]]:
    try:
        return await coordinator.client.proposals()
    except CinemaError as err:
        raise HomeAssistantError(
            translation_domain=DOMAIN, translation_key="action_failed", translation_placeholders={"error": str(err)}
        ) from err


async def _get_proposals(call: ServiceCall) -> ServiceResponse:
    rows = await _proposals(_coordinator(call.hass))
    return {"proposals": [{new: r.get(old) for old, new in PROPOSAL_KEYS.items()} for r in rows]}


async def _decide(call: ServiceCall) -> None:
    coordinator = _coordinator(call.hass)
    wanted = call.data["proposal_id"]
    found = next((p for p in await _proposals(coordinator) if p["id"] == wanted), None)
    if found is None:
        raise ServiceValidationError(
            translation_domain=DOMAIN, translation_key="unknown_proposal", translation_placeholders={"id": str(wanted)}
        )
    body = {"action": VERBS[call.data["decision"]], "id": wanted, "jeton": found["jeton"]}
    result = await async_write(coordinator, "POST", "/propositions/decision", body)
    if not result["appliques"]:
        raise HomeAssistantError(
            translation_domain=DOMAIN,
            translation_key="action_failed",
            translation_placeholders={"error": str(result["resultats"][0]["message"])},
        )


async def _add_title(call: ServiceCall) -> None:
    body = {
        "app": MEDIA[call.data["media_type"]],
        "tmdb": call.data["tmdb_id"],
        "public": AUDIENCES[call.data["audience"]],
    }
    await async_write(_coordinator(call.hass), "POST", "/decouverte/ajouter", body)


async def _refresh_list(call: ServiceCall) -> None:
    await async_write(_coordinator(call.hass), "POST", f"/listes/{call.data['list_id']}/actualiser")


@callback
def async_setup_services(hass: HomeAssistant) -> None:
    """Déclare les actions, disponibles même si Cinema est injoignable."""
    positive = vol.All(vol.Coerce(int), vol.Range(min=1))
    hass.services.async_register(
        DOMAIN, "get_proposals", _get_proposals, vol.Schema({}), supports_response=SupportsResponse.ONLY
    )
    hass.services.async_register(
        DOMAIN,
        "decide_proposal",
        _decide,
        vol.Schema({vol.Required("proposal_id"): positive, vol.Required("decision"): vol.Coerce(Decision)}),
    )
    hass.services.async_register(
        DOMAIN,
        "add_title",
        _add_title,
        vol.Schema(
            {
                vol.Required("media_type"): vol.In(MEDIA),
                vol.Required("tmdb_id"): positive,
                vol.Optional("audience", default="everyone"): vol.In(AUDIENCES),
            }
        ),
    )
    hass.services.async_register(
        DOMAIN, "refresh_list", _refresh_list, vol.Schema({vol.Required("list_id"): cv.positive_int})
    )
