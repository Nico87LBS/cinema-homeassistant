"""Chargement, entités, mise à jour, indisponibilité, actions, notifications, réparations, diagnostic."""

from __future__ import annotations

from datetime import timedelta
import json
from pathlib import Path
from typing import Any

import aiohttp
from freezegun.api import FrozenDateTimeFactory
from homeassistant.config_entries import SOURCE_REAUTH, ConfigEntryState
from homeassistant.const import STATE_UNAVAILABLE
from homeassistant.core import HomeAssistant
from homeassistant.data_entry_flow import FlowResultType
from homeassistant.exceptions import HomeAssistantError, ServiceValidationError
from homeassistant.helpers import device_registry as dr, entity_registry as er, issue_registry as ir
import pytest
from pytest_homeassistant_custom_component.common import MockConfigEntry, async_fire_time_changed
from pytest_homeassistant_custom_component.test_util.aiohttp import AiohttpClientMocker

from custom_components.cinema import async_remove_config_entry_device
from custom_components.cinema.const import DOMAIN
from custom_components.cinema.diagnostics import async_get_config_entry_diagnostics
from custom_components.cinema.repairs import DEAD, async_create_fix_flow

from .conftest import API, INSTANCE, SUMMARY, TOKEN, URL, replace


def _id(hass: HomeAssistant, platform: str, key: str) -> str:
    found = er.async_get(hass).async_get_entity_id(platform, DOMAIN, f"{INSTANCE}_{key}")
    assert found, key
    return found


def _state(hass: HomeAssistant, platform: str, key: str) -> str:
    state = hass.states.get(_id(hass, platform, key))
    assert state, key
    return state.state


async def _tick(hass: HomeAssistant, freezer: FrozenDateTimeFactory) -> None:
    freezer.tick(timedelta(seconds=31))
    async_fire_time_changed(hass)
    await hass.async_block_till_done(wait_background_tasks=True)


async def test_entites(hass: HomeAssistant, loaded: MockConfigEntry) -> None:
    values = {
        "actions": "2", "proposals": "4", "improvements": "21", "damaged": "3", "downloads": "6",
        "downloads_blocked": "1", "movies": "120", "series": "14", "last_audit": "2026-12-08T22:48:24+00:00",
        "disk_/mnt/films": "71",
    }  # fmt: skip
    assert {k: _state(hass, "sensor", k) for k in values} == values
    assert _state(hass, "binary_sensor", "problem") == "on"
    assert _state(hass, "binary_sensor", "service_radarr") == "on"
    assert _state(hass, "binary_sensor", "service_sonarr") == "off"
    assert _state(hass, "switch", "tier_pistes") == "on"
    registry = er.async_get(hass)
    for key in ("files", "files_4k", "downloads_active"):
        disabled = registry.async_get(_id(hass, "sensor", key))
        assert disabled
        assert disabled.disabled_by is er.RegistryEntryDisabler.INTEGRATION
    device = dr.async_get(hass).async_get_device_by_identifier((DOMAIN, INSTANCE), loaded.entry_id)
    assert device
    assert device.sw_version == "2.0.0"
    assert not await async_remove_config_entry_device(hass, loaded, device)


async def test_nouveau_disque_puis_demonte(
    hass: HomeAssistant, loaded: MockConfigEntry, summary: dict[str, Any], cinema: AiohttpClientMocker,
    freezer: FrozenDateTimeFactory,
) -> None:  # fmt: skip
    summary["stockage"] = {"/mnt/films": {"etat": "non monté"}, "/mnt/neuf": {"occupation": 5}}
    summary["services"].append({"nom": "bazarr", "ok": True, "version": "1"})
    replace(cinema, "get", "/resume", json=summary)
    await _tick(hass, freezer)
    assert _state(hass, "sensor", "disk_/mnt/films") == STATE_UNAVAILABLE
    assert _state(hass, "sensor", "disk_/mnt/neuf") == "5"
    assert _state(hass, "binary_sensor", "service_bazarr") == "on"


