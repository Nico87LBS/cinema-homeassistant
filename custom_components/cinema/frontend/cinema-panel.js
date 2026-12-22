/* Panneau Home Assistant : relie l'interface partagée (cinema-app.js) à la connexion de Home Assistant. */
import "./cinema-app.js";

class CinemaPanel extends HTMLElement {
  constructor() {
    super();
    this.app = document.createElement("cinema-app");
  }

  connectedCallback() {
    this.style.display = "block";
    this.style.minHeight = "100%";
    if (!this.app.isConnected) this.append(this.app);
  }

  set hass(hass) {
    const premier = !this._hass;
    this._hass = hass;
    this.app.toggleAttribute("sombre", Boolean(hass.themes?.darkMode));
    if (premier) {
      const panneau = this;
      this.app.hote = {
        // Lue au démarrage de l'interface : l'adresse peut arriver après « hass ».
        get page() { return panneau.page(); },
        appeler: (methode, chemin, corps) => this.appeler(methode, chemin, corps),
        naviguer: (page) => this.naviguer(page),
      };
    }
  }

  set narrow(etroit) { this.app.toggleAttribute("etroit", Boolean(etroit)); }

  set route(route) {
    this._route = route;
    const page = this.page();
    // Home Assistant fournit l'adresse avant d'insérer le panneau : l'interface la lira en démarrant.
    if (this.app.isConnected && this.app.hote && page !== this.app.page) this.app.aller(page, false);
  }

  page() { return (this._route?.path || "").split("/")[1] || "accueil"; }

  naviguer(page) {
    const adresse = `${this._route?.prefix || "/cinema"}/${page}`;
    if (location.pathname === adresse) return;
    history.pushState(null, "", adresse);
    window.dispatchEvent(new CustomEvent("location-changed", { detail: { replace: false } }));
  }

  async appeler(methode, chemin, corps) {
    let recu;
    try {
      recu = await this._hass.callWS({ type: "cinema/request", method: methode, path: chemin,
        ...(corps === undefined ? {} : { body: corps }) });
    } catch (e) {
      throw Object.assign(new Error(e.message || "Home Assistant ne répond pas."), { status: 0 });
    }
    if (recu.status !== 200) {
      const { erreur, conseil, incertain } = recu.data;
      throw Object.assign(new Error(erreur || `Erreur ${recu.status}`),
        { status: recu.status, conseil: conseil || "", incertain: Boolean(incertain) });
    }
    return recu.data;
  }
}

if (!customElements.get("cinema-panel")) customElements.define("cinema-panel", CinemaPanel);
