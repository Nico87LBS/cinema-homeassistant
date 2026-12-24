"""Crée sur GitLab le tag et la release de la version de manifest.json, si elle n'existe pas encore (CI de main).

Le miroir transmet le tag à GitHub, dont le contrôle crée la release lue par la Marketplace.
"""

from __future__ import annotations

import json
import os
from pathlib import Path
import re
import sys
import urllib.error
import urllib.request

ROOT = Path(__file__).parents[1]


def request(method: str, url: str, data: dict[str, str] | None = None) -> int:
    """Statut HTTP de la réponse."""
    headers = {"JOB-TOKEN": os.environ["CI_JOB_TOKEN"], "Content-Type": "application/json"}
    body = json.dumps(data).encode() if data else None
    try:
        call = urllib.request.Request(url, data=body, method=method, headers=headers)  # noqa: S310 (API de la CI)
        with urllib.request.urlopen(call, timeout=60) as reply:  # noqa: S310 (API de la CI)
            return int(reply.status)
    except urllib.error.HTTPError as err:
        return err.code


def main() -> int:
    """Une version déjà publiée n'est jamais modifiée."""
    version = json.loads((ROOT / "custom_components/cinema/manifest.json").read_text(encoding="utf-8"))["version"]
    text = (ROOT / "CHANGELOG.md").read_text(encoding="utf-8")
    notes = re.search(rf"^## \[{re.escape(version)}\][^\n]*\n(.*?)(?=^## \[|\Z)", text, re.M | re.S)
    if notes is None:
        print(f"Aucune section [{version}] dans CHANGELOG.md : rien n'est publié.")
        return 1
    url = f"{os.environ['CI_API_V4_URL']}/projects/{os.environ['CI_PROJECT_ID']}/releases"
    status = request("GET", f"{url}/v{version}")
    if status == 200:
        print(f"v{version} est déjà publiée.")
        return 0
    if status == 404:
        status = request(
            "POST",
            url,
            {
                "tag_name": f"v{version}",
                "ref": os.environ["CI_COMMIT_SHA"],
                "name": f"v{version}",
                "description": notes[1].strip(),
            },
        )
        if status == 201:
            print(f"v{version} publiée.")
            return 0
    print(f"Publication de v{version} refusée (HTTP {status}).")
    return 1


if __name__ == "__main__":
    sys.exit(main())
