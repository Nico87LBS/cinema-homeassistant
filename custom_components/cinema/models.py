"""Données lues dans le résumé de Cinema."""

from __future__ import annotations

from dataclasses import dataclass, field
from datetime import datetime
from typing import Any, Self

from homeassistant.util import dt as dt_util


@dataclass(frozen=True, slots=True)
class Tier:
    """Palier d'améliorations automatiques."""

    name: str
    active: bool
    pending: int


@dataclass(frozen=True, slots=True)
class Service:
    """Service externe utilisé par Cinema (Radarr, Sonarr…)."""

    name: str
    connected: bool
    version: str


@dataclass(frozen=True, slots=True)
class CinemaData:
    """État de Cinema à un instant donné."""

    instance: str
    name: str
    version: str
    api_version: int
    read_only: bool
    movies: int
    series: int
    files: int
    files_4k: int
    damaged: int
    improvements: int
    proposals: int
    downloads: int
    downloads_active: int
    downloads_blocked: int
    actions: int
    problems: int
    audit_at: datetime | None
    audit_late: bool
    audit_message: str
    tiers: dict[str, Tier] = field(default_factory=dict)
    services: dict[str, Service] = field(default_factory=dict)
    disks: dict[str, float | None] = field(default_factory=dict)
    lists_failed: list[str] = field(default_factory=list)

    @classmethod
    def from_api(cls, raw: dict[str, Any]) -> Self:
        """Convertit la réponse de ``/resume`` ; une clé absente vaut « rien à signaler »."""
        library = raw.get("mediatheque") or {}
        situations = library.get("situations") or {}
        pending = library.get("ameliorations") or {}
        downloads = raw.get("telechargements") or {}
        audit = raw.get("audit") or {}
        points = raw.get("points") or []
        last = audit.get("derniere")
        return cls(
            instance=str(raw["instance"]),
            name=str(raw.get("nom") or "Cinema"),
            version=str(raw["version"]),
            api_version=int(raw["api"]),
            read_only=bool(raw.get("lecture_seule")),
            movies=int(library.get("films") or 0),
            series=int(library.get("series") or 0),
            files=int(library.get("fichiers") or 0),
            files_4k=int((library.get("resolutions") or {}).get("2160p") or 0),
            damaged=int(situations.get("critique") or 0) + int(situations.get("incomplet") or 0),
            improvements=sum(int(v) for v in pending.values()),
            proposals=int((raw.get("propositions") or {}).get("a_valider") or 0),
            downloads=int(downloads.get("total") or 0),
            downloads_active=int(downloads.get("actifs") or 0),
            downloads_blocked=int(downloads.get("alertes") or 0),
            actions=len(points),
            problems=sum(p.get("niveau") in ("erreur", "attention") for p in points),
            audit_at=dt_util.parse_datetime(last) if isinstance(last, str) else None,
            audit_late=bool(audit.get("alerte")),
            audit_message=str(audit.get("message") or ""),
            tiers={
                str(t["cle"]): Tier(str(t["libelle"]), bool(t["actif"]), int(pending.get(t["cle"]) or 0))
                for t in raw.get("paliers") or []
            },
            services={
                str(s["nom"]): Service(str(s["nom"]), bool(s["ok"]), str(s.get("version") or ""))
                for s in raw.get("services") or []
            },
            disks={str(k): v.get("occupation") for k, v in (raw.get("stockage") or {}).items()},
            lists_failed=[str(x) for x in (raw.get("decouverte") or {}).get("en_erreur") or []],
        )