async def test_panne_annoncee_une_fois_puis_reprise(
    hass: HomeAssistant, loaded: MockConfigEntry, cinema: AiohttpClientMocker, freezer: FrozenDateTimeFactory,
    caplog: pytest.LogCaptureFixture,
) -> None:  # fmt: skip
    replace(cinema, "get", "/resume", exc=aiohttp.ClientError())
    for _ in range(3):
        await _tick(hass, freezer)
    assert _state(hass, "sensor", "movies") == STATE_UNAVAILABLE
    assert sum("Error fetching" in r.message for r in caplog.records) == 1
    replace(cinema, "get", "/resume", json=SUMMARY)
    await _tick(hass, freezer)
    assert _state(hass, "sensor", "movies") == "120"


@pytest.mark.parametrize(
    ("answer", "state"),
    [
        ({"exc": aiohttp.ClientError()}, ConfigEntryState.SETUP_RETRY),
        ({"json": {"version": "2"}}, ConfigEntryState.SETUP_RETRY),
        ({"status": 401, "json": {}}, ConfigEntryState.SETUP_ERROR),
        ({"json": {**SUMMARY, "api": 9}}, ConfigEntryState.SETUP_ERROR),
    ],
)
async def test_demarrage_impossible(
    hass: HomeAssistant, entry: MockConfigEntry, aioclient_mock: AiohttpClientMocker, answer: dict[str, Any],
    state: ConfigEntryState,
) -> None:  # fmt: skip
    replace(aioclient_mock, "get", "/resume", **answer)
    await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    assert entry.state is state
    asked = [f["context"]["source"] for f in hass.config_entries.flow.async_progress()]
    assert asked == ([SOURCE_REAUTH] if answer.get("status") == 401 else [])
    with pytest.raises(ServiceValidationError):
        await hass.services.async_call(DOMAIN, "refresh_list", {"list_id": 1}, blocking=True)


async def test_dechargement(hass: HomeAssistant, loaded: MockConfigEntry) -> None:
    assert await hass.config_entries.async_unload(loaded.entry_id)
    await hass.async_block_till_done()
    assert loaded.state is ConfigEntryState.NOT_LOADED
    assert "cinema" not in hass.data["frontend_panels"]


async def test_lecture_seule(
    hass: HomeAssistant, entry: MockConfigEntry, summary: dict[str, Any], cinema: AiohttpClientMocker
) -> None:
    replace(cinema, "get", "/resume", json={**summary, "lecture_seule": True})
    await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    assert not hass.states.async_all("switch")
    assert not hass.states.async_all("button")


def _sent(mock: AiohttpClientMocker, path: str) -> list[Any]:
    return [c[2] for c in mock.mock_calls if c[0] != "GET" and str(c[1]) == API + path]


async def test_interrupteur_et_bouton(
    hass: HomeAssistant, loaded: MockConfigEntry, cinema: AiohttpClientMocker
) -> None:
    cinema.post(f"{API}/ameliorations/paliers", json={"paliers": []})
    cinema.post(f"{API}/audit", status=202, json={"operation": {}})
    target = {"entity_id": _id(hass, "switch", "tier_sous_titres")}
    for service in ("turn_on", "turn_off"):
        await hass.services.async_call("switch", service, target, blocking=True)
    assert _sent(cinema, "/ameliorations/paliers") == [
        {"palier": "sous_titres", "actif": True}, {"palier": "sous_titres", "actif": False}
    ]  # fmt: skip
    await hass.services.async_call("button", "press", {"entity_id": _id(hass, "button", "audit")}, blocking=True)
    assert _sent(cinema, "/audit") == [{}]


