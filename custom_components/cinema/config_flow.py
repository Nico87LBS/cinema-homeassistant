"""Configuration de Cinema depuis l'interface de Home Assistant."""

from __future__ import annotations

from collections.abc import Mapping
from typing import Any, override

from homeassistant.config_entries import ConfigFlow, ConfigFlowResult, OptionsFlowWithReload
from homeassistant.const import CONF_TOKEN, CONF_URL
from homeassistant.core import callback
from homeassistant.helpers.aiohttp_client import async_get_clientsession
from homeassistant.helpers.selector import (
    BooleanSelector,
    TextSelector,
    TextSelectorConfig,
    TextSelectorType,
)
import probatio as vol
from yarl import URL

from .api import CinemaAuthError, CinemaClient, CinemaError
from .const import API_VERSION, CONF_ADMIN_ONLY, CONF_SIDEBAR, DOMAIN, LOGGER
from .coordinator import CinemaConfigEntry
from .models import CinemaData

TOKEN = TextSelector(TextSelectorConfig(type=TextSelectorType.PASSWORD))
TOKEN_SCHEMA = vol.Schema({vol.Required(CONF_TOKEN): TOKEN})
USER_SCHEMA = vol.Schema(
    {
        vol.Required(CONF_URL): TextSelector(TextSelectorConfig(type=TextSelectorType.URL)),
        vol.Required(CONF_TOKEN): TOKEN,
    }
)


def clean_url(value: str) -> str | None:
    """Origine ``http(s)://hôte:port`` ; ``None`` si l'adresse est invalide."""
    try:
        url = URL(value.strip())
        if url.scheme not in ("http", "https") or not url.host or url.user or url.password:
            return None
        return str(url.origin())
    except ValueError:
        return None


class CinemaConfigFlow(ConfigFlow, domain=DOMAIN):
    """Ajout, nouvelle authentification et changement d'adresse."""

    VERSION = 1

    async def _check(self, url: str, token: str) -> tuple[CinemaData | None, dict[str, str]]:
        client = CinemaClient(async_get_clientsession(self.hass), url, token)
        try:
            data = CinemaData.from_api(await client.summary())
        except CinemaAuthError:
            return None, {"base": "invalid_auth"}
        except CinemaError as err:
            # 404 : le service répond, mais son API est désactivée ou trop ancienne.
            return None, {"base": "api_disabled" if err.status == 404 else "cannot_connect"}
        except Exception:
            LOGGER.exception("Réponse inattendue de Cinema")
            return None, {"base": "unknown"}
        if data.api_version != API_VERSION:
            return None, {"base": "unsupported_version"}
        return data, {}

    async def _form(self, step: str, user_input: dict[str, Any] | None) -> ConfigFlowResult:
        """Étape commune à l'ajout et au changement d'adresse."""
        errors: dict[str, str] = {}
        if user_input is not None:
            url = clean_url(user_input[CONF_URL])
            if url is None:
                errors[CONF_URL] = "invalid_url"
            else:
                data, errors = await self._check(url, user_input[CONF_TOKEN])
                if data:
                    entry_data = {CONF_URL: url, CONF_TOKEN: user_input[CONF_TOKEN]}
                    await self.async_set_unique_id(data.instance)
                    if step == "reconfigure":
                        self._abort_if_unique_id_mismatch(reason="wrong_instance")
                        return self.async_update_reload_and_abort(
                            self._get_reconfigure_entry(), data_updates=entry_data
                        )
                    self._abort_if_unique_id_configured()
                    return self.async_create_entry(title="Cinema", data=entry_data)
        suggested = user_input
        if suggested is None and step == "reconfigure":
            suggested = {CONF_URL: self._get_reconfigure_entry().data[CONF_URL]}
        return self.async_show_form(
            step_id=step,
            data_schema=self.add_suggested_values_to_schema(USER_SCHEMA, suggested),
            errors=errors,
        )

    @override
    async def async_step_user(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        """Adresse et jeton."""
        return await self._form("user", user_input)

    async def async_step_reconfigure(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        """Adresse ou jeton changés."""
        return await self._form("reconfigure", user_input)

    async def async_step_reauth(self, entry_data: Mapping[str, Any]) -> ConfigFlowResult:
        """Jeton refusé par Cinema."""
        return await self.async_step_reauth_confirm()

    async def async_step_reauth_confirm(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        """Nouveau jeton."""
        errors: dict[str, str] = {}
        entry = self._get_reauth_entry()
        if user_input is not None:
            data, errors = await self._check(entry.data[CONF_URL], user_input[CONF_TOKEN])
            if data:
                await self.async_set_unique_id(data.instance)
                self._abort_if_unique_id_mismatch(reason="wrong_instance")
                return self.async_update_reload_and_abort(entry, data_updates=user_input)
        return self.async_show_form(step_id="reauth_confirm", data_schema=TOKEN_SCHEMA, errors=errors)

    @staticmethod
    @callback
    @override
    def async_get_options_flow(config_entry: CinemaConfigEntry) -> CinemaOptionsFlow:
        """Affichage du panneau."""
        return CinemaOptionsFlow()


class CinemaOptionsFlow(OptionsFlowWithReload):
    """Panneau : barre latérale et accès."""

    async def async_step_init(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        """Deux interrupteurs."""
        if user_input is not None:
            return self.async_create_entry(data=user_input)
        options = self.config_entry.options
        schema = vol.Schema(
            {
                vol.Required(CONF_SIDEBAR, default=options.get(CONF_SIDEBAR, True)): BooleanSelector(),
                vol.Required(CONF_ADMIN_ONLY, default=options.get(CONF_ADMIN_ONLY, True)): BooleanSelector(),
            }
        )
        return self.async_show_form(step_id="init", data_schema=schema)
