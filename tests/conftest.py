"""Cinema simulé au niveau HTTP : l'intégration tourne dans un vrai Home Assistant de test."""

from __future__ import annotations

from collections.abc import Generator
import copy
from http import HTTPStatus
from typing import Any
from unittest.mock import patch

from homeassistant.core import HomeAssistant
import pytest
from pytest_homeassistant_custom_component.common import MockConfigEntry
from pytest_homeassistant_custom_component.test_util.aiohttp import AiohttpClientMocker

from custom_components.cinema.const import DOMAIN

URL = "http://cinema.test:8790"
API = f"{URL}/api/v1"
TOKEN = "jeton-factice"
INSTANCE = "0123456789abcdef0123456789abcdef"
SUMMARY: dict[str, Any] = {
    "version": "2.0.0",
    "api": 1,
    "nom": "Serveur",
    "instance": INSTANCE,
    "revision": 3,
    "lecture_seule": False,
    "points": [{"cle": "propositions", "niveau": "info"}, {"cle": "critiques", "niveau": "erreur"}],
    "mediatheque": {
        "films": 120,
        "series": 14,
        "fichiers": 640,
        "resolutions": {"2160p": 40, "1080p": 600},
        "situations": {"critique": 2, "incomplet": 1},
        "ameliorations": {"pistes": 5, "sous_titres": 7, "recherches": 9},
    },
    "propositions": {"a_valider": 4, "actif": True},
    "decouverte": {"actif": True, "en_erreur": []},
    "telechargements": {"total": 6, "actifs": 2, "alertes": 1},
    "paliers": [
        {"cle": "pistes", "libelle": "Pistes", "actif": True},
        {"cle": "sous_titres", "libelle": "Sous-titres", "actif": False},
        {"cle": "recherches", "libelle": "Recherches", "actif": False},
    ],
    "audit": {"etat": "a_jour", "alerte": False, "derniere": "2026-12-08T22:48:24Z", "message": "à jour"},
    "stockage": {"/mnt/films": {"occupation": 71}},
    "services": [{"nom": "radarr", "ok": True, "version": "5.1"}, {"nom": "sonarr", "ok": False, "version": None}],
    "operations": [],
}


@pytest.fixture(autouse=True)
def _custom_integrations(enable_custom_integrations: None) -> None:
    """Autorise les intégrations personnalisées."""


@pytest.fixture(autouse=True)
def _no_frontend_build() -> Generator[None]:
    """Le paquet de l'interface de Home Assistant n'est pas nécessaire aux tests."""
    with patch("homeassistant.components.frontend.async_setup", return_value=True):
        yield


@pytest.fixture
def summary() -> dict[str, Any]:
    """Résumé modifiable, rendu par Cinema à chaque lecture."""
    return copy.deepcopy(SUMMARY)


@pytest.fixture
def cinema(aioclient_mock: AiohttpClientMocker, summary: dict[str, Any]) -> AiohttpClientMocker:
    """Cinema joignable."""
    aioclient_mock.get(f"{API}/resume", json=summary)
    return aioclient_mock


@pytest.fixture
def entry(hass: HomeAssistant) -> MockConfigEntry:
    """Entrée de configuration enregistrée, pas encore chargée."""
    found = MockConfigEntry(domain=DOMAIN, title="Cinema", unique_id=INSTANCE, data={"url": URL, "token": TOKEN})
    found.add_to_hass(hass)
    return found


@pytest.fixture
async def loaded(hass: HomeAssistant, entry: MockConfigEntry, cinema: AiohttpClientMocker) -> MockConfigEntry:
    """Intégration chargée."""
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    return entry


def replace(mock: AiohttpClientMocker, method: str, path: str, **kw: Any) -> None:
    """Remplace la réponse d'une route."""
    mock.clear_requests()
    mock.request(method, API + path, **{"status": HTTPStatus.OK, **kw})