async def test_action_refusee(hass: HomeAssistant, loaded: MockConfigEntry, cinema: AiohttpClientMocker) -> None:
    replace(cinema, "post", "/audit", status=423, json={"erreur": "audit en cours"})
    button = {"entity_id": _id(hass, "button", "audit")}
    with pytest.raises(HomeAssistantError, match="audit en cours"):
        await hass.services.async_call("button", "press", button, blocking=True)
    replace(cinema, "post", "/audit", status=401, json={})
    with pytest.raises(HomeAssistantError):
        await hass.services.async_call("button", "press", button, blocking=True)
    assert [f["context"]["source"] for f in hass.config_entries.flow.async_progress()] == [SOURCE_REAUTH]


async def test_services(hass: HomeAssistant, loaded: MockConfigEntry, cinema: AiohttpClientMocker) -> None:
    def page(number: int, ident: int) -> dict[str, Any]:
        return {"elements": [{"id": ident, "jeton": f"j{ident}", "titre": f"T{ident}", "annee": 2024}], "pages": 2}

    cinema.get(f"{API}/propositions?taille=100&page=1", json=page(1, 11))
    cinema.get(f"{API}/propositions?taille=100&page=2", json=page(2, 12))
    found = await hass.services.async_call(DOMAIN, "get_proposals", {}, blocking=True, return_response=True)
    assert [(p["id"], p["title"], p["year"]) for p in found["proposals"]] == [(11, "T11", 2024), (12, "T12", 2024)]
    assert "j11" not in json.dumps(found)

    cinema.post(f"{API}/propositions/decision", json={"appliques": 1, "resultats": [{"message": "ok"}]})
    await hass.services.async_call(
        DOMAIN, "decide_proposal", {"proposal_id": 12, "decision": "children"}, blocking=True
    )
    assert _sent(cinema, "/propositions/decision") == [{"action": "enfant", "id": 12, "jeton": "j12"}]
    with pytest.raises(ServiceValidationError):
        await hass.services.async_call(
            DOMAIN, "decide_proposal", {"proposal_id": 99, "decision": "refuse"}, blocking=True
        )

    cinema.post(f"{API}/decouverte/ajouter", json={"message": "ok"})
    await hass.services.async_call(DOMAIN, "add_title", {"media_type": "movie", "tmdb_id": 550}, blocking=True)
    assert _sent(cinema, "/decouverte/ajouter") == [{"app": "radarr", "tmdb": 550, "public": "tous"}]
    cinema.post(f"{API}/listes/3/actualiser", status=202, json={"operation": {}})
    await hass.services.async_call(DOMAIN, "refresh_list", {"list_id": 3}, blocking=True)
    assert _sent(cinema, "/listes/3/actualiser") == [{}]


async def test_decision_non_appliquee(
    hass: HomeAssistant, loaded: MockConfigEntry, cinema: AiohttpClientMocker
) -> None:
    cinema.get(f"{API}/propositions?taille=100&page=1", json={"elements": [{"id": 1, "jeton": "j"}], "pages": 1})
    cinema.post(f"{API}/propositions/decision", json={"appliques": 0, "resultats": [{"message": "déjà traité"}]})
    call = {"proposal_id": 1, "decision": "adults"}
    with pytest.raises(HomeAssistantError, match="déjà traité"):
        await hass.services.async_call(DOMAIN, "decide_proposal", call, blocking=True)
    replace(cinema, "get", "/propositions?taille=100&page=1", status=500, json={"erreur": "panne"})
    with pytest.raises(HomeAssistantError, match="panne"):
        await hass.services.async_call(DOMAIN, "get_proposals", {}, blocking=True, return_response=True)


