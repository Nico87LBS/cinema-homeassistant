"""Panneau dans un vrai navigateur, avec une connexion Home Assistant simulée (ignoré sans Playwright)."""

from __future__ import annotations

import json
from pathlib import Path
import subprocess
import sys

import pytest

pytest.importorskip("playwright")
FRONTEND = Path(__file__).parents[1] / "custom_components" / "cinema" / "frontend"

# Lancé à part : les tests Home Assistant interdisent les sockets.
SCRIPT = """
import json, pathlib, sys
from playwright.sync_api import sync_playwright
root = pathlib.Path(sys.argv[1])
def serve(route):
    name = route.request.url.split("?")[0].rsplit("/", 1)[1]
    if name.endswith(".js"):
        route.fulfill(content_type="text/javascript", body=(root / name).read_text())
    else:
        route.fulfill(content_type="text/html", body="<!doctype html><title>x</title>")
OPEN = '''async (path) => {
  await import("/js/cinema-panel.js");
  window.calls = [];
  const answers = {"/resume": %s};
  const p = document.createElement("cinema-panel");
  p.hass = {themes: {darkMode: true}, callWS: async (m) => {
    window.calls.push(m);
    if (m.path === "/resume") return {status: 200, data: answers["/resume"]};
    return {status: 503, data: {erreur: "Service arrêté", conseil: "Relancez-le"}};
  }};
  p.narrow = true;
  p.route = {prefix: "/cinema", path};
  document.body.append(p);
  window.panel = p;
}''' % sys.argv[2]
with sync_playwright() as p:
    browser = p.chromium.launch(args=["--no-sandbox"])
    page = browser.new_page()
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.route("**/*", serve)
    page.goto("http://ha.test/cinema/systeme")
    page.evaluate(OPEN, "/systeme")
    page.wait_for_timeout(300)
    state = "[panel.app.page, panel.app.hasAttribute('sombre'), panel.app.hasAttribute('etroit')]"
    first = page.evaluate(state)
    page.evaluate("panel.route = {prefix: '/cinema', path: '/mediatheque'}")
    page.wait_for_timeout(300)
    second = page.evaluate("panel.app.page")
    text = page.evaluate("panel.app.shadowRoot.querySelector('main').innerText")
    page.evaluate("panel.naviguer('ameliorer')")
    print(json.dumps({"errors": errors, "first": first, "second": second, "text": text, "url": page.url,
                      "types": page.evaluate("[...new Set(calls.map(c => c.type))]")}))
    browser.close()
"""


def test_lien_profond_erreur_et_navigation(summary: dict) -> None:
    done = subprocess.run(  # noqa: S603
        [sys.executable, "-c", SCRIPT, str(FRONTEND), json.dumps(summary)],
        capture_output=True, text=True, timeout=50, check=False,
    )  # fmt: skip
    if "Executable doesn't exist" in done.stderr:
        pytest.skip("navigateur absent")
    assert done.returncode == 0, done.stderr[-2000:]
    found = json.loads(done.stdout)
    assert found["errors"] == []
    assert found["first"] == ["systeme", True, True]
    assert found["second"] == "mediatheque"
    assert "Service arrêté" in found["text"]
    assert found["url"].endswith("/cinema/ameliorer")
    assert found["types"] == ["cinema/request"]
