"""Réparations proposées : restes de l'ancien paquet YAML, analyse arrêtée, liste en erreur."""

from __future__ import annotations

from typing import TYPE_CHECKING, override

from homeassistant.components.repairs import ConfirmRepairFlow, RepairsFlow, RepairsFlowResult
from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers import entity_registry as er, issue_registry as ir

from .const import DOMAIN
from .models import CinemaData

if TYPE_CHECKING:
    from .coordinator import CinemaConfigEntry

# Commande du paquet YAML généré par Cinema avant la version 2.
LEGACY_COMMAND = "cinema_selection_action"
# Entités du tout premier tableau de bord, dont plus aucune configuration n'existe.
DEAD = (
    "input_number.cinema_selection_note_min",
    "input_select.cinema_selection_filtre_etat",
    "input_select.cinema_selection_filtre_public",
    "input_select.cinema_selection_filtre_type",
    "input_select.cinema_selection_proposition",
    "input_text.cinema_selection_filtre_liste",
    "script.cinema_selection_decider",
    "script.cinema_selection_valider_lot",
)


@callback
def dead_entities(hass: HomeAssistant) -> list[str]:
    """Entités mortes : encore inscrites au registre, mais que plus rien ne fournit."""
    registry = er.async_get(hass)
    found = []
    for entity_id in DEAD:
        entry = registry.async_get(entity_id)
        state = hass.states.get(entity_id)
        provided = state is not None and not state.attributes.get("restored")
        if entry is not None and entry.config_entry_id is None and not provided:
            found.append(entity_id)
    return found


@callback
def _issue(
    hass: HomeAssistant, key: str, active: bool, *, fixable: bool = False, placeholders: dict[str, str] | None = None
) -> None:
    if not active:
        ir.async_delete_issue(hass, DOMAIN, key)
        return
    ir.async_create_issue(
        hass,
        DOMAIN,
        key,
        is_fixable=fixable,
        severity=ir.IssueSeverity.WARNING,
        translation_key=key,
        translation_placeholders=placeholders,
    )


@callback
def async_update_issues(hass: HomeAssistant, data: CinemaData) -> None:
    """Met à jour les réparations après chaque lecture."""
    dead = dead_entities(hass)
    _issue(
        hass, "dead_entities", bool(dead), fixable=True, placeholders={"entities": "\n".join(f"- `{e}`" for e in dead)}
    )
    _issue(hass, "legacy_package", hass.services.has_service("rest_command", LEGACY_COMMAND))
    _issue(
        hass,
        "audit_late",
        data.audit_late,
        fixable=not data.read_only,
        placeholders={"message": data.audit_message},
    )
    _issue(hass, "list_failed", bool(data.lists_failed), placeholders={"lists": ", ".join(data.lists_failed)})


@callback
def async_clear_issues(hass: HomeAssistant) -> None:
    """Retire toutes les réparations (intégration supprimée ou arrêtée)."""
    for key in ("dead_entities", "legacy_package", "audit_late", "list_failed"):
        ir.async_delete_issue(hass, DOMAIN, key)


class DeadEntitiesFlow(ConfirmRepairFlow):
    """Retire du registre les entités mortes, revérifiées au moment d'agir."""

    @override
    async def async_step_confirm(self, user_input: dict[str, str] | None = None) -> RepairsFlowResult:
        if user_input is not None:
            registry = er.async_get(self.hass)
            for entity_id in dead_entities(self.hass):
                registry.async_remove(entity_id)
        return await super().async_step_confirm(user_input)


class AuditFlow(ConfirmRepairFlow):
    """Lance l'analyse de la médiathèque."""

    @override
    async def async_step_confirm(self, user_input: dict[str, str] | None = None) -> RepairsFlowResult:
        if user_input is not None:
            from .helpers import async_write

            entries: list[CinemaConfigEntry] = self.hass.config_entries.async_loaded_entries(DOMAIN)
            if not entries:
                return self.async_abort(reason="not_loaded")
            await async_write(entries[0].runtime_data, "POST", "/audit")
        return await super().async_step_confirm(user_input)


async def async_create_fix_flow(
    hass: HomeAssistant, issue_id: str, data: dict[str, str | int | float | None] | None
) -> RepairsFlow:
    """Parcours de réparation demandé."""
    return DeadEntitiesFlow() if issue_id == "dead_entities" else AuditFlow()
