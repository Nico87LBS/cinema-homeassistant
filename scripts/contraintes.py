"""Affiche le chemin des contraintes de versions livrées avec le Home Assistant installé."""

from importlib.util import find_spec
from pathlib import Path

spec = find_spec("homeassistant")
if spec is None or spec.origin is None:
    raise SystemExit("Home Assistant n'est pas installé : pip install -r requirements-test.txt")
print(Path(spec.origin).with_name("package_constraints.txt"))
