# Cinema pour Home Assistant

Gérez votre médiathèque depuis Home Assistant : qualité réelle de chaque film et série, améliorations possibles,
nouveautés à valider, listes automatiques TMDB et téléchargements.

*Home Assistant integration for [Cinema](https://gitlab.lebosse.me/nico87lbs/cinema), a self-hosted media library
manager (Radarr, Sonarr, Bazarr, Jellyfin). English and French interface for entities and settings; the panel is in French.*

L'intégration parle uniquement au service Cinema de votre réseau. Les clés Radarr, Sonarr ou TMDB restent dans Cinema.

## Prérequis

- Cinema 2.0 ou plus récent, avec le service **Cinema Notifications** actif ;
- Home Assistant 2026.12 ou plus récent.

## Installation

1. Sur le serveur de Cinema, créez le jeton d'accès. Il ne s'affiche qu'une fois.

   ```bash
   cinema api jeton --apply
   cinema notifications restart
   ```

2. Dans Home Assistant, ouvrez **Paramètres > Marketplace**, choisissez **Add from link** et collez l'adresse du dépôt
   GitHub de cette intégration. Home Assistant demande de relier un compte GitHub.
3. Redémarrez Home Assistant.
4. Ouvrez **Paramètres > Appareils et services > Ajouter une intégration > Cinema**.

Sans la Marketplace : copiez `custom_components/cinema` dans le dossier `custom_components` de votre configuration, puis
redémarrez.

| Paramètre | Rôle |
|---|---|
| Adresse | Adresse et port du service, par exemple `http://192.168.1.10:8790`. `cinema api etat` affiche le port. |
| Jeton | Donné par `cinema api jeton --apply`. |

### Options

| Option | Par défaut | Effet |
|---|---|---|
| Afficher dans la barre latérale | oui | Masqué, le panneau reste ouvert à l'adresse `/cinema`. |
| Réservé aux administrateurs | oui | Désactivé, tout utilisateur peut valider des titres et lancer des améliorations. |

Pour changer d'adresse, utilisez **Reconfigurer** dans le menu de l'intégration.

## Le panneau

| Page | Contenu |
|---|---|
| Accueil | Ce qui demande une décision ou une réparation, médiathèque, disques. |
| Médiathèque | Affiches, recherche, filtres. Chaque fiche montre l'image, le son, les langues, les défauts et la meilleure action. |
| Améliorer | Les améliorations de la plus utile à la moins utile, et ce que Cinema peut faire seul. |
| Découvrir | Recommandations, tendances, sorties, sagas incomplètes, recherche ; titres à valider ; listes automatiques. |
| Téléchargements | Progression et blocages. |
| Système | Services, disques, analyse, traitements, quarantaine. |

Une nouveauté ajoutée reste **à valider** : rien n'est téléchargé avant votre accord.

## Entités

Un appareil **Cinema** regroupe :

- **à faire**, nouveautés à valider, améliorations possibles, médias abîmés ;
- téléchargements, téléchargements à vérifier ;
- films, séries, dernière analyse, occupation de chaque disque ;
- **attention requise**, et la connexion de chaque service (Radarr, Sonarr, Bazarr…) ;
- le bouton **Analyser la médiathèque** ;
- trois interrupteurs : corriger les pistes, compléter les sous-titres, chercher de meilleures versions.

Les interrupteurs autorisent Cinema à agir **seul** et sont désactivés au départ. Fichiers analysés, fichiers 4K et
téléchargements actifs sont désactivés par défaut. Si Cinema est en lecture seule, le bouton et les interrupteurs
n'existent pas.

Les données sont relues toutes les 30 secondes.

## Actions

| Action | Effet | Champs |
|---|---|---|
| `cinema.get_proposals` | Renvoie les titres à valider. | aucun |
| `cinema.decide_proposal` | Accepte, refuse ou reporte un titre. | `proposal_id`, `decision` : `adults`, `children`, `refuse`, `postpone` |
| `cinema.add_title` | Ajoute un titre à valider. | `media_type` : `movie`, `series` ; `tmdb_id` ; `audience` : `everyone`, `children`, `adults` |
| `cinema.refresh_list` | Actualise une liste. | `list_id`, affiché par `cinema listes etat` |

### Exemples

Les noms d'entités dépendent de la langue de Home Assistant : adaptez-les.

```yaml
automation:
  - alias: Nouveautés du vendredi soir
    triggers:
      - trigger: time
        at: "19:00:00"
    conditions:
      - condition: time
        weekday: [fri]
      - condition: numeric_state
        entity_id: sensor.cinema_nouveautes_a_valider
        above: 0
    actions:
      - action: notify.notify
        data:
          title: Cinema
          message: "{{ states('sensor.cinema_nouveautes_a_valider') }} titres à valider"
          data:
            clickAction: /cinema/propositions
```

Idées : prévenir quand un disque dépasse 90 %, quand un service ne répond plus, ou analyser la médiathèque la nuit avec
le bouton.

## Remplacer l'ancien tableau de bord YAML

Avant la version 2, Cinema écrivait un paquet `packages/cinema_selection.yaml` et un tableau de bord. L'intégration les
remplace. Procédez dans cet ordre ; chaque étape est réversible.

1. Sauvegardez Home Assistant : **Paramètres > Système > Sauvegardes**.
2. Installez l'intégration et vérifiez que le panneau s'ouvre. Les deux peuvent cohabiter.
3. Dans `~/.config/cinema/config.toml`, faites pointer les notifications vers le nouveau panneau :

   ```toml
   [selection.notifications]
   tableau_de_bord = "/cinema/propositions"
   ```

   Puis lancez `cinema notifications restart`.
4. Déplacez `packages/cinema_selection.yaml` hors du dossier `packages`, retirez de `configuration.yaml` le tableau de
   bord `cinema-selection`, puis redémarrez Home Assistant.
5. Ouvrez **Paramètres > Système > Réparations**. L'intégration y propose de retirer les entités restées du tout premier
   tableau de bord.

**Ne laissez pas durablement le paquet et l'intégration ensemble** : les deux traitent les boutons des notifications.
Cinema ignore la seconde décision, mais elle apparaît dans le journal.

Retour arrière : remettez le fichier et le tableau de bord, supprimez l'intégration, rétablissez
`tableau_de_bord = "/cinema-selection/propositions"`, puis redémarrez.

## Limites

- Une seule installation de Cinema par Home Assistant.
- Pas de détection automatique sur le réseau : l'adresse est saisie.
- Les affiches viennent de TMDB : le navigateur doit avoir accès à Internet pour les montrer.
- Le panneau est en français.
- L'échange avec Cinema se fait en HTTP sur le réseau local. Placez Cinema derrière un proxy HTTPS si ce réseau n'est pas
  sûr.

## Dépannage

| Message | Solution |
|---|---|
| Cinema est injoignable | Vérifiez `cinema notifications status`, l'adresse, le port et le pare-feu. L'adresse de Home Assistant doit être dans les réseaux autorisés du service. |
| L'API est désactivée | Lancez `cinema api jeton --apply`, puis `cinema notifications restart`. |
| Jeton refusé | Créez-en un autre avec `cinema --oui api jeton --apply`, redémarrez le service, puis saisissez-le quand Home Assistant le demande. |
| Version incompatible | Mettez à jour Cinema (`cinema update`) et l'intégration. |
| Panneau vide après une mise à jour | Videz le cache du navigateur ou de l'application mobile. |

Le diagnostic se télécharge depuis la page de l'intégration. Il ne contient ni adresse, ni jeton, ni titre.

## Suppression

Supprimez l'intégration dans **Paramètres > Appareils et services**, puis désinstallez-la dans la Marketplace et
redémarrez. Pour fermer aussi l'accès côté Cinema, mettez `actif = false` dans la section `[api]` de sa configuration et
redémarrez son service.

## Développement

```bash
python3.14 -m venv .venv && .venv/bin/pip install -r requirements-test.txt
.venv/bin/pip install -r requirements-test.txt -c "$(.venv/bin/python scripts/contraintes.py)"
.venv/bin/ruff check . && .venv/bin/ruff format --check . && .venv/bin/mypy && .venv/bin/pytest -n 4 --cov
python scripts/synchroniser_interface.py ../cinema --verifier
```

`frontend/cinema-app.js` est une copie de l'interface de Cinema : modifiez-la là-bas, puis relancez le script. L'intégration
suit volontairement les règles de [l'échelle de qualité](custom_components/cinema/quality_scale.yaml) de Home Assistant ;
le label officiel est réservé aux intégrations du cœur.

Version : `manifest.json` et `CHANGELOG.md` doivent concorder. Après la fusion dans `main`, la CI crée le tag `vX.Y.Z` et
la release ; le miroir GitHub publie ensuite celle que lit la Marketplace.

## Licence

Copyright (C) 2026 Nico87LBS. Cette intégration, y compris sa copie de l'interface web, est distribuée sous
[licence GPL 3.0](LICENSE) uniquement, sans garantie. Cinema est un logiciel distinct, que cette licence ne couvre pas.
