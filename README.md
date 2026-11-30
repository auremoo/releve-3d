# Relevé 3D

> Créé par Aurélien Moote - Moo - 2026. Logiciel libre (licence MIT) :
> réutilisable à condition de conserver la mention de l'auteur.

Anciennement *Vision 3D*.

Application web (un seul fichier, `index.html`) qui transforme des photos d'un logement ou d'un objet en maquette 3D exportable en GLB.

## Principe

1. **Capture** : on crée un projet *Logement* (pièce par pièce) ou *Objet / machine* (vue par vue), puis on ajoute des photos (bouton, appareil photo ou glisser-déposer sur la zone), une vidéo (8 images en sont extraites) et au moins une mesure connue par zone pour caler l'échelle.
2. **Analyse par une IA** : l'IA ne produit pas le GLB. Elle renvoie une **description JSON** de la scène : contours des pièces, ouvertures, objets assemblés à partir de formes simples. L'appli construit la 3D à partir de ce JSON.
   - **Ouverte comme artifact dans Claude** : un clic sur « Générer avec Claude » envoie les photos zone par zone (par lots), avec le modèle courant.
   - **Ailleurs** : « Copier le prompt » + « Télécharger les photos (.zip) », à coller dans n'importe quelle IA qui accepte des images, puis on colle sa réponse dans l'appli.
3. **Mise à jour** : une zone ajoutée ou modifiée est marquée « À intégrer ». La génération suivante envoie seulement ces zones et le modèle existant. L'IA renvoie un correctif (`upsert` / `remove`) fusionné par identifiant. Une « demande de modification » en texte libre fonctionne aussi sans photo.
4. **Vues** : maquette, plan (murs coupés à 1,10 m) et visite à hauteur d'yeux, où l'on touche le sol pour avancer. Cotes, surfaces des pièces, historique des versions, édition directe du JSON. Un clic sur un objet l'encadre et affiche ses dimensions.
5. **Export** : GLB (murs entiers, sans plafonds), image PNG de la vue affichée, export d'un projet en `.releve3d.json`, photos comprises, et sauvegarde complète de tous les projets (voir plus bas). Les anciennes sauvegardes `.vision3d.json` s'importent toujours.

## Stockage

| Contexte | Où vont les projets |
|---|---|
| Artifact claude.ai | Base de données de l'artifact, dans l'espace privé de l'utilisateur (`data/users/<id>`). Les photos sont stockées comme assets de l'artifact. |
| Page ouverte dans un navigateur | IndexedDB du navigateur (base `vision3d`, nom conservé pour ne pas perdre les projets déjà enregistrés) |
| Stockage indisponible | Mémoire seulement : penser à « Sauvegarder » |

Les réglages (thème, dernier projet ouvert, configuration DataSafe) sont dans `localStorage`, sous des clés préfixées `v3d-`.

## Sauvegarde complète et DataSafe

Uniquement quand les données sont dans le navigateur (pas en mode artifact claude.ai). Onglet **Fichiers → Sauvegarde complète** :