async def test_boutons_de_notification(
    hass: HomeAssistant, loaded: MockConfigEntry, cinema: AiohttpClientMocker, caplog: pytest.LogCaptureFixture
) -> None:
    cinema.post(f"{API}/propositions/decision", json={"appliques": 1, "resultats": []})
    hass.bus.async_fire("mobile_app_notification_action", {"action": "AUTRE"})
    hass.bus.async_fire("mobile_app_notification_action", {"action": "CINEMA_SEL_ACCEPTER_1_abc"})
    await hass.async_block_till_done()
    assert _sent(cinema, "/propositions/decision") == [{"action": "CINEMA_SEL_ACCEPTER_1_abc"}]
    replace(cinema, "post", "/propositions/decision", status=422, json={"erreur": "illisible"})
    hass.bus.async_fire("mobile_app_notification_action", {"action": "CINEMA_SEL_X"})
    await hass.async_block_till_done()
    assert "non appliquée" in caplog.text


async def test_reparations(
    hass: HomeAssistant, entry: MockConfigEntry, summary: dict[str, Any], cinema: AiohttpClientMocker,
    freezer: FrozenDateTimeFactory,
) -> None:  # fmt: skip
    registry = er.async_get(hass)
    for entity_id in DEAD:
        domain, name = entity_id.split(".")
        registry.async_get_or_create(domain, domain, name, suggested_object_id=name)
    # Une entité encore fournie n'est jamais retirée.
    hass.states.async_set("script.cinema_selection_decider", "off")
    hass.services.async_register("rest_command", "cinema_selection_action", lambda call: None)
    summary["audit"]["alerte"] = True
    summary["decouverte"]["en_erreur"] = ["Tendances"]
    replace(cinema, "get", "/resume", json=summary)
    cinema.post(f"{API}/audit", status=202, json={"operation": {}})
    await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()

    issues = ir.async_get(hass)
    keys = {"dead_entities", "legacy_package", "audit_late", "list_failed"}
    assert {k for d, k in issues.issues if d == DOMAIN} == keys

    flow = await async_create_fix_flow(hass, "dead_entities", None)
    flow.hass, flow.handler, flow.issue_id = hass, DOMAIN, "dead_entities"
    assert (await flow.async_step_init())["type"] is FlowResultType.FORM
    assert (await flow.async_step_confirm({}))["type"] is FlowResultType.CREATE_ENTRY
    assert [e for e in DEAD if registry.async_get(e)] == ["script.cinema_selection_decider"]

    flow = await async_create_fix_flow(hass, "audit_late", None)
    flow.hass, flow.handler, flow.issue_id = hass, DOMAIN, "audit_late"
    assert (await flow.async_step_confirm({}))["type"] is FlowResultType.CREATE_ENTRY
    assert _sent(cinema, "/audit") == [{}]

    replace(cinema, "get", "/resume", json=SUMMARY)
    hass.services.async_remove("rest_command", "cinema_selection_action")
    await _tick(hass, freezer)
    assert not [k for d, k in issues.issues if d == DOMAIN]
    await hass.config_entries.async_unload(entry.entry_id)
    assert (await flow.async_step_confirm({}))["type"] is FlowResultType.ABORT


async def test_diagnostic(hass: HomeAssistant, loaded: MockConfigEntry) -> None:
    text = json.dumps(await async_get_config_entry_diagnostics(hass, loaded), default=str)
    assert '"movies": 120' in text
    assert not [secret for secret in (TOKEN, URL, INSTANCE, "Serveur") if secret in text]


def test_traductions_completes() -> None:
    """Mêmes clés et mêmes variables en français et en anglais ; chaque entité est traduite."""
    folder = Path(__file__).parents[1] / "custom_components" / "cinema"

    def flat(node: Any, path: str = "") -> dict[str, set[str]]:
        if isinstance(node, dict):
            return {k: v for name, sub in node.items() for k, v in flat(sub, f"{path}/{name}").items()}
        return {path: {part.split("}")[0] for part in node.split("{")[1:]}}

    english, french = (flat(json.loads((folder / "translations" / f"{x}.json").read_text())) for x in ("en", "fr"))
    assert english == french
    icons = json.loads((folder / "icons.json").read_text())
    for platform, names in icons["entity"].items():
        assert all(f"/entity/{platform}/{name}/name" in french for name in names)
