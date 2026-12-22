"""Ajout, nouvelle authentification, changement d'adresse, options."""

from __future__ import annotations

from typing import Any

import aiohttp
from homeassistant.config_entries import SOURCE_USER
from homeassistant.core import HomeAssistant
from homeassistant.data_entry_flow import FlowResultType
import pytest
from pytest_homeassistant_custom_component.common import MockConfigEntry
from pytest_homeassistant_custom_component.test_util.aiohttp import AiohttpClientMocker

from custom_components.cinema.config_flow import clean_url
from custom_components.cinema.const import DOMAIN

from .conftest import INSTANCE, SUMMARY, TOKEN, URL, replace

INPUT = {"url": f"{URL}/interface/", "token": TOKEN}


async def _start(hass: HomeAssistant) -> str:
    result = await hass.config_entries.flow.async_init(DOMAIN, context={"source": SOURCE_USER})
    assert result["type"] is FlowResultType.FORM
    return result["flow_id"]


async def test_ajout(hass: HomeAssistant, cinema: AiohttpClientMocker) -> None:
    result = await hass.config_entries.flow.async_configure(await _start(hass), INPUT)
    assert result["type"] is FlowResultType.CREATE_ENTRY
    assert result["data"] == {"url": URL, "token": TOKEN}
    assert result["result"].unique_id == INSTANCE
    assert cinema.mock_calls[0][3]["X-Cinema-Jeton"] == TOKEN


@pytest.mark.parametrize(
    ("answer", "error"),
    [
        ({"exc": aiohttp.ClientError()}, "cannot_connect"),
        ({"exc": TimeoutError()}, "cannot_connect"),
        ({"text": "<html>"}, "cannot_connect"),
        ({"json": [1]}, "cannot_connect"),
        ({"status": 401, "json": {"erreur": "x"}}, "invalid_auth"),
        ({"status": 404, "json": {"erreur": "x"}}, "api_disabled"),
        ({"status": 500, "json": {"erreur": "x", "conseil": "y"}}, "cannot_connect"),
        ({"json": {"version": "9"}}, "unknown"),
        ({"json": {**SUMMARY, "api": 2}}, "unsupported_version"),
    ],
)
async def test_erreur_puis_reussite(
    hass: HomeAssistant, aioclient_mock: AiohttpClientMocker, answer: dict[str, Any], error: str
) -> None:
    replace(aioclient_mock, "get", "/resume", **answer)
    flow = await _start(hass)
    result = await hass.config_entries.flow.async_configure(flow, INPUT)
    assert result["errors"] == {"base": error}
    replace(aioclient_mock, "get", "/resume", json=SUMMARY)
    result = await hass.config_entries.flow.async_configure(flow, INPUT)
    assert result["type"] is FlowResultType.CREATE_ENTRY


def test_adresses() -> None:
    assert clean_url(" https://nas.local:8790/x?y#z ") == "https://nas.local:8790"
    for bad in ("nas:8790", "ftp://nas", "http://", "http://a:b@nas", "http://nas:port", "javascript:alert(1)"):
        assert clean_url(bad) is None


async def test_adresse_invalide(hass: HomeAssistant) -> None:
    result = await hass.config_entries.flow.async_configure(await _start(hass), {"url": "nas", "token": "x"})
    assert result["errors"] == {"url": "invalid_url"}


async def test_une_seule_installation(hass: HomeAssistant, entry: MockConfigEntry) -> None:
    result = await hass.config_entries.flow.async_init(DOMAIN, context={"source": SOURCE_USER})
    assert result["type"] is FlowResultType.ABORT
    assert result["reason"] == "single_instance_allowed"


async def test_nouveau_jeton(hass: HomeAssistant, loaded: MockConfigEntry, cinema: AiohttpClientMocker) -> None:
    replace(cinema, "get", "/resume", status=401, json={"erreur": "x"})
    result = await loaded.start_reauth_flow(hass)
    assert result["step_id"] == "reauth_confirm"
    result = await hass.config_entries.flow.async_configure(result["flow_id"], {"token": "mauvais"})
    assert result["errors"] == {"base": "invalid_auth"}
    replace(cinema, "get", "/resume", json=SUMMARY)
    result = await hass.config_entries.flow.async_configure(result["flow_id"], {"token": "nouveau"})
    assert result["reason"] == "reauth_successful"
    await hass.async_block_till_done()
    assert loaded.data == {"url": URL, "token": "nouveau"}


async def test_nouvelle_adresse(hass: HomeAssistant, loaded: MockConfigEntry, cinema: AiohttpClientMocker) -> None:
    result = await loaded.start_reconfigure_flow(hass)
    new = "http://ailleurs.test:9000"
    cinema.get(f"{new}/api/v1/resume", json=SUMMARY)
    result = await hass.config_entries.flow.async_configure(result["flow_id"], {"url": new, "token": TOKEN})
    assert result["reason"] == "reconfigure_successful"
    await hass.async_block_till_done()
    assert loaded.data["url"] == new


async def test_autre_installation_refusee(
    hass: HomeAssistant, loaded: MockConfigEntry, cinema: AiohttpClientMocker
) -> None:
    replace(cinema, "get", "/resume", json={**SUMMARY, "instance": "autre"})
    result = await loaded.start_reconfigure_flow(hass)
    result = await hass.config_entries.flow.async_configure(result["flow_id"], INPUT)
    assert result["reason"] == "wrong_instance"
    assert loaded.data["url"] == URL


async def test_options(hass: HomeAssistant, loaded: MockConfigEntry) -> None:
    panel = hass.data["frontend_panels"]["cinema"]
    assert panel.sidebar_title == "Cinema"
    assert panel.require_admin
    result = await hass.config_entries.options.async_init(loaded.entry_id)
    result = await hass.config_entries.options.async_configure(
        result["flow_id"], {"sidebar": False, "admin_only": False}
    )
    assert result["type"] is FlowResultType.CREATE_ENTRY
    await hass.async_block_till_done()
    panel = hass.data["frontend_panels"]["cinema"]
    assert panel.sidebar_title is None
    assert not panel.require_admin
