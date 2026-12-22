"""Panneau Cinema : fichiers de l'interface et passerelle vers l'API locale.

Le navigateur ne connaît ni l'adresse ni le jeton de Cinema : tout passe par la connexion
authentifiée de Home Assistant.
"""

from __future__ import annotations

import hashlib
from pathlib import Path
import re
from typing import Any

from homeassistant.components import frontend, panel_custom, websocket_api
from homeassistant.components.http import StaticPathConfig
from homeassistant.core import HomeAssistant, callback
from homeassistant.exceptions import Unauthorized
import probatio as vol

from .api import CinemaAuthError, CinemaError
from .const import CONF_ADMIN_ONLY, CONF_SIDEBAR, DOMAIN, PANEL_PATH
from .coordinator import CinemaConfigEntry

FOLDER = Path(__file__).parent / "frontend"
STATIC = "/cinema_static"
# Chemin de l'API seulement : ni origine, ni remontée de dossier, ni caractère encodé dans le chemin.
PATH = re.compile(r"/[a-z0-9_:/]+(?:\?[A-Za-z0-9_.~%=&+*-]*)?")


def _fingerprint() -> str:
    """Empreinte des fichiers : le navigateur recharge l'interface dès qu'elle change."""
    digest = hashlib.sha256()
    for file in sorted(FOLDER.glob("*.js")):
        digest.update(file.read_bytes())
    return digest.hexdigest()[:12]


async def async_register_files(hass: HomeAssistant) -> None:
    """Une fois par démarrage : fichiers et commande WebSocket."""
    version = await hass.async_add_executor_job(_fingerprint)
    # L'empreinte est dans le chemin : le module principal et ce qu'il importe changent ensemble.
    url = f"{STATIC}/{version}"
    await hass.http.async_register_static_paths([StaticPathConfig(url, str(FOLDER), True)])
    hass.data[DOMAIN] = f"{url}/cinema-panel.js"
    websocket_api.async_register_command(hass, ws_request)


async def async_show(hass: HomeAssistant, entry: CinemaConfigEntry) -> None:
    """Affiche le panneau selon les options."""
    sidebar = entry.options.get(CONF_SIDEBAR, True)
    await panel_custom.async_register_panel(
        hass,
        frontend_url_path=PANEL_PATH,
        webcomponent_name="cinema-panel",
        sidebar_title="Cinema" if sidebar else None,
        sidebar_icon="mdi:movie-open-star" if sidebar else None,
        module_url=hass.data[DOMAIN],
        require_admin=entry.options.get(CONF_ADMIN_ONLY, True),
    )


@callback
def async_hide(hass: HomeAssistant) -> None:
    """Retire le panneau."""
    frontend.async_remove_panel(hass, PANEL_PATH, warn_if_unknown=False)


@websocket_api.websocket_command(
    {
        vol.Required("type"): "cinema/request",
        vol.Required("method"): vol.In(("GET", "POST", "PUT", "DELETE")),
        vol.Required("path"): vol.All(str, vol.Match(PATH.pattern + r"\Z")),
        vol.Optional("body"): dict,
    }
)
@websocket_api.async_response
async def ws_request(hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]) -> None:
    """Relaie une requête du panneau ; l'erreur de Cinema est rendue telle quelle, pour être affichée."""
    entries: list[CinemaConfigEntry] = hass.config_entries.async_loaded_entries(DOMAIN)
    if not entries:
        connection.send_error(msg["id"], websocket_api.ERR_NOT_FOUND, "Cinema n'est pas configuré")
        return
    entry = entries[0]
    if entry.options.get(CONF_ADMIN_ONLY, True) and not connection.user.is_admin:
        raise Unauthorized
    coordinator = entry.runtime_data
    try:
        data = await coordinator.client.request(msg["method"], msg["path"], msg.get("body"))
    except CinemaAuthError as err:
        entry.async_start_reauth(hass)
        connection.send_result(msg["id"], {"status": err.status, "data": err.body})
        return
    except CinemaError as err:
        connection.send_result(msg["id"], {"status": err.status, "data": err.body})
        return
    connection.send_result(msg["id"], {"status": 200, "data": data})
    if msg["method"] != "GET":
        await coordinator.async_request_refresh()
