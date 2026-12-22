#!/usr/bin/env python3
"""Reprend l'interface partagée depuis le dépôt Cinema, sa source unique.

python scripts/synchroniser_interface.py ../cinema              # copie
python scripts/synchroniser_interface.py ../cinema --verifier   # échoue si les deux diffèrent
"""

from __future__ import annotations

from pathlib import Path
import sys

TARGET = Path(__file__).parents[1] / "custom_components" / "cinema" / "frontend" / "cinema-app.js"


def main(argv: list[str]) -> int:
    """Copie ou compare l'interface."""
    folders = [a for a in argv if not a.startswith("--")]
    if len(folders) != 1:
        print(__doc__)
        return 2
    source = Path(folders[0]) / "src" / "cinema" / "resources" / "web" / "cinema-app.js"
    data = source.read_bytes()
    same = TARGET.is_file() and TARGET.read_bytes() == data
    if "--verifier" in argv:
        print("Interface identique." if same else "Interface différente : relancer sans --verifier.")
        return 0 if same else 1
    if not same:
        TARGET.write_bytes(data)
    print("Interface à jour." if same else "Interface copiée.")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