- `exportData()` rassemble les clés `v3d-*` du `localStorage` et le contenu entier de chaque object store IndexedDB (`getAll()`). Les photos (Blob) y sont encodées en data URL.
- Le fichier JSON a cette forme : `{ _datasafe: {apiKey, url, appName}, _meta: {exportedAt, storage, app, format: 2}, localStorage: {...}, indexedDB: { vision3d: { version, stores: { projects: [...], photos: [{key, value}] } } } }`.
- **DataSafe configuré** (URL, clé API, nom de l'app, dans le volet DataSafe) : la sauvegarde est envoyée en `POST <url>` avec les en-têtes `Authorization: Bearer <apiKey>`, `X-App-Name: <appName>` et `Content-Type: application/json`. Le bloc `_datasafe` est volontairement inclus, ce qui permet de réimporter puis de renvoyer la sauvegarde sans tout reconfigurer. En cas d'erreur réseau ou de réponse sans `success: true`, la sauvegarde est téléchargée en fichier.
- **DataSafe non configuré** : téléchargement de `releve-3d-sauvegarde-AAAA-MM-JJ.json`.
- « Importer un fichier » reconnaît ce format et restaure tout : projets, photos et réglages. Un projet de même identifiant est remplacé, les autres sont conservés.
- Pour l'envoi depuis GitHub Pages, le serveur DataSafe doit accepter les requêtes CORS de `https://auremoo.github.io` (en-têtes `Authorization` et `X-App-Name`). Sinon, la sauvegarde part en fichier.

## Format du modèle

Unités en mètres et en degrés, Y vers le haut. Au sol, X va vers la droite et Z vers le bas du plan.

- `rooms[]` : `floor` (contour `[x,z]` sur l'axe des murs), `height`, `elevation`, `wallThickness`, couleurs, `openings[]` (`type` door/window/opening, `wall` = segment i→i+1, `center` = distance depuis le point i, `width`, `height`, `sill`). Une ouverture perce aussi le mur aligné de la pièce voisine.
- `objects[]` : `position` (au sol, repère global), `rotation` (autour de Y), `parts[]` en formes simples : box, cylinder, sphere, cone, torus, capsule, extrude, lathe. Chaque forme a `position` (son centre, relatif à l'objet), `rotation`, `color` et `material`.

Le schéma complet envoyé à l'IA se trouve dans la constante `SCHEMA` de `index.html`.

## Utilisation

- En local : ouvrir `index.html` dans un navigateur (three.js est chargé depuis jsDelivr). Pour tester le mode hors ligne, servir le dossier en http (`python3 -m http.server`) et ouvrir `http://localhost:8000/`.
- Sur GitHub Pages : Settings → Pages → *Deploy from a branch*, branche `main`, dossier `/ (root)`. Adresse prévue : <https://auremoo.github.io/releve-3d/>. Le fichier `.nojekyll` évite le passage par Jekyll. Le site est construit à chaque push sur `main` (run `pages-build-deployment` dans l'onglet Actions) ; si aucun run n'apparaît après l'activation, pousser un commit sur `main` déclenche le premier build.
- Comme artifact Claude : `python3 scripts/build_artifact.py` produit `dist/releve-3d.html` (sans l'enveloppe HTML ni les balises propres à GitHub Pages ; `favicon.svg` y est intégré en data URI), à publier avec les capacités `db`, `user`, `assets`, `downloads` et `sample` (images).

## Logo, icônes et aperçu de partage

- `logo.svg` : logo de référence (cadre 1024, fond transparent, bleu de Prusse `#0F1E36` et orange `#F26B1D`).
- `favicon.svg` : recadrage du logo pour l'onglet. Il passe en couleurs claires quand le navigateur est en thème sombre.
- Le logo de la barre d'app est le même recadrage, en SVG dans `index.html`, avec les couleurs liées au thème (`--ink`, `--measure`).
- `apple-touch-icon.png` (180×180, fond blanc, à partir de `logo.svg`) et `og-image.png` (1200×630, aperçu Open Graph) sont générés par `node scripts/build_images.js` (Playwright + Chromium). À relancer après tout changement de logo.
- Les balises `og:url` et `og:image` de `index.html` contiennent l'adresse absolue de la page : à modifier si le site change d'adresse (domaine personnalisé, dépôt renommé).

## Hors ligne (PWA)

Sur GitHub Pages (ou tout hébergement https), l'appli s'installe sur l'écran d'accueil et s'ouvre sans réseau.

- `manifest.webmanifest` : nom, couleurs et icônes (`icon-192.png`, `icon-512.png`, `icon-maskable-512.png`, générées par `node scripts/build_images.js`).
- `sw.js` (service worker) met en cache, dès la première visite, la page, les icônes, three.js (jsDelivr) et les polices.
  - Fichiers du site : réseau d'abord, cache si le réseau est absent ou ne répond pas en 3,5 s. Une mise en ligne est donc visible dès le rechargement suivant, sans manipulation.
  - three.js (adresses versionnées) et polices : cache d'abord.
  - Si la version de three.js change dans `index.html`, mettre à jour la liste `CDN` de `sw.js` et incrémenter `CACHE`.
- Hors ligne, tout fonctionne sauf ce qui demande le réseau : la génération par IA et l'envoi vers DataSafe (la sauvegarde part alors en fichier).
- Au premier ajout de photos, l'appli demande au navigateur un stockage persistant (`navigator.storage.persist()`), pour que les projets ne soient pas purgés quand le disque manque. Le navigateur peut refuser : la sauvegarde en fichier reste la seule garantie.
- Le service worker n'est pas enregistré en mode artifact Claude ni pour une page ouverte en `file://`.

## Rendu 3D

- **Rendu à la demande** : une image n'est calculée que lorsque la caméra, la scène, la taille ou le thème changent (`invalidate()` → `draw()`). Au repos, l'appli ne dessine rien, ce qui ménage la batterie sur téléphone.
- **Ombres** : un soleil directionnel projette des ombres douces (désactivées en vue Plan). La carte d'ombres n'est recalculée qu'à la reconstruction de la scène (`fitLight()`), pas à chaque image.
- **Couleurs** : l'exposition et l'intensité de l'environnement sont réglées (`EXPOSURE`, `ENV_INTENSITY`, `SUN_INTENSITY`) pour que les couleurs du modèle restent proches des valeurs `#rrggbb` relevées. La grille et les cotes prennent les couleurs CSS exactes du thème.
- L'emprise (cotes, cadrage) n'est recalculée que lorsque le modèle change, pas à chaque bascule d'affichage.

## Limites connues

- Le résultat est une maquette fidèle aux proportions, pas un relevé photoréaliste. Sa précision dépend des mesures fournies.
- Les murs sont dessinés vers l'intérieur de chaque pièce, à partir de l'axe. Les murs extérieurs n'ont donc qu'une demi-épaisseur.
- Le LiDAR des iPhone n'est pas accessible depuis une page web.

## Auteur & licence

**Aurélien Moote - Moo - 2026**  
Copyright (c) 2026 Aurélien Moote ("Moo")  
Distribué sous [licence MIT](./LICENSE) — réutilisable à condition de conserver la mention de l'auteur.
