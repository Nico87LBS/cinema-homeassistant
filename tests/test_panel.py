"""Panneau : fichiers servis, passerelle WebSocket, droits."""

from __future__ import annotations

from typing import Any

from homeassistant.config_entries import SOURCE_REAUTH
from homeassistant.core import HomeAssistant
import pytest
from pytest_homeassistant_custom_component.common import MockConfigEntry, MockUser
from pytest_homeassistant_custom_component.test_util.aiohttp import AiohttpClientMocker
from pytest_homeassistant_custom_component.typing import ClientSessionGenerator, WebSocketGenerator

from custom_components.cinema.const import DOMAIN

from .conftest import API, TOKEN


async def _ask(client: Any, method: str, path: str, **kw: Any) -> dict[str, Any]:
    await client.send_json_auto_id({"type": "cinema/request", "method": method, "path": path, **kw})
    return await client.receive_json()


async def test_fichiers(hass: HomeAssistant, loaded: MockConfigEntry, hass_client: ClientSessionGenerator) -> None:
    client = await hass_client()
    url = hass.data[DOMAIN]
    for name in ("cinema-panel.js", "cinema-app.js"):
        response = await client.get(url.replace("cinema-panel.js", name))
        assert response.status == 200
        assert TOKEN not in await response.text()


async def test_relais(
    hass: HomeAssistant, loaded: MockConfigEntry, cinema: AiohttpClientMocker, hass_ws_client: WebSocketGenerator
) -> None:
    client = await hass_ws_client(hass)
    path = "/medias?q=%C3%A9t%C3%A9+noir&taille=60"
    cinema.get(API + path, json={"total": 1})
    answer = await _ask(client, "GET", path)
    assert answer["result"] == {"status": 200, "data": {"total": 1}}
    cinema.post(f"{API}/listes", status=422, json={"erreur": "Nom vide", "conseil": "x"})
    answer = await _ask(client, "POST", "/listes", body={"nom": ""})
    assert answer["result"] == {"status": 422, "data": {"erreur": "Nom vide", "conseil": "x"}}
    cinema.delete(f"{API}/listes/1", json={"supprimee": "x"})
    assert (await _ask(client, "DELETE", "/listes/1"))["result"]["status"] == 200
    cinema.get(f"{API}/listes", status=401, json={"erreur": "authentification requise"})
    assert (await _ask(client, "GET", "/listes"))["result"]["status"] == 401
    assert [f["context"]["source"] for f in hass.config_entries.flow.async_progress()] == [SOURCE_REAUTH]


@pytest.mark.parametrize(
    "path", ["@evil.test/", "//evil.test", "/../webhook/radarr", "/%2e%2e/x", "medias", "/medias#x", "/medias\n", ""]
)
async def test_chemins_refuses(
    hass: HomeAssistant, loaded: MockConfigEntry, cinema: AiohttpClientMocker, hass_ws_client: WebSocketGenerator,
    path: str,
) -> None:  # fmt: skip
    client = await hass_ws_client(hass)
    before = cinema.call_count
    assert (await _ask(client, "GET", path))["success"] is False
    assert cinema.call_count == before


async def test_droits(
    hass: HomeAssistant, loaded: MockConfigEntry, cinema: AiohttpClientMocker, hass_ws_client: WebSocketGenerator,
    hass_admin_user: MockUser,
) -> None:  # fmt: skip
    client = await hass_ws_client(hass)
    hass_admin_user.groups = []
    assert (await _ask(client, "GET", "/resume"))["error"]["code"] == "unauthorized"
    hass.config_entries.async_update_entry(loaded, options={"sidebar": True, "admin_only": False})
    assert (await _ask(client, "GET", "/resume"))["result"]["status"] == 200
    await hass.config_entries.async_unload(loaded.entry_id)
    assert (await _ask(client, "GET", "/resume"))["error"]["code"] == "not_found"
