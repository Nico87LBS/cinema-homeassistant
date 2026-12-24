/* Interface de Cinema : un seul composant, affiché par le panneau Home Assistant et par la page web autonome.
   L'hôte fournit « appeler(méthode, chemin, corps) » et, s'il le souhaite, « naviguer(page) ».
   Tout texte reçu est échappé par le gabarit h`…` ; seul un résultat de h`…` est inséré tel quel. */

class Sur {
  constructor(texte) { this.texte = texte; }
  toString() { return this.texte; }
}
const ECHAP = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
const echapper = (v) => String(v).replace(/[&<>"']/g, (c) => ECHAP[c]);
const valeur = (v) => {
  if (v === null || v === undefined || v === false || v === true) return "";
  if (Array.isArray(v)) return v.map(valeur).join("");
  return v instanceof Sur ? v.texte : echapper(v);
};
const h = (parties, ...valeurs) =>
  new Sur(parties.reduce((texte, partie, i) => texte + partie + (i < valeurs.length ? valeur(valeurs[i]) : ""), ""));

const nombre = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 });
const jour = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", year: "numeric" });
const relatif = new Intl.RelativeTimeFormat("fr-FR", { numeric: "auto" });
const n = (v) => nombre.format(v || 0);
const pluriel = (v, un, plusieurs) => `${n(v)} ${Math.abs(v) < 2 ? un : plusieurs}`;
const majuscule = (t) => (t ? t[0].toUpperCase() + t.slice(1) : "");
const quand = (iso) => {
  const date = new Date(iso);
  if (!iso || Number.isNaN(date.getTime())) return "";
  const s = (date - Date.now()) / 1000;
  const a = Math.abs(s);
  if (a < 3600) return relatif.format(Math.round(s / 60), "minute");
  if (a < 86400) return relatif.format(Math.round(s / 3600), "hour");
  if (a < 86400 * 14) return relatif.format(Math.round(s / 86400), "day");
  return jour.format(date);
};
const octets = (v) => {
  const unites = ["o", "ko", "Mo", "Go", "To"];
  let i = 0;
  let reste = v || 0;
  while (reste >= 1000 && i < 4) { reste /= 1000; i += 1; }
  return `${nombre.format(reste)} ${unites[i]}`;
};
const duree = (s) => {
  const m = Math.max(1, Math.round(s / 60));
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, "0")}`;
};
const affiche = (url) => {
  const adresse = String(url || "");
  if (!/^https:\/\/(image\.tmdb\.org|artworks\.thetvdb\.com)\//.test(adresse)) return "";
  return adresse.replace(/\/t\/p\/(original|w\d+)\//, "/t/p/w342/");
};

const TRACES = {
  accueil: "M4 11l8-7 8 7v9h-5v-6H9v6H4z",
  mediatheque: "M4 5h16v14H4zM8 5v14M16 5v14M4 9h4M4 15h4M16 9h4M16 15h4",
  ameliorer: "M12 20V6M6 12l6-6 6 6",
  decouvrir: "M12 3a9 9 0 100 18 9 9 0 000-18zM15.5 8.5l-2 5-5 2 2-5z",
  telechargements: "M12 4v11M7 11l5 5 5-5M5 20h14",
  systeme: "M4 7h10M18 7h2M4 17h2M10 17h10M16 5v4M8 15v4",
  ok: "M5 12l5 5 9-10",
  info: "M12 11v6M12 7v.5M12 3a9 9 0 100 18 9 9 0 000-18z",
  attention: "M12 4l9 16H3zM12 10v4M12 17v.5",
  erreur: "M8 3h8l5 5v8l-5 5H8l-5-5V8zM12 8v5M12 16v.5",
  chercher: "M11 5a6 6 0 100 12 6 6 0 000-12zM16 16l4 4",
  fermer: "M6 6l12 12M18 6L6 18",
  plus: "M12 5v14M5 12h14",
  suivant: "M9 5l7 7-7 7",
  relancer: "M19 12a7 7 0 11-2-5M19 4v4h-4",
  externe: "M14 4h6v6M20 4l-9 9M18 14v6H4V6h6",
  film: "M4 6h16v12H4zM10 9.5v5l4-2.5z",
};
const icone = (nom) =>
  h`<svg class="icone" viewBox="0 0 24 24" aria-hidden="true"><path d="${TRACES[nom] || TRACES.info}"/></svg>`;

const PAGES = [
  { cle: "accueil", nom: "Accueil", court: "Accueil" },
  { cle: "mediatheque", nom: "Médiathèque", court: "Médias" },
  { cle: "ameliorer", nom: "Améliorer", court: "Améliorer" },
  { cle: "decouvrir", nom: "Découvrir", court: "Découvrir" },
  { cle: "telechargements", nom: "Téléchargements", court: "En cours" },
  { cle: "systeme", nom: "Système", court: "Système" },
];
const VOLETS = [["decouvrir", "Explorer"], ["propositions", "À valider"], ["listes", "Listes"]];
const PARENTS = { propositions: "decouvrir", listes: "decouvrir" };
const CONNUES = new Set([...PAGES.map((p) => p.cle), "propositions", "listes"]);
const GRAVES = new Set(["critique", "incomplet"]);
const A_REVOIR = new Set(["non_conforme", "decision", "ameliorable", "a_analyser"]);
const RESOLUTIONS = [["2160p", "4K"], ["1080p", "1080p"], ["720p", "720p"], ["SD", "SD"], ["inconnue", "Inconnue"]];
const RUBRIQUES = [["recommandations", "Pour vous"], ["tendances", "Tendances"], ["au_cinema", "Au cinéma"],
  ["a_venir", "Prochaines sorties"], ["populaires", "Populaires"], ["mieux_notes", "Mieux notés"], ["sagas", "Sagas"], ["regles", "Filtrer"]];
const REGLES = { genres: [], genres_exclus: [], note_min: 7, votes_min: 200, langues: [], annee_min: 0, annee_max: 0,
  sortie_max_jours: 0, public: "tous", plateformes: [], tri: "popularite" };
const SORTIES = [[0, "Toutes les dates"], [30, "Depuis un mois"], [90, "Depuis trois mois"], [365, "Depuis un an"]];
const LISTE_NEUVE = { nom: "", source: "regles", app: "radarr", mode: "suivre", actif: true, frequence_heures: 24,
  plafond: 5, taille: 40, reference: "", regles: REGLES };
const REFERENCES = {
  liste_tmdb: "Adresse ou numéro de la liste TMDB",
  saga: "Adresse ou numéro de la saga TMDB",
  personne: "Adresse ou numéro de la personne TMDB",
};
const TRIS = { popularite: "Popularité", note: "Note", date: "Date de sortie", votes: "Nombre de votes" };

const STYLE = `
:host {
  --fond: var(--primary-background-color, #f5f5f6); --carte: var(--card-background-color, #ffffff);
  --texte: var(--primary-text-color, #191919); --texte2: var(--secondary-text-color, #595959);
  --trait: var(--divider-color, #dedee1); --marque: var(--primary-color, #2370cd);
  --accent: color-mix(in srgb, var(--marque) 72%, #000); --sur-accent: #fff;
  --doux: color-mix(in srgb, var(--marque) 11%, var(--carte)); --creux: color-mix(in srgb, var(--texte) 6%, var(--carte));
  --serie: #257de0; --piste: #cce3fd;
  --bon: #006c10; --alerte: #8a5300; --grave: #b32324;
  --rayon: 12px; display: block; min-height: 100%; background: var(--fond); color: var(--texte);
  font: 400 15px/1.5 var(--paper-font-body1_-_font-family, var(--ha-font-family-body, system-ui, sans-serif));
  color-scheme: light; -webkit-text-size-adjust: 100%;
}
:host([sombre]) {
  --fond: var(--primary-background-color, #111113); --carte: var(--card-background-color, #1b1b1e);
  --texte: var(--primary-text-color, #efefef); --texte2: var(--secondary-text-color, #a6a6ab);
  --trait: var(--divider-color, #34343a); --marque: var(--primary-color, #338ced);
  --accent: color-mix(in srgb, var(--marque) 55%, #fff); --sur-accent: #101012;
  --serie: #338ced; --piste: #1a3352; --bon: #4fd062; --alerte: #fbb315; --grave: #ff8f8a; color-scheme: dark;
}
* { box-sizing: border-box; }
[hidden] { display: none !important; }
h1, h2, h3, p, ul, dl, dd, figure { margin: 0; padding: 0; }
ul { list-style: none; }
h1 { font-size: 22px; font-weight: 650; line-height: 1.25; }
h2 { font-size: 17px; font-weight: 650; line-height: 1.3; }
h3 { font-size: 15px; font-weight: 600; line-height: 1.35; }
button, input, select, textarea { font: inherit; color: inherit; }
button { cursor: pointer; }
a { color: var(--accent); }
:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
.icone { width: 20px; height: 20px; flex: none; fill: none; stroke: currentColor; stroke-width: 1.8;
  stroke-linecap: round; stroke-linejoin: round; }
.discret { color: var(--texte2); }
.petit { font-size: 13px; }
.masque { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }

.cadre { max-width: 1320px; margin: 0 auto; padding: 0 24px 40px; }
.barre { position: sticky; top: 0; z-index: 3; background: var(--fond); border-bottom: 1px solid var(--trait); }
.barre > div { max-width: 1320px; margin: 0 auto; padding: 0 24px; display: flex; align-items: center; gap: 20px; }
.enseigne { font-weight: 700; font-size: 17px; display: flex; align-items: center; gap: 8px; }
.enseigne .icone { color: var(--accent); }
.nav { display: flex; gap: 2px; flex: 1; }
.nav button { border: 0; background: none; padding: 16px 12px 14px; display: flex; gap: 8px; align-items: center;
  color: var(--texte2); border-bottom: 2px solid transparent; white-space: nowrap; }
.nav button:hover { color: var(--texte); }
.nav button[aria-current] { color: var(--accent); border-color: var(--accent); font-weight: 600; }
.nav .court { display: none; }
.menu-hote { border: 0; background: none; padding: 8px; margin-left: -8px; display: none; }
:host([etroit]) .menu-hote { display: block; }
main { padding-top: 24px; outline: none; }
.entete { display: flex; flex-wrap: wrap; gap: 12px 16px; align-items: center; justify-content: space-between;
  margin-bottom: 18px; }
section + section { margin-top: 28px; }
section > .entete { margin-bottom: 12px; }

.bouton { border: 1px solid var(--trait); background: var(--carte); border-radius: 8px; padding: 8px 14px; min-height: 40px;
  display: inline-flex; align-items: center; justify-content: center; gap: 8px; font-weight: 550; text-decoration: none;
  color: var(--texte); }
.bouton:hover { border-color: var(--accent); }
.bouton.fort { background: var(--accent); border-color: var(--accent); color: var(--sur-accent); }
.bouton.danger { color: var(--grave); }
.bouton[disabled] { opacity: .55; cursor: default; }
.bouton.rond { width: 40px; padding: 0; border-radius: 50%; }
.lien { border: 0; background: none; padding: 4px 0; color: var(--accent); font-weight: 550; display: inline-flex;
  align-items: center; gap: 4px; }
.lien .icone { width: 16px; height: 16px; }
.rangee { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
.champ { border: 1px solid color-mix(in srgb, var(--texte) 45%, var(--carte)); background: var(--carte); border-radius: 8px;
  padding: 8px 12px; min-height: 40px; min-width: 0; }
.recherche { position: relative; flex: 1 1 240px; max-width: 420px; }
.recherche .icone { position: absolute; left: 12px; top: 10px; color: var(--texte2); }
.recherche .champ { width: 100%; padding-left: 40px; }
.choix { display: inline-flex; border: 1px solid var(--trait); border-radius: 8px; background: var(--carte); padding: 3px; }
.choix button { border: 0; background: none; border-radius: 6px; padding: 5px 14px; min-height: 32px; color: var(--texte2); }
.choix button[aria-pressed="true"] { background: var(--doux); color: var(--accent); font-weight: 600; }
.puces { display: flex; flex-wrap: wrap; gap: 8px; }
.puce { border: 1px solid var(--trait); background: var(--carte); border-radius: 18px; padding: 5px 14px; min-height: 36px; }
.puce:hover { border-color: var(--accent); }
.puce[aria-pressed="true"] { background: var(--doux); border-color: var(--accent); color: var(--accent); font-weight: 600; }
.volets { display: flex; gap: 22px; border-bottom: 1px solid var(--trait); margin-bottom: 20px; }
.volets button { border: 0; background: none; padding: 4px 0 10px; color: var(--texte2); border-bottom: 2px solid transparent;
  margin-bottom: -1px; }
.volets button[aria-current] { color: var(--texte); font-weight: 600; border-color: var(--accent); }

.carte { background: var(--carte); border: 1px solid var(--trait); border-radius: var(--rayon); padding: 18px; }
.liste > li + li { border-top: 1px solid var(--trait); }
.deux { display: grid; grid-template-columns: minmax(0, 3fr) minmax(0, 2fr); gap: 20px; align-items: start; }
.deux > * + * { margin-top: 0; }
.pile > * + * { margin-top: 20px; }
.point { width: 100%; text-align: left; border: 0; background: none; padding: 14px 0; display: flex; gap: 14px;
  align-items: center; }
.point > div { flex: 1; min-width: 0; }
.point:hover h3 { color: var(--accent); }
.point > .icone:last-child { color: var(--texte2); width: 18px; }
.liste > li:first-child > .point { padding-top: 0; }
.liste > li:last-child > .point { padding-bottom: 0; }
.t-erreur { color: var(--grave); } .t-attention { color: var(--alerte); } .t-info { color: var(--accent); }
.t-ok { color: var(--bon); }
.etat { display: inline-flex; align-items: center; gap: 5px; font-size: 13px; font-weight: 550; }
.etat .icone { width: 15px; height: 15px; stroke-width: 2.2; }

.barres { display: grid; gap: 4px; }
.barres button { border: 0; background: none; padding: 5px 6px; margin: 0 -6px; border-radius: 6px; display: grid;
  grid-template-columns: 72px 1fr 62px; gap: 12px; align-items: center; text-align: left; }
.barres button:hover { background: var(--creux); }
.barres i { display: block; height: 12px; border-radius: 0 4px 4px 0; background: var(--serie); min-width: 2px; }
.barres b, .chiffre { white-space: nowrap; font-variant-numeric: tabular-nums; font-weight: 600; text-align: right; }
.jauge { height: 8px; border-radius: 4px; background: var(--piste); overflow: hidden; margin: 6px 0; }
.jauge > i { display: block; height: 100%; background: var(--serie); border-radius: 4px; }
.jauge.pleine { background: color-mix(in srgb, #dc3c3d 25%, var(--carte)); }
.jauge.pleine > i { background: #dc3c3d; }

.affiches { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 20px 16px; }
.vignette { position: relative; min-width: 0; }
.vignette > button.ouvrir { border: 0; background: none; padding: 0; text-align: left; width: 100%; display: block; }
.image { display: block; position: relative; aspect-ratio: 2 / 3; border-radius: 10px; overflow: hidden; background: var(--creux);
  color: var(--texte2); }
.image img { width: 100%; height: 100%; object-fit: cover; display: block; position: relative; }
.image .secours { position: absolute; inset: 0; display: grid; place-content: center; justify-items: center; gap: 8px;
  padding: 12px; text-align: center; font-size: 13px; overflow-wrap: anywhere; }
.vignette:hover .image { box-shadow: 0 0 0 2px var(--accent); }
.vignette h3 { margin-top: 8px; overflow: hidden; text-overflow: ellipsis; display: -webkit-box; -webkit-line-clamp: 2;
  -webkit-box-orient: vertical; }
.sceau { position: absolute; left: 8px; bottom: 8px; background: rgb(12 12 14 / .86); color: #fff; border-radius: 6px;
  padding: 2px 8px; font-size: 12px; font-weight: 600; max-width: calc(100% - 16px); }
.vignette .ajout { position: absolute; top: 8px; right: 8px; background: rgb(12 12 14 / .86); color: #fff; border: 0; }

.ligne { display: grid; grid-template-columns: 52px minmax(0, 1fr) auto; gap: 14px; align-items: center; padding: 12px 0; }
.ligne:first-child { padding-top: 0; } .ligne:last-child { padding-bottom: 0; }
.ligne .image { width: 52px; border-radius: 6px; }
.ligne .image .icone { width: 18px; }
.ligne .image .secours { padding: 2px; }
.ligne .titre { border: 0; background: none; padding: 0; font-weight: 600; text-align: left; overflow-wrap: anywhere; }
.ligne .titre:hover { color: var(--accent); }
.gain { display: inline-block; min-width: 34px; }

.propositions { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 420px), 1fr)); gap: 16px; }
.proposition { display: grid; grid-template-columns: 116px minmax(0, 1fr); gap: 16px; padding: 14px; }
.proposition > div { display: flex; flex-direction: column; gap: 6px; min-width: 0; }
.proposition .rangee { margin-top: auto; padding-top: 6px; }
.proposition .tete { display: flex; gap: 8px; justify-content: space-between; }
.proposition input[type="checkbox"] { width: 24px; height: 24px; margin: 0; accent-color: var(--accent); flex: none; }
.coupe { display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; }
.lot { position: sticky; bottom: 12px; z-index: 2; background: var(--carte); border: 1px solid var(--accent);
  border-radius: var(--rayon); padding: 10px 14px; margin-top: 16px; display: flex; flex-wrap: wrap; gap: 8px 12px;
  align-items: center; justify-content: space-between; }

.listes { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 330px), 1fr)); gap: 16px; }
.eventail { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; margin-bottom: 12px; }
.eventail .image { border-radius: 6px; }
.liste-carte { display: flex; flex-direction: column; gap: 4px; }
.liste-carte .rangee { margin-top: auto; padding-top: 10px; }

.interrupteur { position: relative; width: 44px; height: 26px; border-radius: 13px; padding: 0; flex: none; border: 0;
  background: color-mix(in srgb, var(--texte) 48%, var(--carte)); }
.interrupteur::after { content: ""; position: absolute; top: 3px; left: 3px; width: 20px; height: 20px; border-radius: 50%;
  background: #fff; transition: transform .15s; }
.interrupteur[aria-checked="true"] { background: var(--accent); }
.interrupteur[aria-checked="true"]::after { transform: translateX(18px); background: var(--sur-accent); }
.palier { display: flex; gap: 16px; align-items: center; justify-content: space-between; padding: 12px 0; }
.palier:first-child { padding-top: 0; } .palier:last-child { padding-bottom: 0; }

dialog { border: 1px solid var(--trait); border-radius: 16px; background: var(--carte); color: var(--texte); padding: 0;
  width: min(860px, calc(100vw - 32px)); max-height: min(90dvh, 900px); overflow: auto; overscroll-behavior: contain; }
dialog.petit-dialogue { width: min(460px, calc(100vw - 32px)); }
dialog::backdrop { background: rgb(0 0 0 / .55); }
dialog form, .dialogue { padding: 22px; }
.fermer { position: sticky; top: 12px; float: right; margin: 12px 12px 0 0; z-index: 2; }
.fiche { display: grid; grid-template-columns: 200px minmax(0, 1fr); gap: 22px; }
.fiche > div > * + * { margin-top: 12px; }
.fiche .image { align-self: start; }
.faits { display: grid; grid-template-columns: max-content minmax(0, 1fr); gap: 6px 18px; }
.faits dt { color: var(--texte2); }
.action { display: flex; gap: 12px; align-items: center; justify-content: space-between; padding: 12px 0; }
.formulaire { display: grid; grid-template-columns: 1fr 1fr; gap: 14px 16px; margin: 16px 0; }
.formulaire label, .formulaire fieldset { display: grid; gap: 5px; font-size: 14px; font-weight: 550; align-content: start; }
.formulaire .large { grid-column: 1 / -1; }
.formulaire .champ { width: 100%; font-weight: 400; }
fieldset { border: 0; margin: 0; padding: 0; } legend { padding: 0; margin-bottom: 6px; }
.apercu { display: grid; grid-template-columns: repeat(auto-fill, minmax(84px, 1fr)); gap: 10px; margin-top: 10px; }

.vide { text-align: center; padding: 44px 20px; color: var(--texte2); }
.vide .icone { width: 34px; height: 34px; margin-bottom: 8px; }
.vide h3 { color: var(--texte); margin-bottom: 4px; } .vide .bouton { margin-top: 14px; }
.bandeau { display: flex; gap: 12px; align-items: flex-start; padding: 12px 14px; border-radius: 10px; margin-bottom: 16px;
  border: 1px solid var(--trait); background: var(--carte); }
.bandeau > div { flex: 1; }
.os { background: var(--creux); border-radius: 8px; animation: pouls 1.4s ease-in-out infinite; }
@keyframes pouls { 50% { opacity: .5; } }
.messages { position: fixed; z-index: 9; bottom: 20px; left: 50%; transform: translateX(-50%); display: grid; gap: 8px;
  width: min(460px, calc(100vw - 32px)); border: 0; padding: 0; background: none; margin: 0; inset-block-start: auto;
  overflow: visible; }
.message { background: #232327; color: #fff; border-radius: 10px; padding: 12px 16px; display: flex; gap: 10px;
  align-items: center; box-shadow: 0 6px 24px rgb(0 0 0 / .3); }
.message button { margin-left: auto; border: 0; background: none; color: #9dc8f7; font-weight: 600; padding: 4px; }
.encours { display: flex; align-items: center; gap: 10px; font-size: 14px; color: var(--texte2); max-width: 280px; }
.encours span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.tourne { width: 16px; height: 16px; border-radius: 50%; border: 2px solid var(--trait); border-top-color: var(--accent);
  animation: tour .9s linear infinite; flex: none; }
@keyframes tour { to { transform: rotate(1turn); } }
.pages { display: flex; justify-content: center; align-items: center; gap: 12px; margin-top: 26px; }

@media (max-width: 1080px) { .encours span { display: none; } .nav button { padding-inline: 9px; } .nav .icone { display: none; } }
@media (max-width: 860px) {
  .deux { grid-template-columns: 1fr; }
  .cadre { padding: 0 16px 100px; }
  .barre { position: static; border: 0; }
  .barre > div { padding: 12px 16px 0; justify-content: space-between; }
  .nav { position: fixed; z-index: 4; left: 0; right: 0; bottom: 0; background: var(--carte); border-top: 1px solid var(--trait);
    padding: 4px 4px calc(4px + env(safe-area-inset-bottom)); gap: 0; }
  .nav button { flex: 1 1 0; min-width: 0; flex-direction: column; gap: 2px; font-size: 11px; padding: 6px 0; border: 0; }
  .nav .icone { display: block; width: 22px; height: 22px; } .nav .court { display: inline; } .nav .long { display: none; }
  main { padding-top: 16px; }
  .messages { bottom: 84px; } .lot { bottom: 80px; }
}
@media (max-width: 560px) {
  .affiches { grid-template-columns: repeat(auto-fill, minmax(104px, 1fr)); gap: 16px 10px; }
  .carte { padding: 14px; }
  .fiche { grid-template-columns: 96px minmax(0, 1fr); gap: 14px; } .fiche .suite { grid-column: 1 / -1; }
  .formulaire { grid-template-columns: 1fr; }
  .ligne { grid-template-columns: 44px minmax(0, 1fr); } .ligne .image { width: 44px; }
  .ligne > .rangee { grid-column: 2; }
  .proposition { grid-template-columns: 84px minmax(0, 1fr); }
  dialog, dialog.petit-dialogue { width: 100vw; max-width: 100vw; margin-bottom: 0; border-radius: 16px 16px 0 0; }
  .recherche { max-width: none; flex-basis: 100%; }
  .choix button { padding-inline: 10px; }
}
@media (prefers-reduced-motion: reduce) { * { animation: none !important; transition: none !important; } }
@media (forced-colors: active) { .barres i, .jauge > i { background: CanvasText; } .interrupteur { border: 1px solid; } }
`;

class CinemaApp extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this.page = "accueil";
    this.donnees = {};
    this.erreurs = {};
    this.demandes = {};
    this.resume = null;
    this.genres = {};
    this.plateformes = {};
    this.coches = new Map();
    this.suivies = new Set();
    this.filtres = {
      mediatheque: { q: "", app: "", situation: "", resolution: "", tri: "titre", page: 1 },
      ameliorer: { palier: "", app: "", page: 1 },
      decouvrir: { app: "radarr", rubrique: "recommandations", q: "", regles: structuredClone(REGLES), absents: true },
      propositions: { etat: "en_attente_validation", page: 1 },
      telechargements: { vue: "file" },
    };
  }

  connectedCallback() {
    if (!this.shadowRoot.firstChild) this.monter();
    this._visible = () => { if (!document.hidden) this.actualiser(); };
    document.addEventListener("visibilitychange", this._visible);
    if (this.hote) this.demarrer();
  }

  disconnectedCallback() {
    document.removeEventListener("visibilitychange", this._visible);
    clearTimeout(this._minuterie);
    clearTimeout(this._frappe);
  }

  set hote(valeurHote) {
    const premier = !this._hote;
    this._hote = valeurHote;
    if (premier && this.isConnected) this.demarrer();
  }

  get hote() { return this._hote; }

  demarrer() {
    this.aller(this._hote.page || this.page, false);
    this.actualiser();
  }

  monter() {
    this.shadowRoot.innerHTML = `<style>${STYLE}</style>
      <header class="barre"><div>
        <button class="menu-hote" data-a="menu" aria-label="Ouvrir le menu"><svg class="icone" viewBox="0 0 24 24"
          aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"/></svg></button>
        <span class="enseigne">${icone("film")}Cinema</span><nav class="nav" aria-label="Pages de Cinema"></nav>
        <div class="encours" role="status"></div><div class="fin"></div></div></header>
      <div class="cadre"><main tabindex="-1"></main></div>
      <dialog aria-labelledby="titre-dialogue"></dialog>
      <div class="messages" popover="manual" aria-live="polite"></div>`;
    const racine = this.shadowRoot;
    this.zone = racine.querySelector("main");
    this.dialogue = racine.querySelector("dialog");
    racine.addEventListener("click", (e) => this.clic(e));
    racine.addEventListener("input", (e) => this.saisie(e));
    racine.addEventListener("change", (e) => this.changement(e));
    racine.addEventListener("submit", (e) => { e.preventDefault(); this.envoi(e.target); });
    // Affiche introuvable : le titre de secours, dessous, reste visible.
    racine.addEventListener("error", (e) => { if (e.target.tagName === "IMG") e.target.remove(); }, true);
    this.dialogue.addEventListener("close", () => {
      if (this.dialogue.open) return; // rouverte entre-temps : l'événement arrive après coup
      this.dialogue.innerHTML = "";
      this.fiche = null;
      this.brouillon = null;
      this._reponse?.(false);
      this._reponse = null;
    });
    this.dessinerNav();
  }

  // Données --------------------
  async appeler(methode, chemin, corps) { return this._hote.appeler(methode, chemin, corps); }

  chemin(cle) {
    const f = this.filtres[cle];
    const q = (o) => {
      const p = new URLSearchParams(Object.entries(o).filter(([, v]) => v !== "" && v !== null && v !== undefined));
      return p.size ? `?${p}` : "";
    };
    switch (cle) {
      case "mediatheque": return `/medias${q({ ...f, taille: 60 })}`;
      case "ameliorer": return `/ameliorations${q({ ...f, taille: 40 })}`;
      case "propositions": return `/propositions${q({ ...f, taille: 48 })}`;
      case "listes": return "/listes";
      case "telechargements": return f.vue === "file" ? "/telechargements" : "/activite?jours=30&taille=80";
      case "systeme": return "/maintenance";
      case "decouvrir":
        if (f.q) return `/decouverte/recherche${q({ app: f.app, q: f.q })}`;
        if (f.rubrique === "regles") {
          const regles = Object.fromEntries(Object.entries(f.regles).map(([k, v]) => [k, Array.isArray(v) ? v.join(",") : v || ""]));
          return `/decouverte/explorer${q({ app: f.app, ...regles, absents: f.absents ? 1 : "", nombre: 60 })}`;
        }
        return f.rubrique === "sagas" ? "/decouverte/sagas" : `/decouverte/${f.rubrique}${q({ app: f.app, nombre: 60 })}`;
      default: return null;
    }
  }

  async charger(cle = this.page, { silencieux = false } = {}) {
    const chemin = this.chemin(cle);
    if (!chemin) { this.dessiner(); return; }
    const numero = (this.demandes[cle] || 0) + 1;
    this.demandes[cle] = numero;
    if (!silencieux) { this.donnees[cle] = null; this.erreurs[cle] = null; if (cle === this.page) this.dessiner(); }
    try {
      const recu = await this.appeler("GET", chemin);
      if (this.demandes[cle] !== numero) return; // une demande plus récente est partie
      this.donnees[cle] = recu;
      this.erreurs[cle] = null;
    } catch (e) {
      if (this.demandes[cle] !== numero) return;
      if (!silencieux || !this.donnees[cle]) this.erreurs[cle] = e;
    }
    if (cle === this.page) this.dessiner();
  }

  async actualiser() {
    clearTimeout(this._minuterie);
    if (!this.isConnected || !this._hote) return;
    if (document.hidden) return; // reprise au retour de l'onglet
    let attente = 30000;
    try {
      const avant = this.resume;
      this.resume = await this.appeler("GET", "/resume");
      this.panne = null;
      if (this.resume.operations.length || this.suivies.size) attente = 2500;
      else if (!this.resume.services.length) attente = 5000; // premier contrôle des services encore en cours
      await this.suivre();
      if (avant && avant.revision !== this.resume.revision) this.charger(this.page, { silencieux: true });
      else if (["telechargements", "systeme"].includes(this.page) && avant) this.charger(this.page, { silencieux: true });
    } catch (e) {
      this.panne = e;
      if (e.status === 401 && this._hote.deconnecte) { this._hote.deconnecte(); return; }
    }
    this.dessinerNav();
    if (this.page === "accueil" || this.panne) this.dessiner();
    clearTimeout(this._minuterie);
    if (this.isConnected) this._minuterie = setTimeout(() => this.actualiser(), attente);
  }

  /* Résultat des opérations lancées depuis cette page : annoncé une fois. */
  async suivre() {
    if (!this.suivies.size) return;
    const { operations } = await this.appeler("GET", "/operations");
    for (const id of [...this.suivies]) {
      const o = operations.find((x) => x.id === id);
      if (o && (o.etat === "en_attente" || o.etat === "en_cours")) continue;
      this.suivies.delete(id);
      if (!o) this.annoncer("Le service Cinema a redémarré : vérifier le résultat de l'opération.", "attention");
      else if (o.etat === "terminee") this.annoncer(`${o.libelle} : ${o.message || "terminé"}`, "ok");
      else if (o.etat === "a_verifier") this.annoncer(`À vérifier : ${o.libelle}. ${o.message}`, "attention");
      else this.annoncer(`${o.libelle} : ${o.message}`, "erreur");
      if (this.fiche && o && o.cle.startsWith(this.fiche.cle)) this.ouvrirFiche(this.fiche.cle);
    }
  }

  /* Action de l'utilisateur : bouton occupé, message en cas d'échec, suivi si l'opération est longue. */
  async agir(bouton, methode, chemin, corps) {
    if (bouton) { bouton.disabled = true; bouton.setAttribute("aria-busy", "true"); }
    try {
      const recu = await this.appeler(methode, chemin, corps);
      if (recu.operation) {
        this.suivies.add(recu.operation.id);
        this.annoncer(`${recu.operation.libelle} : demandé`, "info");
      }
      this.actualiser();
      return recu;
    } catch (e) {
      const debut = e.incertain ? "Résultat incertain, à vérifier : " : "";
      this.annoncer(debut + e.message + (e.conseil ? ` ${e.conseil}` : ""), "erreur");
      return null;
    } finally {
      if (bouton) { bouton.disabled = false; bouton.removeAttribute("aria-busy"); }
    }
  }

  annoncer(texte, niveau = "info", action = null) {
    const boite = this.shadowRoot.querySelector(".messages");
    const element = document.createElement("div");
    element.className = "message";
    element.innerHTML = h`${icone(niveau)}<span>${texte}</span>`;
    if (action) {
      const b = document.createElement("button");
      b.textContent = action.nom;
      b.addEventListener("click", () => { element.remove(); action.faire(); });
      element.append(b);
    }
    while (boite.children.length > 2) boite.firstChild.remove();
    boite.append(element);
    // Au premier plan, même au-dessus d'une fiche ouverte.
    if (boite.showPopover) { if (boite.matches(":popover-open")) boite.hidePopover(); boite.showPopover(); }
    setTimeout(() => { element.remove(); if (!boite.children.length) boite.hidePopover?.(); }, niveau === "erreur" ? 12000 : 7000);
  }

  // Navigation --------------------
  aller(page, prevenir = true) {
    const [cible, precision] = String(page || "accueil").split("/");
    this.page = CONNUES.has(cible) ? cible : "accueil";
    if (this.page === "mediatheque" && precision) {
      this.filtres.mediatheque = { q: "", app: "", situation: precision, resolution: "", tri: "titre", page: 1 };
    }
    if (prevenir) {
      this._hote.naviguer?.(this.page);
      this.ownerDocument.defaultView.scrollTo(0, 0);
    }
    this.dessinerNav();
    this.charger();
    if (["decouvrir", "listes"].includes(this.page)) this.chargerChoix(this.filtres.decouvrir.app);
  }

  /* Genres et plateformes proposés par les filtres ; sans plateforme connue, le champ n'est pas affiché. */
  async chargerChoix(app) {
    const lire = async (cache, chemin) => {
      if (cache[app]) return;
      try { cache[app] = await this.appeler("GET", `${chemin}?app=${app}`); } catch { /* réessayé à la prochaine ouverture */ }
    };
    await Promise.all([lire(this.genres, "/decouverte/genres"), lire(this.plateformes, "/decouverte/plateformes")]);
    if (this.page === "decouvrir" && this.filtres.decouvrir.rubrique === "regles") this.dessiner();
  }

  // Événements --------------------
  async clic(e) {
    if (e.target === this.dialogue) { this.dialogue.close(); return; }
    const b = e.target.closest("[data-a]");
    if (!b || b.disabled) return;
    const { a, v } = b.dataset;
    const f = this.filtres[this.page];
    switch (a) {
      case "page": this.dialogue.close(); this.aller(v); break;
      case "menu": this.dispatchEvent(new CustomEvent("hass-toggle-menu", { bubbles: true, composed: true })); break;
      case "fermer": this.dialogue.close(); break;
      case "quitter": this._hote.quitter?.(); break;
      case "recharger": this.actualiser(); this.charger(); break;
      case "filtre": f[b.dataset.champ] = f[b.dataset.champ] === v && b.dataset.bascule ? "" : v; if ("page" in f) f.page = 1;
        if (this.page === "decouvrir") { f.q = ""; if (b.dataset.champ === "app" && f.rubrique === "sagas") f.rubrique = "tendances";
          if (b.dataset.champ === "app") Object.assign(f.regles, { genres: [], genres_exclus: [], plateformes: [] });
          this.chargerChoix(f.app); }
        this.coches.clear(); this.charger(); break;
      case "feuille": f.page = Number(v); this.charger(); this.zone.focus(); this.ownerDocument.defaultView.scrollTo(0, 0); break;
      case "effacer": Object.assign(f, { q: "", app: "", situation: "", resolution: "", page: 1 }); this.charger(); break;
      case "resolution": this.filtres.mediatheque = { q: "", app: "", situation: "", resolution: v === "inconnue" ? "" : v,
        tri: "titre", page: 1 }; this.aller("mediatheque"); break;
      case "fiche": this.ouvrirFiche(v); break;
      case "titre": this.ouvrirTitre(b.dataset.app, v); break;
      case "ajouter": this.ajouter(b); break;
      case "masquer": this.masquer(b); break;
      case "ameliorer": this.ameliorer(b); break;
      case "analyser": this.agir(b, "POST", `/medias/${v}/analyser`, {}); break;
      case "audit": if (await this.confirmer("Analyser la médiathèque ?",
        "Cinema relit les fichiers nouveaux ou modifiés. Rien n'est changé, mais cela peut durer.", "Analyser")) {
        this.agir(b, "POST", "/audit", {});
      } break;
      case "palier": this.palier(b); break;
      case "decider": this.decider(b, v, [b.dataset]); break;
      case "lot": this.decider(b, v, [...this.coches.values()]); break;
      case "liste-neuve": this.editerListe(null); break;
      case "liste-modifier": this.editerListe(Number(v)); break;
      case "liste-voir": this.voirListe(Number(v)); break;
      case "liste-actualiser": this.agir(b, "POST", `/listes/${v}/actualiser`, {}); break;
      case "liste-actif": if (await this.agir(b, "PUT", `/listes/${v}`, { actif: b.getAttribute("aria-checked") !== "true" })) {
        this.charger("listes", { silencieux: true });
      } break;
      case "liste-supprimer": this.supprimerListe(b, v); break;
      case "genres": case "genres_exclus": case "plateformes": this.basculer(b); break;
      case "liste-filtres": this.listeDepuisFiltres(); break;
      case "ajouts": this.reglerAjouts(b); break;
      case "apercu": this.apercu(b); break;
      case "oui": { const r = this._reponse; this._reponse = null; this.dialogue.close(); r?.(true); break; }
      default:
    }
  }

  saisie(e) {
    if (e.target.dataset.champ !== "q") return;
    clearTimeout(this._frappe);
    const f = this.filtres[this.page];
    const texte = e.target.value.trim(); // l'événement perd sa cible une fois traité
    this._frappe = setTimeout(() => {
      f.q = texte;
      if ("page" in f) f.page = 1;
      this.charger();
    }, 350);
  }

  changement(e) {
    const { champ, coche } = e.target.dataset;
    const filtres = e.target.closest('[data-f="filtres"]');
    if (filtres) this.lireFiltres(filtres);
    else if (coche) {
      if (e.target.checked) this.coches.set(coche, { ...e.target.dataset }); else this.coches.delete(coche);
      this.dessiner();
    } else if (champ === "source") {
      this.lireListe();
      this.dessinerListe();
      this.dialogue.querySelector('[data-champ="source"]').focus();
    } else if (champ === "app-liste") {
      this.lireListe();
      Object.assign(this.brouillon.regles, { genres: [], genres_exclus: [], plateformes: [] });
      this.chargerChoix(this.brouillon.app).then(() => this.dessinerListe());
    } else if (champ && champ !== "q" && this.filtres[this.page]) {
      const f = this.filtres[this.page];
      f[champ] = e.target.value;
      if ("page" in f) f.page = 1;
      this.charger();
    }
  }

  envoi(formulaire) {
    if (formulaire.dataset.f === "liste") this.enregistrerListe(formulaire);
    else if (formulaire.dataset.f === "filtres") { this.lireFiltres(formulaire); this.charger(); }
    else if (formulaire.dataset.f === "limite") this.reglerLimite(formulaire);
  }

  // Filtres --------------------
  /* Un genre ne peut pas être demandé et exclu à la fois : le dernier choix l'emporte. */
  basculer(b) {
    const actif = b.getAttribute("aria-pressed") !== "true";
    b.setAttribute("aria-pressed", String(actif));
    const form = b.closest("form");
    const oppose = { genres: "genres_exclus", genres_exclus: "genres" }[b.dataset.a];
    if (actif && oppose) form.querySelector(`[data-a="${oppose}"][data-v="${b.dataset.v}"]`)?.setAttribute("aria-pressed", "false");
    if (form.dataset.f === "filtres") this.lireFiltres(form);
  }

  lireRegles(form, regles) {
    const champs = Object.fromEntries(new FormData(form));
    for (const nom of ["note_min", "votes_min", "annee_min", "annee_max", "sortie_max_jours"]) regles[nom] = Number(champs[nom] || 0);
    regles.public = champs.public || "tous";
    regles.langues = (champs.langues || "").split(/[\s,;]+/).filter(Boolean).map((x) => x.toLowerCase());
    if (champs.tri) regles.tri = champs.tri;
    for (const nom of ["genres", "genres_exclus", "plateformes"]) {
      const puces = [...form.querySelectorAll(`[data-a="${nom}"]`)];
      if (puces.length) regles[nom] = puces.filter((x) => x.getAttribute("aria-pressed") === "true").map((x) => Number(x.dataset.v));
    }
  }

  lireFiltres(form) {
    const f = this.filtres.decouvrir;
    this.lireRegles(form, f.regles);
    f.absents = form.elements.absents.checked;
  }

  champsRegles(r, app, avecTri) {
    const nombreChamp = (nom, texte, min, max, pas = 1) => h`<label>${texte}<input class="champ" type="number" name="${nom}" data-regle="${nom}"
      value="${r[nom] || ""}" min="${min}" max="${max}" step="${pas}"></label>`;
    const puces = (nom, valeurs) => h`<div class="puces">${valeurs.map((x) => h`<button type="button" class="puce" data-a="${nom}" data-v="${x.id}"
      aria-pressed="${String(r[nom].includes(x.id))}">${x.nom}</button>`)}</div>`;
    const genres = this.genres[app]?.genres || [];
    const plateformes = (this.plateformes[app]?.plateformes || []).filter((x, i) => i < 14 || x.suivie || r.plateformes.includes(x.id));
    const sorties = SORTIES.some(([v]) => v === r.sortie_max_jours) ? SORTIES : [...SORTIES, [r.sortie_max_jours, `Depuis ${n(r.sortie_max_jours)} jours`]];
    return h`<fieldset class="large"><legend>Genres <span class="discret">(aucun : tous)</span></legend>${puces("genres", genres)}</fieldset>
      <details class="large" ${r.genres_exclus.length ? new Sur("open") : ""}><summary>Exclure des genres</summary>${puces("genres_exclus", genres)}</details>
      ${plateformes.length ? h`<details class="large" ${r.plateformes.length ? new Sur("open") : ""}><summary>Disponible sur une plateforme</summary>${puces("plateformes", plateformes)}</details>` : ""}
      ${nombreChamp("note_min", "Note minimale (sur 10)", 0, 10, 0.1)}${nombreChamp("votes_min", "Votes au moins", 0, 100000)}
      ${nombreChamp("annee_min", "À partir de l'année", 1870, 2100)}${nombreChamp("annee_max", "Jusqu'à l'année", 1870, 2100)}
      <label>Sortie<select class="champ" name="sortie_max_jours" data-regle="sortie">${this.options(sorties, r.sortie_max_jours)}</select></label>
      <label>Public<select class="champ" name="public" data-regle="public">${this.options([["tous", "Tous"], ["enfants", "Enfants et famille"], ["adultes", "Adultes"]], r.public)}</select></label>
      <label>Langues originales<input class="champ" name="langues" data-regle="langues" value="${r.langues.join(", ")}" placeholder="fr, en (vide : toutes)"></label>
      ${avecTri ? h`<label>Trier par<select class="champ" name="tri" data-regle="tri">${this.options(Object.entries(TRIS), r.tri)}</select></label>` : ""}`;
  }

  async listeDepuisFiltres() {
    const f = this.filtres.decouvrir;
    this.brouillon = { ...structuredClone(LISTE_NEUVE), app: f.app, regles: structuredClone(f.regles) };
    await this.chargerChoix(f.app);
    this.dessinerListe();
  }

  // Ajouts automatiques --------------------
  async reglerAjouts(b) {
    const actif = b.dataset.v === "1";
    if (actif && !(await this.confirmer("Autoriser les ajouts ?",
      "Vous pourrez ajouter des titres à Radarr et Sonarr, et vos listes le feront selon leur réglage.", "Autoriser"))) return;
    if (await this.agir(null, "POST", "/decouverte/reglages", { actif })) this.charger(this.page, { silencieux: true });
  }

  async reglerLimite(formulaire) {
    const recu = await this.agir(formulaire.querySelector("button"), "POST", "/decouverte/reglages",
      { ajouts_jour: Number(formulaire.elements.ajouts_jour.value || 0) });
    if (!recu) return;
    this.annoncer("Limite quotidienne enregistrée", "ok");
    this.charger("listes", { silencieux: true });
  }

  confirmer(titre, texte, oui, danger = false) {
    this.fiche = null;
    this._reponse?.(false);
    return new Promise((reponse) => {
      this.ouvrir(h`<div class="dialogue"><h2 id="titre-dialogue">${titre}</h2><p style="margin:10px 0 20px">${texte}</p>
        <div class="rangee" style="justify-content:flex-end"><button class="bouton" data-a="fermer">Annuler</button>
        <button class="bouton ${danger ? "danger" : "fort"}" data-a="oui">${oui}</button></div></div>`, true);
      this._reponse = reponse;
    });
  }

  ouvrir(contenu, petit = false) {
    const place = this.dialogue.scrollTop;
    this.dialogue.className = petit ? "petit-dialogue" : "";
    this.dialogue.innerHTML = valeur(contenu);
    if (!this.dialogue.open) { this.dialogue.showModal(); return; }
    this.dialogue.scrollTop = place;
    // Contenu remplacé sous le lecteur : le focus reste dans la boîte.
    (this.dialogue.querySelector("[autofocus], .fermer") || this.dialogue).focus({ preventScroll: true });
  }

  // Actions --------------------
  async ouvrirFiche(cle) {
    this.fiche = { cle };
    if (!this.dialogue.open) this.ouvrir(this.squeletteFiche());
    try {
      const f = await this.appeler("GET", `/medias/${cle}`);
      if (this.fiche?.cle !== cle) return;
      this.fiche = f;
      this.ouvrir(this.vueFiche(f));
    } catch (e) { this.dialogue.close(); this.annoncer(e.message, "erreur"); }
  }

  async ouvrirTitre(app, tmdb) {
    this.fiche = { cle: `${app}:tmdb:${tmdb}` };
    const { cle } = this.fiche;
    this.ouvrir(this.squeletteFiche());
    try {
      const t = await this.appeler("GET", `/decouverte/${app}/${tmdb}`);
      if (this.fiche?.cle === cle) this.ouvrir(this.vueTitre(t));
    } catch (e) { this.dialogue.close(); this.annoncer(e.message, "erreur"); }
  }

  async ajouter(b) {
    const { app, v } = b.dataset;
    const recu = await this.agir(b, "POST", "/decouverte/ajouter", { app, tmdb: Number(v) });
    if (!recu) return;
    this.annoncer(recu.message, "ok", { nom: "Valider", faire: () => { this.dialogue.close(); this.aller("propositions"); } });
    this.marquer(app, v, "propose", "à valider");
    this.dialogue.close();
  }

  async masquer(b) {
    const { app, v, titre } = b.dataset;
    const annuler = b.dataset.annuler === "1";
    if (!(await this.agir(b, "POST", "/decouverte/masquer", { app, tmdb: Number(v), titre, annuler }))) return;
    this.dialogue.close();
    if (annuler) { this.charger(); return; }
    this.marquer(app, v, "ignore", "masqué");
    this.annoncer(`« ${titre} » ne sera plus proposé`, "ok", { nom: "Annuler", faire: async () => {
      if (await this.agir(null, "POST", "/decouverte/masquer", { app, tmdb: Number(v), annuler: true })) this.charger();
    } });
  }

  marquer(app, tmdb, presence, libelle) {
    const d = this.donnees.decouvrir;
    const titres = [...(d?.titres || []), ...(d?.sagas || []).flatMap((s) => s.titres.concat(s.manquants))];
    for (const t of titres) if (t.app === app && t.tmdb === Number(tmdb)) Object.assign(t, { presence, presence_libelle: libelle });
    this.dessiner();
  }

  async ameliorer(b) {
    const { v, type, nom, titre } = b.dataset;
    const recherche = type.startsWith("recherche_") && type !== "recherche_sous_titres";
    const texte = recherche
      ? `${titre} : une meilleure version sera cherchée et téléchargée. L'actuelle est sauvegardée et contrôlée au remplacement.`
      : `${titre} : l'action porte sur ce média seulement.`;
    const fiche = this.fiche?.cle;
    if (await this.confirmer(`${nom} ?`, texte, "Lancer")) {
      await this.agir(null, "POST", `/medias/${v}/ameliorer`, { action: type });
    } else if (fiche) this.ouvrirFiche(fiche);
  }

  async palier(b) {
    const actif = b.getAttribute("aria-checked") !== "true";
    if (actif && !(await this.confirmer("Autoriser ces améliorations ?",
      `${b.dataset.nom}. Cinema pourra les lancer seul, dans les limites de la configuration.`, "Autoriser"))) return;
    if (await this.agir(b, "POST", "/ameliorations/paliers", { palier: b.dataset.v, actif })) {
      this.charger("ameliorer", { silencieux: true });
    }
  }

  async decider(b, action, elements) {
    const choix = elements.map((x) => ({ id: Number(x.id), jeton: x.jeton }));
    const corps = b.dataset.a === "lot" ? { action: `${action}_lot`, elements: choix } : { action, ...choix[0] };
    const recu = await this.agir(b, "POST", "/propositions/decision", corps);
    if (!recu) return;
    const rates = recu.resultats.filter((r) => r.statut !== "applique");
    if (rates.length) this.annoncer(`${pluriel(rates.length, "décision non appliquée", "décisions non appliquées")} : ${rates[0].message}`, "attention");
    else this.annoncer(choix.length > 1 ? `${choix.length} décisions enregistrées` : recu.resultats[0].message || "Décision enregistrée", "ok");
    this.coches.clear();
    this.charger("propositions", { silencieux: true });
  }

  async editerListe(id) {
    const existante = id ? this.donnees.listes?.listes.find((x) => x.id === id) : null;
    this.brouillon = structuredClone(existante || LISTE_NEUVE);
    this.brouillon.regles = { ...structuredClone(REGLES), ...this.brouillon.regles };
    await this.chargerChoix(this.brouillon.app);
    this.dessinerListe();
  }

  lireListe() {
    const form = this.dialogue.querySelector("form");
    const champs = Object.fromEntries(new FormData(form));
    const l = this.brouillon;
    const entier = (x) => (x === undefined || x === "" ? 0 : Number(x));
    Object.assign(l, { nom: champs.nom, source: champs.source, app: champs.app || l.app, mode: champs.mode,
      frequence_heures: entier(champs.frequence_heures) || 24, plafond: entier(champs.plafond) || 5,
      taille: entier(champs.taille) || 40 });
    if ("reference" in champs) l.reference = champs.reference;
    if (l.source === "saga") l.app = "radarr";
    this.lireRegles(form, l.regles);
    const { nom, source, app, mode, frequence_heures, plafond, taille, regles } = l;
    return { nom, source, app, mode, frequence_heures, plafond, taille, regles,
      reference: REFERENCES[source] ? l.reference || null : null };
  }

  async apercu(b) {
    const recu = await this.agir(b, "POST", "/listes/apercu", this.lireListe());
    const zone = this.dialogue.querySelector(".resultat-apercu");
    if (!recu || !zone) return;
    zone.innerHTML = valeur(h`<h3>${pluriel(recu.titres.length, "titre retenu", "titres retenus")}, dont ${n(recu.nouveaux)} absents
      de la médiathèque</h3><div class="apercu">${recu.titres.slice(0, 14).map((t) => this.image(t.affiche, t.titre))}</div>`);
    zone.scrollIntoView({ block: "nearest" });
  }

  async enregistrerListe(formulaire) {
    const corps = this.lireListe();
    const { id } = this.brouillon;
    const { brouillon } = this;
    const avant = this.donnees.listes?.listes.find((x) => x.id === id)?.mode;
    let b = formulaire.querySelector('[type="submit"]');
    if (corps.mode === "telecharger" && avant !== "telecharger") {
      if (!(await this.confirmer("Télécharger automatiquement ?",
        `Les titres de « ${corps.nom} » seront cherchés et téléchargés sans validation : ${corps.plafond} au plus par actualisation, dans la limite quotidienne.`,
        "Autoriser"))) { this.brouillon = brouillon; this.dessinerListe(); return; }
      this.brouillon = brouillon;
      this.dessinerListe(); // rouvre le formulaire : rien n'est perdu si l'enregistrement échoue
      b = this.dialogue.querySelector('[type="submit"]');
    }
    const recu = await this.agir(b, id ? "PUT" : "POST", id ? `/listes/${id}` : "/listes", corps);
    if (!recu) return;
    this.dialogue.close();
    this.annoncer(`Liste « ${recu.nom} » enregistrée`, "ok");
    if (this.page === "listes") this.charger("listes", { silencieux: true }); else this.aller("listes");
  }

  async supprimerListe(b, id) {
    const { nom } = b.dataset;
    if (!(await this.confirmer(`Supprimer « ${nom} » ?`, "Les médias déjà ajoutés sont conservés.", "Supprimer", true))) return;
    if (await this.agir(null, "DELETE", `/listes/${id}`)) this.charger("listes", { silencieux: true });
  }

  async voirListe(id) {
    this.ouvrir(this.squeletteFiche());
    try {
      const l = await this.appeler("GET", `/listes/${id}`);
      this.ouvrir(h`${this.croix()}<div class="dialogue"><h2 id="titre-dialogue">${l.nom}</h2>
        <p class="discret" style="margin:4px 0 18px">${l.source_libelle} · ${pluriel(l.titres.length, "titre", "titres")}</p>
        ${l.titres.length ? h`<div class="affiches">${l.titres.map((t) => this.vignetteTitre(t))}</div>`
          : this.vide("Aucun titre pour l'instant", "La liste se remplit à sa prochaine actualisation.")}</div>`);
    } catch (e) { this.dialogue.close(); this.annoncer(e.message, "erreur"); }
  }

  // Dessin --------------------
  dessinerNav() {
    const actuelle = PARENTS[this.page] || this.page;
    const r = this.resume;
    const compte = { decouvrir: r?.propositions.a_valider, telechargements: r?.telechargements.alertes };
    const nav = this.shadowRoot.querySelector(".nav");
    this.remplacer(nav, h`${PAGES.map((p) => h`<button data-a="page" data-v="${p.cle}"
      ${p.cle === actuelle ? new Sur('aria-current="page"') : ""}>${icone(p.cle)}<span class="long">${p.nom}</span><span
      class="court">${p.court}</span>${compte[p.cle] ? h`<span class="masque">, ${n(compte[p.cle])} en attente</span>` : ""}</button>`)}`);
    const op = r?.operations[0];
    this.remplacer(this.shadowRoot.querySelector(".encours"),
      op ? h`<i class="tourne"></i><span>${op.libelle}${r.operations.length > 1 ? ` (+${r.operations.length - 1})` : ""}</span>` : h``);
    this.remplacer(this.shadowRoot.querySelector(".fin"),
      this._hote?.quitter ? h`<button class="lien" data-a="quitter">Déconnexion</button>` : h``);
  }

  /* Remplace seulement ce qui a changé et rend le focus à l'élément équivalent. */
  remplacer(zone, contenu) {
    const texte = valeur(contenu);
    if (zone._texte === texte) return;
    zone._texte = texte;
    const actif = this.shadowRoot.activeElement;
    const cle = actif && zone.contains(actif) ? actif.dataset : null;
    const place = cle && actif.selectionStart;
    const saisi = cle && actif.tagName === "INPUT" && actif.type === "search" ? actif.value : null;
    zone.innerHTML = texte;
    if (!cle) return;
    const nouveau = [...zone.querySelectorAll("[data-a], [data-champ], [data-coche], [data-regle]")].find((x) =>
      Object.keys(cle).every((k) => x.dataset[k] === cle[k]));
    if (!nouveau) return;
    nouveau.focus({ preventScroll: true });
    if (saisi !== null) { nouveau.value = saisi; nouveau.setSelectionRange(place, place); }
  }

  dessiner() {
    if (!this.zone) return;
    const vues = { accueil: () => this.vueAccueil(), mediatheque: () => this.vueMediatheque(), ameliorer: () => this.vueAmeliorer(),
      decouvrir: () => this.vueDecouvrir(), propositions: () => this.vuePropositions(), listes: () => this.vueListes(),
      telechargements: () => this.vueTelechargements(), systeme: () => this.vueSysteme() };
    const panne = this.panne ? h`<div class="bandeau" role="alert"><span class="t-erreur">${icone("erreur")}</span><div>
      <strong>Cinema ne répond pas.</strong> <span class="discret">${this.panne.message} Nouvel essai automatique.</span></div>
      <button class="lien" data-a="recharger">Réessayer</button></div>` : "";
    this.remplacer(this.zone, h`${panne}${vues[this.page]()}`);
    this.zone.setAttribute("aria-busy", String(Boolean(this.chemin(this.page) && !this.donnees[this.page] && !this.erreurs[this.page])));
  }

  etat(cle, contenu, squelette) {
    if (this.erreurs[cle]) return this.vide("Impossible d'afficher cette page", this.erreurs[cle].message + (this.erreurs[cle].conseil ? ` ${this.erreurs[cle].conseil}` : ""),
      h`<button class="bouton" data-a="recharger">${icone("relancer")}Réessayer</button>`, "attention");
    const d = this.donnees[cle];
    return d ? contenu(d) : squelette;
  }

  vide(titre, texte = "", suite = "", signe = "film") {
    return h`<div class="vide">${icone(signe)}<h3>${titre}</h3><p>${texte}</p>${suite}</div>`;
  }

  image(url, titre) {
    const source = affiche(url);
    return h`<span class="image"><span class="secours">${icone("film")}<span>${titre}</span></span>${source
      ? h`<img src="${source}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer">` : ""}</span>`;
  }

  croix() { return h`<button class="bouton rond fermer" data-a="fermer" aria-label="Fermer">${icone("fermer")}</button>`; }
  squeletteAffiches() {
    return h`<div class="affiches" aria-hidden="true">${Array.from({ length: 12 }, () => h`<div class="os" style="aspect-ratio:2/3"></div>`)}</div>`;
  }
  squeletteLignes(v = 6) { return h`<div class="pile" aria-hidden="true">${Array.from({ length: v }, () => h`<div class="os" style="height:64px"></div>`)}</div>`; }
  squeletteFiche() {
    return h`${this.croix()}<div class="dialogue"><h2 id="titre-dialogue" class="masque">Chargement</h2><div class="fiche">
      <div class="os" style="aspect-ratio:2/3"></div><div>${this.squeletteLignes(4)}</div></div></div>`;
  }

  choix(champ, valeurs, actuelle, nom) {
    return h`<div class="choix" role="group" aria-label="${nom}">${valeurs.map(([v, t]) => h`<button data-a="filtre" data-champ="${champ}"
      data-v="${v}" aria-pressed="${String(v === actuelle)}">${t}</button>`)}</div>`;
  }
  liste(champ, valeurs, actuelle, nom) {
    return h`<select class="champ" data-champ="${champ}" aria-label="${nom}">${this.options(valeurs, actuelle)}</select>`;
  }
  options(valeurs, actuelle) {
    return valeurs.map(([v, t]) => h`<option value="${v}" ${String(v) === String(actuelle) ? new Sur("selected") : ""}>${t}</option>`);
  }
  recherche(texte, invite) {
    return h`<div class="recherche">${icone("chercher")}<input class="champ" type="search" data-champ="q" value="${texte}"
      placeholder="${invite}" aria-label="${invite}" autocomplete="off"></div>`;
  }
  pages(d) {
    if (d.pages < 2) return "";
    return h`<nav class="pages" aria-label="Pages de résultats"><button class="bouton" data-a="feuille" data-v="${d.page - 1}"
      ${d.page <= 1 ? new Sur("disabled") : ""}>Précédent</button><span>Page ${n(d.page)} sur ${n(d.pages)}</span><button class="bouton"
      data-a="feuille" data-v="${d.page + 1}" ${d.page >= d.pages ? new Sur("disabled") : ""}>Suivant</button></nav>`;
  }

  qualite(q) {
    const langues = (q?.langues || []).map((x) => x.toUpperCase()).join("+");
    return [q?.resolution === "2160p" ? "4K" : q?.resolution, q?.dynamique, q?.audio, langues].filter(Boolean).join(" · ");
  }
  situation(cle, texte) {
    const [ton, signe] = GRAVES.has(cle) ? ["erreur", "erreur"] : A_REVOIR.has(cle) ? ["attention", "ameliorer"]
      : ["conforme", "optimal"].includes(cle) ? ["ok", "ok"] : ["", "info"];
    return h`<span class="etat ${ton ? `t-${ton}` : "discret"}">${icone(signe)}${majuscule(texte)}</span>`;
  }

  vueAccueil() {
    const r = this.resume;
    if (!r) return this.panne ? "" : h`<h1 class="masque">Accueil</h1>${this.squeletteLignes(5)}`;
    const m = r.mediatheque;
    const total = Object.values(m.resolutions || {});
    const plus = Math.max(1, ...total);
    const aide = { erreur: "erreur", attention: "attention", info: "info" };
    return h`<h1 class="masque">Accueil</h1><div class="deux"><section class="carte"><div class="entete"><h2>À faire maintenant</h2></div>
      ${r.points.length ? h`<ul class="liste">${r.points.map((p) => h`<li><button class="point" data-a="page"
        data-v="${p.cle === "critiques" ? "mediatheque/critique" : p.page}"><span class="t-${p.niveau}">${icone(aide[p.niveau])}</span><div>
        <h3>${p.titre}</h3>${p.detail ? h`<p class="petit discret">${p.detail}</p>` : ""}</div>${icone("suivant")}</button></li>`)}</ul>`
        : this.vide("Tout est en ordre", "Aucune décision ni réparation en attente.", "", "ok")}</section>
      <div class="pile"><section class="carte"><div class="entete"><h2>Médiathèque</h2>
        <button class="lien" data-a="page" data-v="mediatheque">Parcourir${icone("suivant")}</button></div>
        <p style="margin-bottom:14px">${pluriel(m.films, "film", "films")}, ${pluriel(m.series, "série", "séries")}</p>
        ${total.length ? h`<h3 class="petit discret" id="titre-res">Fichiers par résolution réelle</h3><div class="barres" role="group" aria-labelledby="titre-res">
          ${RESOLUTIONS.filter(([k]) => m.resolutions[k]).map(([k, t]) => h`<button data-a="resolution" data-v="${k}" aria-label="${t} : ${n(m.resolutions[k])} fichiers">
          <span>${t}</span><span><i style="width:${(100 * m.resolutions[k]) / plus}%"></i></span><b>${n(m.resolutions[k])}</b></button>`)}</div>`
          : h`<p class="discret">Aucun fichier analysé. <button class="lien" data-a="audit">Lancer la première analyse</button></p>`}
        ${r.audit ? h`<p class="petit ${r.audit.alerte ? "t-attention" : "discret"}" style="margin-top:12px">${majuscule(r.audit.message)}</p>` : ""}</section>
      <section class="carte"><div class="entete"><h2>Stockage</h2></div>${this.stockage(r.stockage)}</section></div></div>`;
  }

  stockage(disques) {
    const lignes = Object.entries(disques || {});
    if (!lignes.length) return h`<p class="discret">Aucun disque configuré.</p>`;
    return h`<ul class="pile">${lignes.map(([nom, d]) => {
      if (d.etat) return h`<li><strong>${nom}</strong><br><span class="etat t-erreur">${icone("erreur")}${majuscule(d.etat)}</span></li>`;
      const plein = d.occupation >= 95;
      return h`<li><div style="display:flex;justify-content:space-between;gap:12px"><strong style="overflow-wrap:anywhere">${nom}</strong>
        <span class="chiffre">${d.occupation} %</span></div><div class="jauge ${plein ? "pleine" : ""}" role="img" aria-label="${d.occupation} % occupé"><i style="width:${d.occupation}%"></i></div>
        <span class="petit discret">${octets(d.libre_go * 1e9)} libres sur ${octets(d.total_go * 1e9)}</span>
        ${plein ? h` <span class="etat t-erreur">${icone("erreur")}Presque plein</span>` : ""}</li>`;
    })}</ul>`;
  }

  vueMediatheque() {
    const f = this.filtres.mediatheque;
    const m = this.resume?.mediatheque;
    const filtre = f.q || f.app || f.situation || f.resolution;
    const situations = Object.entries(m?.libelles || {}).filter(([k]) => m.situations[k] || k === f.situation);
    return h`<div class="entete"><h1>Médiathèque</h1><button class="bouton" data-a="audit">${icone("relancer")}Analyser</button></div>
      <div class="rangee" style="margin-bottom:18px">${this.recherche(f.q, "Chercher un film ou une série")}
      ${this.choix("app", [["", "Tout"], ["radarr", "Films"], ["sonarr", "Séries"]], f.app, "Type")}
      ${this.liste("situation", [["", "Toutes situations"], ...situations.map(([k, t]) => [k, `${majuscule(t)}${m.situations[k] ? ` (${n(m.situations[k])})` : ""}`])], f.situation, "Situation")}
      ${this.liste("resolution", [["", "Toutes résolutions"], ...RESOLUTIONS.slice(0, 4)], f.resolution, "Résolution")}
      ${this.liste("tri", [["titre", "Titre"], ["ajout", "Derniers ajouts"], ["gain", "Gain possible"], ["note", "Note"], ["gravite", "Gravité"]], f.tri, "Trier par")}</div>
      ${this.etat("mediatheque", (d) => h`<p class="discret petit" role="status" style="margin-bottom:12px">${pluriel(d.total, "titre", "titres")}
        ${filtre ? h` · <button class="lien" data-a="effacer">Effacer les filtres</button>` : ""}</p>
        ${Object.entries(d.erreurs || {}).map(([app, e]) => h`<div class="bandeau"><span class="t-attention">${icone("attention")}</span><div>${app} indisponible : dernières données connues affichées. ${e}</div></div>`)}
        ${d.elements.length ? h`<div class="affiches">${d.elements.map((x) => h`<div class="vignette"><button class="ouvrir" data-a="fiche" data-v="${x.cle}">
          ${this.image(x.affiche, x.titre)}<h3>${x.titre}</h3><span class="petit discret">${x.annee}${x.annee && this.qualite(x.qualite) ? " · " : ""}${this.qualite(x.qualite)}</span><br>
          ${this.situation(x.situation, x.situation_libelle)}</button></div>`)}</div>${this.pages(d)}`
          : this.vide("Aucun titre", filtre ? "Aucun titre ne correspond à ces filtres." : "Radarr et Sonarr ne contiennent aucun média.")}`,
      this.squeletteAffiches())}`;
  }

  boutonAction(a, cle, titre) {
    return h`<button class="bouton" data-a="ameliorer" data-v="${cle}" data-type="${a.type}" data-nom="${a.libelle}" data-titre="${titre}">Lancer</button>`;
  }

  vueAmeliorer() {
    const f = this.filtres.ameliorer;
    return h`<div class="entete"><h1>Améliorer</h1></div>${this.etat("ameliorer", (d) => h`
      <section class="carte"><div class="entete"><div><h2>Automatique</h2><p class="petit discret">Un palier autorisé est traité sans vous, dans les limites et avec les sauvegardes configurées.</p></div></div>
      <div class="liste">${d.paliers.map((p) => h`<div class="palier"><div><h3>${p.libelle}</h3><p class="petit discret">
        ${pluriel(this.resume?.mediatheque.ameliorations?.[p.cle] || 0, "amélioration possible", "améliorations possibles")}${p.actif ? (p.automatique ? " · traité automatiquement" : " · autorisé, tâche planifiée inactive") : ""}</p></div>
        <button class="interrupteur" role="switch" aria-checked="${String(p.actif)}" aria-label="${p.libelle}" data-a="palier" data-v="${p.cle}" data-nom="${p.libelle}"></button></div>`)}</div></section>
      <section><div class="entete"><h2>${pluriel(d.total, "amélioration possible", "améliorations possibles")}</h2><div class="rangee">
        ${this.liste("palier", [["", "Tous les paliers"], ["pistes", "Pistes"], ["sous_titres", "Sous-titres"], ["recherches", "Meilleure version"]], f.palier, "Palier")}
        ${this.choix("app", [["", "Tout"], ["radarr", "Films"], ["sonarr", "Séries"]], f.app, "Type")}</div></div>
      ${d.elements.length ? h`<div class="carte liste">${d.elements.map((x) => h`<div class="ligne">${this.image(x.affiche, "")}<div>
        <button class="titre" data-a="fiche" data-v="${x.cle}">${x.titre}${x.annee ? ` (${x.annee})` : ""}</button>
        <p class="petit">${x.libelle}${x.nombre > 1 ? ` · ${n(x.nombre)} fichiers` : ""}</p>
        <p class="petit discret">${this.qualite(x.qualite)}${x.motifs?.length ? ` · ${x.motifs[0]}` : ""}</p></div>
        <div class="rangee"><span class="petit discret" title="Ordre de traitement, de 0 à 100">Gain <b class="gain chiffre">${n(x.gain)}</b></span>${this.boutonAction(x, x.cle, x.titre)}</div></div>`)}</div>${this.pages(d)}`
        : this.vide("Rien à améliorer", "Tous les médias analysés respectent vos objectifs.", "", "ok")}</section>`, this.squeletteLignes())}`;
  }

  volets() {
    const attente = this.resume?.propositions.a_valider;
    return h`<h1 class="masque">Découvrir</h1><nav class="volets" aria-label="Découvrir">${VOLETS.map(([k, t]) => h`<button data-a="page" data-v="${k}"
      ${k === this.page ? new Sur('aria-current="page"') : ""}>${t}${k === "propositions" && attente ? ` (${n(attente)})` : ""}</button>`)}</nav>`;
  }

  vignetteTitre(t) {
    const absent = t.presence === "absent";
    return h`<div class="vignette"><button class="ouvrir" data-a="${t.cle_media && t.presence === "present" ? "fiche" : "titre"}" data-app="${t.app}"
      data-v="${t.cle_media && t.presence === "present" ? t.cle_media : t.tmdb}"><span style="position:relative;display:block">${this.image(t.affiche, t.titre)}
      ${absent ? "" : h`<span class="sceau">${majuscule(t.presence_libelle)}</span>`}</span><h3>${t.titre}</h3>
      <span class="petit discret">${[t.annee, t.note ? `${nombre.format(t.note)}/10` : ""].filter(Boolean).join(" · ")}</span>
      ${t.raison ? h`<p class="petit discret coupe">${t.raison}</p>` : ""}</button>
      ${absent && this.ajoutActif() ? h`<button class="bouton rond ajout" data-a="ajouter" data-app="${t.app}" data-v="${t.tmdb}"
        aria-label="Ajouter ${t.titre} à valider" title="Ajouter à valider">${icone("plus")}</button>` : ""}</div>`;
  }

  ajoutActif() { return Boolean(this.resume?.decouverte.actif) && !this.resume.lecture_seule; }

  vueDecouvrir() {
    const f = this.filtres.decouvrir;
    const rubriques = RUBRIQUES.filter(([k]) => k !== "sagas" || f.app === "radarr");
    const filtrer = !f.q && f.rubrique === "regles";
    return h`${this.volets()}<div class="rangee" style="margin-bottom:14px">${this.choix("app", [["radarr", "Films"], ["sonarr", "Séries"]], f.app, "Type")}
      ${this.recherche(f.q, f.app === "radarr" ? "Chercher un film sur TMDB" : "Chercher une série sur TMDB")}</div>
      <div class="puces" style="margin-bottom:22px">${rubriques.map(([k, t]) => h`<button class="puce" data-a="filtre" data-champ="rubrique" data-v="${k}"
        aria-pressed="${String(!f.q && k === f.rubrique)}">${t}</button>`)}</div>
      ${this.resume && !this.resume.decouverte.actif ? h`<div class="bandeau"><span class="t-info">${icone("info")}</span><div>Consultation seule : aucun titre ne peut être ajouté.</div>
        ${this.resume.lecture_seule ? "" : h`<button class="bouton" data-a="ajouts" data-v="1">Autoriser les ajouts</button>`}</div>` : ""}
      ${filtrer ? h`<form class="carte" data-f="filtres" style="margin-bottom:22px"><div class="formulaire" style="margin-top:0">${this.champsRegles(f.regles, f.app, true)}
        <label class="large" style="display:flex;align-items:center;gap:8px"><input type="checkbox" name="absents" data-regle="absents" style="width:24px;height:24px"
          ${f.absents ? new Sur("checked") : ""}>Masquer les titres déjà connus de la médiathèque</label></div>
        <div class="rangee" style="justify-content:flex-end"><button type="button" class="bouton" data-a="liste-filtres">${icone("plus")}En faire une liste</button>
          <button class="bouton fort" type="submit">Afficher</button></div></form>` : ""}
      ${this.etat("decouvrir", (d) => (d.sagas ? this.sagas(d.sagas) : d.titres.length
        ? h`<div class="affiches">${d.titres.map((t) => this.vignetteTitre(t))}</div>`
        : this.vide("Aucun titre", f.q ? `Aucun résultat pour « ${f.q} ».` : f.rubrique === "recommandations"
          ? "Les recommandations apparaissent dès que la médiathèque contient des titres notés." : filtrer ? "Aucun titre ne correspond : élargir les filtres." : "Rien à proposer dans cette rubrique.")), this.squeletteAffiches())}
      <p class="petit discret" style="margin-top:28px">Données et affiches fournies par TMDB. Cinema utilise l'API de TMDB mais n'est ni approuvé ni certifié par TMDB.</p>`;
  }

  sagas(sagas) {
    if (!sagas.length) return this.vide("Aucune saga incomplète", "Toutes les sagas commencées sont complètes.", "", "ok");
    return h`${sagas.map((s) => h`<section><div class="entete"><h2>${s.titre}</h2><span class="discret petit">${n(s.presents)} sur ${n(s.sortis)} dans la médiathèque</span></div>
      <div class="affiches">${s.titres.map((t) => this.vignetteTitre(t))}</div></section>`)}`;
  }

  vuePropositions() {
    const f = this.filtres.propositions;
    const filtre = this.liste("etat", [["en_attente_validation", "À valider"], ["refuse_manuel", "Refusées"], ["reporte", "Reportées"], ["tous", "Toutes"]], f.etat, "État");
    return h`${this.volets()}${this.etat("propositions", (d) => h`<div class="entete"><p>${pluriel(d.total, "proposition", "propositions")}</p>${filtre}</div>
      ${d.actif ? "" : h`<div class="bandeau"><span class="t-attention">${icone("attention")}</span><div>La sélection est inactive : les décisions sont enregistrées mais appliquées seulement après activation.</div></div>`}
      ${d.elements.length ? h`<div class="propositions">${d.elements.map((p) => this.proposition(p))}</div>${this.pages(d)}
        ${this.coches.size ? h`<div class="lot" role="group" aria-label="Décision groupée"><strong>${pluriel(this.coches.size, "titre coché", "titres cochés")}</strong><div class="rangee">
          <button class="bouton" data-a="lot" data-v="adulte">Accepter : adultes</button><button class="bouton" data-a="lot" data-v="enfant">Accepter : enfants</button>
          <button class="bouton" data-a="lot" data-v="reporter">Plus tard</button><button class="bouton danger" data-a="lot" data-v="refuser">Refuser</button></div></div>` : ""}`
        : this.vide("Rien à valider", "Les titres ajoutés depuis Découvrir ou par vos listes apparaissent ici.",
          h`<button class="bouton" data-a="page" data-v="decouvrir">Explorer les nouveautés</button>`, "ok")}`, this.squeletteLignes())}`;
  }

  proposition(p) {
    const bouton = (verbe, texte, classe = "") => h`<button class="bouton ${classe}" data-a="decider" data-v="${verbe}" data-id="${p.id}" data-jeton="${p.jeton}">${texte}</button>`;
    const attente = p.etat === "en_attente_validation";
    const [adulte, enfant] = [p.public !== "enfants", p.public === "enfants"].map((x) => (x && p.public_certain ? "fort" : ""));
    return h`<article class="carte proposition">${this.image(p.affiche, p.titre)}<div><div class="tete"><h3>${p.titre}${p.annee ? ` (${p.annee})` : ""}</h3>
      ${attente ? h`<input type="checkbox" data-coche="${p.id}" data-id="${p.id}" data-jeton="${p.jeton}" aria-label="Cocher ${p.titre}" ${this.coches.has(String(p.id)) ? new Sur("checked") : ""}>` : ""}</div>
      <p class="petit discret">${[p.type === "film" ? "Film" : "Série", p.note ? `${nombre.format(p.note)}/10` : "", p.classification, ...p.genres.slice(0, 3)].filter(Boolean).join(" · ")}</p>
      ${p.synopsis ? h`<p class="petit coupe">${p.synopsis}</p>` : ""}${p.listes.length ? h`<p class="petit discret">Proposé par : ${p.listes.join(", ")}</p>` : ""}
      <div class="rangee">${attente ? h`${bouton("adulte", "Adultes", adulte)}${bouton("enfant", "Enfants", enfant)}${bouton("reporter", "Plus tard")}${bouton("refuser", "Refuser", "danger")}`
        : h`<span class="etat discret">${majuscule(p.etat_libelle)}</span>${["refuse_manuel", "reporte"].includes(p.etat) ? bouton("restaurer", "Proposer de nouveau") : ""}`}</div></div></article>`;
  }

  vueListes() {
    const fixe = Boolean(this.resume?.lecture_seule);
    return h`${this.volets()}${this.etat("listes", (d) => h`<section class="carte" style="margin-bottom:22px"><div class="palier"><div><h2>Ajouts automatiques</h2>
        <p class="petit discret">${d.etat.actif ? `Aujourd'hui : ${n(d.etat.ajouts_aujourdhui)} sur ${n(d.etat.ajouts_jour)} au plus, toutes listes confondues.`
          : "Les listes sont tenues à jour, mais rien n'est ajouté."}</p></div>
        <button class="interrupteur" role="switch" aria-checked="${String(d.etat.actif)}" aria-label="Autoriser les ajouts" data-a="ajouts" data-v="${d.etat.actif ? 0 : 1}"
          ${fixe ? new Sur("disabled") : ""}></button></div>
      ${d.etat.actif && !fixe ? h`<form data-f="limite" class="rangee" style="margin-top:12px"><label class="rangee">Ajouts au plus par jour
        <input class="champ" style="width:90px" type="number" name="ajouts_jour" data-regle="ajouts_jour" min="0" max="100" required value="${d.etat.ajouts_jour}"></label>
        <button class="bouton" type="submit">Enregistrer</button></form>` : ""}
      ${d.etat.selection_active ? h`<p class="petit discret" style="margin-top:12px">Téléchargements sans validation : ${n(d.etat.validations_auto_jour)} titres et ${n(d.etat.recherches_jour)} recherches au plus par jour.</p>`
        : h`<p class="petit" style="margin-top:12px"><span class="t-attention">La sélection est inactive : rien ne sera téléchargé.</span> Pour l'activer : <code>cinema config set selection.actif true</code></p>`}</section>
      <div class="entete"><p class="discret">${pluriel(d.listes.length, "liste", "listes")}, actualisées automatiquement</p>
      <button class="bouton fort" data-a="liste-neuve">${icone("plus")}Nouvelle liste</button></div>
      ${d.listes.length ? h`<div class="listes">${d.listes.map((l) => h`<article class="carte liste-carte">
        ${l.affiches.length ? h`<div class="eventail">${l.affiches.map((x) => this.image(x, ""))}</div>` : ""}
        <div style="display:flex;justify-content:space-between;gap:12px"><h3>${l.nom}</h3><button class="interrupteur" role="switch" aria-checked="${String(l.actif)}"
          aria-label="Actualisation automatique de ${l.nom}" data-a="liste-actif" data-v="${l.id}"></button></div>
        <p class="petit discret">${l.app === "radarr" ? "Films" : "Séries"} · ${l.source_libelle} · ${l.mode_libelle}</p>
        ${l.erreur ? h`<p class="etat t-erreur">${icone("erreur")}${l.erreur}</p>` : h`<p class="petit">${l.resultat || "Pas encore actualisée"}${l.derniere_le ? h` <span class="discret">· ${quand(l.derniere_le)}</span>` : ""}</p>`}
        <div class="rangee"><button class="bouton" data-a="liste-voir" data-v="${l.id}">Voir (${n(l.nombre)})</button><button class="bouton" data-a="liste-modifier" data-v="${l.id}">Modifier</button>
          <button class="bouton rond" data-a="liste-actualiser" data-v="${l.id}" aria-label="Actualiser ${l.nom}" title="Actualiser">${icone("relancer")}</button>
          <button class="bouton rond danger" data-a="liste-supprimer" data-v="${l.id}" data-nom="${l.nom}" aria-label="Supprimer ${l.nom}" title="Supprimer">${icone("fermer")}</button></div></article>`)}</div>`
        : this.vide("Aucune liste automatique", "Suivez une liste TMDB, une saga, une personne, ou composez la vôtre par genre, note et année.")}`, this.squeletteLignes(4))}`;
  }

  dessinerListe() {
    const l = this.brouillon;
    const g = this.genres[l.app];
    if (!l) return;
    const nombreChamp = (nom, texte, v, min, max, pas = 1) => h`<label>${texte}<input class="champ" type="number" name="${nom}" value="${v || ""}" min="${min}" max="${max}" step="${pas}"></label>`;
    const sources = Object.entries(g?.sources || { regles: "Règles personnalisées" });
    this.ouvrir(h`${this.croix()}<form data-f="liste"><h2 id="titre-dialogue">${l.id ? "Modifier la liste" : "Nouvelle liste"}</h2><div class="formulaire">
      <label class="large">Nom<input class="champ" name="nom" required maxlength="80" value="${l.nom}" autofocus></label>
      <label>Origine des titres<select class="champ" name="source" data-champ="source">${this.options(sources, l.source)}</select></label>
      <label>Type<select class="champ" name="app" data-champ="app-liste" ${l.source === "saga" ? new Sur("disabled") : ""}>${this.options([["radarr", "Films"], ["sonarr", "Séries"]], l.app)}</select></label>
      ${REFERENCES[l.source] ? h`<label class="large">${REFERENCES[l.source]}<input class="champ" name="reference" required value="${l.reference ?? ""}"></label>` : ""}
      ${this.champsRegles(l.regles, l.app, l.source === "regles")}
      ${nombreChamp("taille", "Titres gardés au plus", l.taille, 1, 200)}
      <label>Titres absents<select class="champ" name="mode">${this.options([["suivre", "Afficher seulement"], ["proposer", "Ajouter à valider"], ["telecharger", "Télécharger automatiquement"]], l.mode)}</select></label>
      ${nombreChamp("plafond", "Ajouts au plus par actualisation", l.plafond, 1, 50)}${nombreChamp("frequence_heures", "Actualiser toutes les (heures)", l.frequence_heures, 6, 720)}</div>
      <p class="petit discret">Sauf en téléchargement automatique, un titre ajouté attend votre validation.</p><div class="resultat-apercu" aria-live="polite" style="margin:14px 0"></div>
      <div class="rangee" style="justify-content:flex-end"><button type="button" class="bouton" data-a="apercu">Aperçu</button><button class="bouton fort" type="submit">Enregistrer</button></div></form>`);
  }

  vueTelechargements() {
    const f = this.filtres.telechargements;
    return h`<div class="entete"><h1>Téléchargements</h1>${this.choix("vue", [["file", "En cours"], ["activite", "Activité récente"]], f.vue, "Vue")}</div>
      ${this.etat("telechargements", (d) => (f.vue === "file" ? this.file(d) : this.activite(d)), this.squeletteLignes())}`;
  }

  file(d) {
    if (d.cartes || !d.etats) return this.squeletteLignes();
    const erreurs = (d.erreurs || []).map((e) => h`<div class="bandeau"><span class="t-attention">${icone("attention")}</span><div>${e}</div></div>`);
    if (!d.elements.length) return h`${erreurs}${this.vide("Aucun téléchargement", "La file de Radarr et Sonarr est vide.", "", "telechargements")}`;
    return h`${erreurs}<p class="discret petit" style="margin-bottom:12px">${pluriel(d.total, "téléchargement", "téléchargements")}${d.file_incomplete ? " au moins" : ""}${d.alertes ? `, ${n(d.alertes)} à vérifier` : ""}</p>
      <div class="carte liste">${d.elements.map((x) => h`<div class="palier" style="display:block"><div style="display:flex;justify-content:space-between;gap:12px"><h3>${x.titre}</h3>
        <span class="etat ${x.alerte ? "t-erreur" : x.etat === "actif" ? "t-info" : "discret"}">${icone(x.alerte ? "erreur" : x.etat === "actif" ? "telechargements" : "info")}${x.etat_libelle}</span></div>
        <div class="jauge" role="img" aria-label="${x.progression} % téléchargés"><i style="width:${x.progression}%"></i></div>
        <p class="petit discret">${[`${x.progression} %`, octets(x.taille), x.vitesse ? `${octets(x.vitesse)}/s` : "", x.temps_restant ? `reste ${duree(x.temps_restant)}` : "", majuscule(x.operation)].filter(Boolean).join(" · ")}</p>
        ${(x.messages || []).map((m) => h`<p class="petit">${m}</p>`)}</div>`)}</div>`;
  }

  activite(d) {
    if (d.etats) return this.squeletteLignes();
    if (!d.elements.length) return this.vide("Aucune activité", "Rien ne s'est passé ces trente derniers jours.");
    return h`<div class="carte liste">${d.elements.map((x) => h`<div class="palier"><div><h3>${x.titre}${x.annee ? ` (${x.annee})` : ""}</h3>
      <p class="petit discret">${x.libelle}${x.nombre > 1 ? ` · ${n(x.nombre)}` : ""}${x.details.length ? ` · ${x.details[0]}` : ""}</p></div><span class="petit discret">${quand(x.le)}</span></div>`)}</div>`;
  }

  vueSysteme() {
    const r = this.resume;
    return h`<div class="entete"><h1>Système</h1><span class="discret petit">${r ? `Cinema ${r.version}` : ""}</span></div>${this.etat("systeme", (d) => h`<div class="deux"><div class="pile">
      <section class="carte"><div class="entete"><h2>Services</h2></div>${r?.services.length ? h`<div class="liste">${r.services.map((s) => h`<div class="palier"><div><h3>${majuscule(s.nom)}</h3>
        <p class="petit discret">${s.ok ? s.version || "" : s.message}</p></div><span class="etat ${s.ok ? "t-ok" : "t-erreur"}">${icone(s.ok ? "ok" : "erreur")}${s.ok ? "Connecté" : "Injoignable"}</span></div>`)}</div>`
        : h`<p class="discret">Vérification en cours…</p>`}</section>
      <section class="carte"><div class="entete"><h2>Traitements</h2></div>${d.operations?.length ? h`<div class="liste">${d.operations.map((o) => h`<div class="palier"><h3>${majuscule(String(o.nom).replaceAll("_", " "))}</h3>
        <span class="petit discret">${majuscule(o.etat_libelle || o.etat)}</span></div>`)}</div>` : h`<p class="discret">Aucun traitement long en cours.</p>`}</section>
      </div><div class="pile"><section class="carte"><div class="entete"><h2>Stockage</h2></div>${this.stockage(d.stockage)}</section>
      <section class="carte"><div class="entete"><h2>Analyse des fichiers</h2></div>${d.audit?.sante ? h`<p class="${d.audit.sante.alerte ? "t-attention" : ""}">${majuscule(d.audit.sante.message)}</p>` : ""}
        <button class="bouton" data-a="audit" style="margin-top:12px">${icone("relancer")}Analyser maintenant</button></section>
      <section class="carte"><div class="entete"><h2>Quarantaine</h2></div><p>${d.quarantaine?.dossiers ? `${pluriel(d.quarantaine.dossiers, "dossier", "dossiers")}, ${octets(d.quarantaine.octets)}` : "Aucun dossier mis de côté."}</p></section></div></div>`, this.squeletteLignes())}`;
  }

  vueFiche(f) {
    const q = f.qualite || {};
    const lancables = f.actions.filter((a) => ["pistes", "sous_titres", "recherches"].includes(a.palier));
    const autres = f.actions.filter((a) => !lancables.includes(a));
    const defauts = f.type === "film" ? f.elements[0]?.defauts || [] : [];
    const episodes = f.type === "serie" ? f.elements.filter((e) => e.gain) : [];
    const faits = f.type === "film" ? [["Image", [q.resolution === "2160p" ? "4K" : q.resolution, q.dynamique, q.codec_video].filter(Boolean).join(" · ")], ["Son", q.audio],
      ["Langues", (q.langues || []).map((x) => x.toUpperCase()).join(", ")], ["Sous-titres", (q.sous_titres || []).map((x) => x.toUpperCase()).join(", ")], ["Taille", q.taille ? octets(q.taille) : ""]]
      : [["Épisodes", f.episodes?.attendus ? `${n(f.episodes.presents)} sur ${n(f.episodes.attendus)} diffusés` : ""],
        ["Résolutions", RESOLUTIONS.filter(([k]) => f.resolutions?.[k]).map(([k, t]) => `${n(f.resolutions[k])} en ${t}`).join(", ")]];
    return h`${this.croix()}<div class="dialogue"><div class="fiche">${this.image(f.affiche, f.titre)}<div><h2 id="titre-dialogue">${f.titre}${f.annee ? ` (${f.annee})` : ""}</h2>
      <p class="discret petit">${[f.type === "film" ? "Film" : "Série", f.note ? `${nombre.format(f.note)}/10` : "", ...(f.genres || []).slice(0, 3)].filter(Boolean).join(" · ")}</p>
      ${this.situation(f.situation, f.situation_libelle)}<dl class="faits">${faits.filter(([, v]) => v).map(([k, v]) => h`<dt>${k}</dt><dd>${v}</dd>`)}</dl></div>
      <div class="suite" style="grid-column:1/-1">${f.resume ? h`<p>${f.resume}</p>` : ""}
      ${defauts.length ? h`<div><h3>Ce qui ne va pas</h3><ul style="list-style:disc;padding-left:20px">${defauts.map((d) => h`<li>${d.message}</li>`)}</ul></div>` : ""}
      ${lancables.length ? h`<div><h3>Améliorations possibles</h3><div class="liste">${lancables.map((a) => h`<div class="action"><div>${a.libelle}${a.nombre > 1 ? ` (${n(a.nombre)} fichiers)` : ""}
        <p class="petit discret">${a.motifs?.[0]}</p></div>${this.boutonAction(a, f.cle, f.titre)}</div>`)}</div></div>` : ""}
      ${autres.length ? h`<div><h3>En attente</h3>${autres.map((a) => h`<p class="petit">${a.libelle}${a.motifs?.length ? ` : ${a.motifs[0]}` : ""}</p>`)}</div>` : ""}
      ${episodes.length ? h`<details><summary>${pluriel(episodes.length, "épisode à améliorer", "épisodes à améliorer")}</summary><div class="liste">${episodes.slice(0, 60).map((e) => h`<div class="action"><div>${e.libelle}
        <p class="petit discret">${this.qualite(e.qualite)} · ${e.actions[0].libelle}</p></div>${lancables.some((a) => a.type === e.actions[0].type) ? this.boutonAction(e.actions[0], e.cle, `${f.titre} ${e.libelle}`) : ""}</div>`)}</div></details>` : ""}
      ${f.historique.length ? h`<div><h3>Historique</h3>${f.historique.map((x) => h`<p class="petit">${quand(x.date)} : ${x.verdict}</p>`)}</div>` : ""}
      <button class="bouton" data-a="analyser" data-v="${f.cle}">${icone("relancer")}Analyser de nouveau</button></div></div></div>`;
  }

  vueTitre(t) {
    const absent = t.presence === "absent";
    const faits = [["Réalisation", t.realisation.join(", ")], ["Avec", t.acteurs.slice(0, 5).join(", ")], ["Durée", t.duree ? duree(t.duree * 60) : ""],
      ["Saisons", t.saisons], ["En streaming", t.plateformes.join(", ")]];
    return h`${this.croix()}<div class="dialogue"><div class="fiche">${this.image(t.affiche, t.titre)}<div><h2 id="titre-dialogue">${t.titre}${t.annee ? ` (${t.annee})` : ""}</h2>
      <p class="discret petit">${[t.note ? `${nombre.format(t.note)}/10 (${n(t.votes)} votes)` : "", ...t.genres_libelles.slice(0, 3)].filter(Boolean).join(" · ")}</p>
      ${absent ? "" : h`<p class="etat discret">${icone("info")}${majuscule(t.presence_libelle)}</p>`}<dl class="faits">${faits.filter(([, v]) => v).map(([k, v]) => h`<dt>${k}</dt><dd>${v}</dd>`)}</dl></div>
      <div class="suite" style="grid-column:1/-1">${t.resume ? h`<p>${t.resume}</p>` : ""}<div class="rangee">
      ${absent && this.ajoutActif() ? h`<button class="bouton fort" data-a="ajouter" data-app="${t.app}" data-v="${t.tmdb}">${icone("plus")}Ajouter à valider</button>` : ""}
      ${absent ? h`<button class="bouton" data-a="masquer" data-app="${t.app}" data-v="${t.tmdb}" data-titre="${t.titre}">Ne plus proposer</button>` : ""}
      ${t.presence === "ignore" ? h`<button class="bouton" data-a="masquer" data-annuler="1" data-app="${t.app}" data-v="${t.tmdb}" data-titre="${t.titre}">Proposer de nouveau</button>` : ""}
      ${t.presence === "propose" ? h`<button class="bouton fort" data-a="page" data-v="propositions">Valider</button>` : ""}
      <a class="lien" href="${t.adresse}" target="_blank" rel="noreferrer noopener">Voir sur TMDB${icone("externe")}</a></div></div></div></div>`;
  }
}

if (!customElements.get("cinema-app")) customElements.define("cinema-app", CinemaApp);
export { CinemaApp, h, valeur, affiche, octets, duree };
