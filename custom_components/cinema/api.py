"""Client asynchrone de l'API locale de Cinema (aucune dépendance : la session est celle de Home Assistant)."""

from __future__ import annotations

from collections.abc import Mapping
from http import HTTPStatus
from typing import Any

import aiohttp
from yarl import URL

TIMEOUT = aiohttp.ClientTimeout(total=30)


class CinemaError(Exception):
    """Réponse d'erreur de Cinema."""

    def __init__(self, message: str, status: int = 0, body: dict[str, Any] | None = None) -> None:
        """Garde l'état HTTP et le corps pour le panneau."""
        super().__init__(message)
        self.status = status
        self.body = body or {"erreur": message}


class CinemaConnectionError(CinemaError):
    """Service injoignable ou réponse illisible."""


class CinemaAuthError(CinemaError):
    """Jeton refusé."""


class CinemaClient:
    """Appels à ``/api/v1``."""

    def __init__(self, session: aiohttp.ClientSession, url: str, token: str) -> None:
        """Prépare l'adresse de base ; rien n'est envoyé."""
        self._session = session
        self._base = f"{url.rstrip('/')}/api/v1"
        self._token = token

    async def request(self, method: str, path: str, body: Mapping[str, Any] | None = None) -> dict[str, Any]:
        """Envoie une requête ; lève une ``CinemaError`` si elle échoue."""
        try:
            async with self._session.request(
                method,
                # L'adresse est déjà encodée par l'appelant : ne pas la recoder.
                URL(self._base + path, encoded=True),
                json=body,
                headers={"X-Cinema-Jeton": self._token},
                timeout=TIMEOUT,
                allow_redirects=False,
            ) as response:
                status = response.status
                data = await response.json(content_type=None)
        except (aiohttp.ClientError, TimeoutError, ValueError) as err:
            raise CinemaConnectionError(f"Cinema est injoignable ({type(err).__name__})") from err
        if not isinstance(data, dict):
            raise CinemaConnectionError("Réponse inattendue de Cinema")
        if status == HTTPStatus.UNAUTHORIZED:
            raise CinemaAuthError("Jeton refusé par Cinema", status, data)
        if status >= HTTPStatus.BAD_REQUEST:
            text = str(data.get("erreur") or f"erreur {status}")
            raise CinemaError(f"{text}. {data['conseil']}" if data.get("conseil") else text, status, data)
        return data

    async def summary(self) -> dict[str, Any]:
        """Résumé complet : seule lecture périodique de l'intégration."""
        return await self.request("GET", "/resume")

    async def proposals(self) -> list[dict[str, Any]]:
        """Toutes les nouveautés qui attendent une décision."""
        found: list[dict[str, Any]] = []
        page = pages = 1
        while page <= pages:
            data = await self.request("GET", f"/propositions?taille=100&page={page}")
            found += data["elements"]
            pages = int(data["pages"])
            page += 1
        return found
