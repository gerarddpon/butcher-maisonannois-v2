# Maison Annois — Storefront

Vitrine et tunnel de commande de la boucherie-charcuterie Maison Annois (Sannois, Val-d'Oise, depuis 1922).

- **Storefront** : Next.js 15 (App Router) · React 19 · TypeScript strict · Tailwind 4 · Zustand · React Hook Form + Zod
- **Back-office** : Angular — phase `[LATER]`, spécifié dans `docs/cdc-maison-annois.md` (§6.10 – 6.18)
- **Cahier des charges complet** : `docs/cdc-maison-annois.md` (sections 1 à 13 + vérification 11.2)

## Démarrer

Prérequis : **Node 20.11 à 26** (`engines` le impose) et npm 10. Les mesures
demandent en plus Chromium : `npx playwright install --with-deps chromium`.

```bash
npm ci                          # installation reproductible, depuis package-lock.json
cp .env.example .env.local      # valeurs de démonstration, aucune clé réelle
npm run dev                     # → http://localhost:3100
```

`npm install` fonctionne aussi, mais `npm ci` est la commande à employer : le
verrou est commité, et une installation qui diverge du verrou produit des
mesures qui divergent aussi.

`.env.local` n'est **jamais** commité. `.env.example` liste toutes les clés
attendues, commentées ; une clé absente prend une valeur par défaut sensée
plutôt que de faire échouer le démarrage. Rien de ce qui est préfixé
`NEXT_PUBLIC_` n'est secret : ces valeurs partent dans le navigateur. Les clés
Stripe (`STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`) restent côté serveur et
sont factices ici — aucun paiement réel n'est possible en mode démonstration.

## Vérifier

```bash
npm run typecheck                      # tsc --noEmit
npm run build
npm run mesures                        # les dix suites — serveur de production requis
```

| Suite | Ce qu'elle mesure | Serveur |
|---|---|---|
| `audit-a11y` | axe-core (WCAG 2.0/2.1/2.2 A + AA) — **22 routes × 2 largeurs, 44 pages** | lance le sien |
| `audit-portal-a11y` | espace client, axe-core — **64 pages** | `BASE_URL` |
| `audit-ui` | contrastes, cibles tactiles, tailles de texte — **54 pages** | `BASE_URL` |
| `audit-layout` | mise en page, en-tête, débordement — **377 contrôles** | `BASE_URL` |
| `audit-session-vitrine` | visiteur vs membre — **25 assertions** | `BASE_URL` |
| `portal-e2e` | parcours complet du portail — **113 assertions** | `BASE_URL` |
| `regression-passe16` | non-régression, **dont le tunnel de bout en bout** — **104 assertions** | `BASE_URL` |
| `audit-zonage` | une couleur, un sens : aucune teinte détournée de son usage | `BASE_URL` |
| `audit-feedback` | aucun succès annoncé comme une erreur — lit la source, sans navigateur | — |
| `audit-focus` | **835 cibles** parcourues au clavier, toutes signalent leur focus | `BASE_URL` |

Chaque suite sort en code 1 à la première erreur : chacune sert donc de
garde-fou en intégration continue, et c'est là son emploi premier.

Les nombres de ce tableau sont ceux du **31 octobre 2026**, et ils bougent à
chaque correction. **Aucun total n'est annoncé** : les suites ne comptent pas
la même chose — pages pour les audits, assertions pour les parcours, cibles
pour le focus — et les additionner demandait de réconcilier des unités
différentes. Un total recopié dans un README se transmet de bonne foi pendant
des mois après avoir cessé d'être vrai ; celui-ci en portait la trace. Le
chiffre réel est celui que chaque suite imprime en fin d'exécution.

Prérequis : **un serveur de production déjà lancé** (`npm run build`, puis
`npm run start`). `BASE_URL` surcharge son adresse. `audit-a11y` fait exception
et lance le sien, sur le port de son choix. Le moteur d'axe-core se choisit en
argument : `chromium` par défaut, `firefox` ou `webkit`.

La marche à suivre complète (bibliothèques système comprises) est dans
`.github/workflows/verifier.yml` ; en intégration continue, elle tient en une
ligne.

`portal-e2e` **écrit** dans le magasin de démonstration : la suite le remet en
état elle-même à chaque exécution (§0 de sa sortie), elle est donc rejouable
autant de fois que voulu.

## Mode de données

`NEXT_PUBLIC_DATA_SOURCE=mock` (défaut) sert un jeu de démonstration complet : catalogue, boutiques, créneaux, clients, commandes, règles d'arrhes.
Aucun composant ne lit un mock : tout passe par `src/services/**`. Passer à `api` (et renseigner `NEXT_PUBLIC_API_BASE_URL`) bascule l'ensemble du site sur les endpoints réels sans toucher à l'UI.

Les mutations de démonstration (commande créée, pesée, statut, notifications) sont persistées dans le navigateur (`src/mocks/persistence.ts`) afin que la confirmation et le suivi restent cohérents après rechargement.

## Parcours jouables de bout en bout

1. `/boutique` → rayon → fiche produit → sélecteur de poids (convives / poids / pièce) → ajout au panier
2. `/panier` → édition inline du poids, mode de réception, arrhes expliquées
3. `/commande` → coordonnées → calendrier de créneaux (onglets jour) → paiement (arrhes vs total)
4. `/commande/confirmation?ref=CMD-XXXX` → QR de retrait, timeline, `.ics`
5. `/account` et `/account/orders` → prochaine commande, historique, recherche par référence
6. `/boutique` → cœur sur une pièce → `/account/favourites` (liste conservée dans le navigateur)

   *(Les anciennes adresses `/compte*` répondent toujours, en 301, vers `/account`.)*

## Où lire quoi

Le dépôt porte trois documents, et un seul est à ouvrir en premier.

| Vous cherchez… | Lisez |
|---|---|
| Ce que le logiciel doit faire, et ce qu'il ne doit jamais faire | `REGLES.md` |
| Ce que le logiciel fait, écran par écran, et pourquoi | `docs/cdc-maison-annois.md` |
| Comment on versionne, on branche et on publie | `docs/strategie-versionnement.md` |

`REGLES.md`, à la racine, est la référence courte : les règles métier avec
leur valeur mesurée dans le code, les règles techniques, les règles
d'interface, la définition de « terminé ». Le cahier des charges reste le
document long — il raconte les parcours et les écrans ; quand les deux se
contredisent sur une valeur, **`REGLES.md` fait foi**, parce que chacune de
ses lignes cite le fichier qui l'implémente.

Les comptes rendus de passe qui ont conduit à ce code ont été retirés du
dépôt le 24 novembre 2026 : ils décrivaient un travail en cours, pas le
logiciel tel qu'il est. Ils restent dans l'historique Git.

## Organisation

```
src/
├── app/          routes Next (App Router) — aucune logique métier
├── core/         domaine typé, règles pures (arrhes, créneaux, états, score), config env
├── features/     écrans découpés par feature (cart, checkout, catalogue, account, content)
├── mocks/        données de démonstration + persistance navigateur (jamais importées par l'UI)
├── portal/       espace client : coque, navigation (deux anneaux), auth, services du compte
├── services/     façade de données : mock ↔ API, seul point d'accès aux données
└── shared/       UI (primitives), libs (cn, use-service), composants de structure
```

## Règles non négociables

- Aucune valeur commerciale (arrhes, tolérance, seuils, capacités) en dur : tout vient d'une `DepositRuleVersion` publiée.
- Aucune URL d'API dans un composant : `src/core/config/env.ts` uniquement.
- Montants en centimes entiers, TTC, prix au kilo toujours affiché, `fr-FR` (virgule décimale, espace avant `€`).
- Microcopie 100 % française, vouvoiement, aucun lorem ipsum.
- Accessibilité WCAG 2.2 AA : corps à 16 px, plancher de police à 12 px (`--text-floor`), cibles 44–48 px, `aria-live` sur prix et poids, mode grand texte / contraste élevé, `prefers-reduced-motion` respecté.

## Refonte visuelle 2026

Le storefront a fait l'objet d'une refonte de design complète (mise en page, typographie,
couleur, densité) sans aucun changement de comportement métier. La direction retenue, le
système de tokens et les motifs conservés sont décrits dans **`REGLES.md` §5**, avec les
valeurs mesurées dans `src/app/globals.css` et `src/app/fonts.css`.

Principes à respecter pour toute évolution :

- **serif = récit** (titres, noms de produits), **Inter = interface** (libellés, prix, unités, aides) ;
- un bloc se délimite par un **palier de fond** (`bg-lin-100/70`), une ombre basse ou de l'air —
  la bordure fine est réservée aux listes de chiffres ;
- **un seul accent par écran** : bordeaux pour l'action et le prix, ardoise pour la structure,
  laiton pour ponctuer, sauge pour confirmer ;
- les packshots se traitent en `packshot` + `object-contain` + `mix-blend-multiply`
  (`packshot-flat` sous 80 px) — jamais de `object-cover` ni de voile sombre ;
- rayons, jours et filtres longs passent en **rail horizontal masqué**, pas en menu déroulant.

## Variables d'environnement

Toutes les clés sont lues dans **`src/core/config/env.ts`**, jamais ailleurs : un écran qui lit
`process.env` directement se désynchronise du serveur au moment de l'hydratation. Aucune valeur
n'est obligatoire — chaque clé a un défaut qui fait tourner la démonstration.

Règle de lecture des drapeaux (`readFlag`) : valeur absente ou vide → défaut ; `false`, `0`,
`off`, `no`, `non` (insensible à la casse) → faux ; toute autre valeur → vrai. Les nombres sont
bornés par `clampNumber`, donc une valeur hors plage est ramenée dans la plage au lieu de casser
la mise en page.

### Source de données

| Clé | Défaut | Effet |
|---|---|---|
| `USE_SERVER_API_INSTEAD_LOCAL_SERVER` | `false` | `true` → les services lisent l'API réelle au lieu du serveur simulé. L'écriture `NEXT_PUBLIC_` est aussi honorée. |
| `NEXT_PUBLIC_DATA_SOURCE` | `mock` | Héritage : `api` veut dire « API réelle ». Le drapeau explicite ci-dessus gagne s'il est posé. |
| `NEXT_PUBLIC_API_BASE_URL` | `https://api.invalid/v1` | Base de l'API quand le drapeau est à `true`. |
| `NEXT_PUBLIC_ENV_NAME` | `demonstration` | Nom d'environnement affiché dans les diagnostics. |

### Identité de la maison

| Clé | Défaut |
|---|---|
| `NEXT_PUBLIC_BRAND_NAME` | `Maison Annois` |
| `NEXT_PUBLIC_BRAND_SIGNATURE` | `Boucherie · Charcuterie` |
| `NEXT_PUBLIC_BRAND_SINCE` | `1922` |
| `NEXT_PUBLIC_BRAND_PHONE` | `01 39 47 12 12` |
| `NEXT_PUBLIC_BRAND_EMAIL` | `bonjour@maison-annois.fr` |
| `NEXT_PUBLIC_BRAND_DEPARTMENT` | `Val-d'Oise` |
| `NEXT_PUBLIC_PAYMENT_PROVIDER` | `stripe` |
| `GOOGLE_CLIENT_ID` | *(vide)* — connexion Google ; sans elle, fournisseur local de démonstration |
| `GOOGLE_CLIENT_SECRET` | *(vide)* — paire avec la précédente ; les deux ou aucune |
| `NEXT_PUBLIC_SITE_URL` | *(vide)* — origine publique, prioritaire sur les en-têtes `host` |
| `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` | *(vide)* |

### Vitrine — sections et en-têtes

| Clé | Défaut | Effet |
|---|---|---|
| `NEXT_PUBLIC_SHOW_SECONDARY_TOP_HEADER` | `true` | Bandeau secondaire au-dessus de l'en-tête. |
| `NEXT_PUBLIC_SHOW_LE_COMPTOIR_MEGA_MENU` | `true` | Méga-menu « Le comptoir ». |
| `NEXT_PUBLIC_SHOW_CATEGORY_SUBTITLE` | `true` | Sous-titre de rayon. |
| `NEXT_PUBLIC_SHOW_SHOP_PAGE_TITLE` | `true` | Titre en tête de la page rayon. |
| `NEXT_PUBLIC_SHOP_SHOW_NEEDS` | `true` | Bandeau « par besoin ». |
| `NEXT_PUBLIC_HOME_SHOW_RACES_EXCEPTIONS` | `true` | Section « races d'exception ». |
| `NEXT_PUBLIC_HOME_SHOW_ILS_REVIENNENT` | `true` | Section « ils reviennent ». |
| `NEXT_PUBLIC_HOME_SHOW_NOTRE_MAISON` | `true` | Section maison. |
| `NEXT_PUBLIC_HOME_SHOW_RECETTES` | `true` | Section recettes. |
| `NEXT_PUBLIC_HOME_SHOW_GRANDES_TABLES` | `true` | Section grandes tables. |
| `NEXT_PUBLIC_HOME_SHOW_NOUS_TROUVER` | `true` | Section « nous trouver ». |
| `NEXT_PUBLIC_HOME_HERO_ON_FULL_HEIGHT` | `false` | Hero pleine hauteur. |
| `NEXT_PUBLIC_DISPLAY_NOTE_ON_PRODUCT_CARD` | `true` | Note visible sur la carte produit. |

### Densité et bornes de mise en page

| Clé | Défaut | Plage | Effet |
|---|---|---|---|
| `NEXT_PUBLIC_CATEGORY_MIN_COLUMNS_1200` | `9` | 1–24 | Colonnes de la grille de rayons à partir de 1 200 px. |
| `NEXT_PUBLIC_CATEGORY_GAP_PX` | `12` | 0–48 | Gouttière des rayons. |
| `NEXT_PUBLIC_FEATURED_PRODUCTS_MAX` | `12` | 1–24 | Nombre de produits en avant. |
| `NEXT_PUBLIC_PDP_REVIEWS_MAX` | `4` | 0–8 | Avis affichés sur la fiche produit. |
| `NEXT_PUBLIC_FICHE_COLLAPSE_PX` | `560` | 500–600 | Hauteur au-delà de laquelle la fiche se replie. |
| `NEXT_PUBLIC_SHOW_FEATURED_COUNTDOWN` | `true` | — | Compte à rebours de l'offre. |

**Rien de spécifique à l'authentification.** Le portail client lit le même module et les mêmes
défauts ; il n'a pas de configuration parallèle, et c'est une décision, pas un oubli : deux jeux
de drapeaux pour un même site finissent par diverger, et c'est la vitrine qui se met alors à
mentir sur ce que le portail fait.

## Grilles de cartes : le conteneur décide (2026)

Les grilles de cartes produit ne comptent plus leurs colonnes sur la largeur de la fenêtre mais sur
celle de **leur conteneur** (`container-type: inline-size`, nom `product-grid`, classe
`.product-grid-scope` dans `globals.css`). C'est indispensable sur la page rayon, où la grille vit à
côté d'un rail de filtres : à 1 024 px de fenêtre elle ne dispose que de 927 px et n'affichait
pourtant que deux cartes de 454 px.

- seuil unique : `--container-product-grid: 800px` (2 colonnes en dessous, 3 au-dessus) ;
- paliers complémentaires : `@min-[1120px]` pour la 4ᵉ colonne (favoris, recherche),
  `@min-[520px]` / `@min-[560px]` pour les grilles en colonne étroite (bloc « À défaut », cross-sell
  de la fiche) ;
- une **enveloppe** est nécessaire : un élément ne peut pas être sa propre zone de requête.

Toute nouvelle grille de cartes doit suivre ce modèle plutôt que `lg:grid-cols-*`.

## Catalogue et filtres (extension 2026)

Le catalogue compte **48 fiches** réparties en 8 rayons, chacune rattachée à un **sous-rayon** et
portant ses **attributs** propres au rayon (`product.attributes`), sa **grille nutritionnelle** et, le
cas échéant, le drapeau `madeInHouse` (pièce travaillée dans notre atelier).

- **Sous-rayons** dans `src/mocks/data/facets.ts` : 4 à 5 par rayon, nommés comme au comptoir
  (Grillades, Mijotés & braisés, Charcuterie sèche, Volailles entières, Prêt à réchauffer…).
- **Facettes par rayon**, déclarées dans le même fichier : race, maturation, persillé, découpe, âge de
  l'animal, élevage, espèce, famille de charcuterie, piment, allergènes, labels, origine, prix au kilo,
  nombre de convives. Types disponibles : `chips` (multi-choix, ou exclusif), `range`, `slider`,
  `toggle`. Aucune facette n'est codée dans un composant : `src/mocks/facet-engine.ts` les construit à
  partir des données, et `FacetPanel` les rend.
- **Trois garanties du moteur** : une valeur n'apparaît que si elle existe dans le rayon (compteur
  réel) ; les compteurs ne se recalculent pas sur le résultat filtré, sinon on ne pourrait plus
  combiner deux critères ; une facette à valeur unique n'est pas un filtre, elle se lit en une ligne
  (« Identique pour toutes les pièces »).
- **Images** : 20 packshots photographiés + 28 planches illustrées générées par
  `python3 scripts/build-plates.py` (~25 s), une par pièce — aucun visuel réutilisé d'une fiche à
  l'autre. Les planches portent `kind: "illustration"`, un texte alternatif explicite et un traitement
  visuel distinct : elles ne cherchent pas à passer pour des photos. `python3 scripts/build-plates.py
  cote-porc` ne régénère qu'une planche.
  Deux règles en sont sorties : l'ajout rapide depuis une grille **n'ouvre pas** le mini-panier (`silent: true`), et
  une notification **remplace** la précédente au lieu de s'empiler.
- **Un seul format d'image, 3/2 (1408 × 768)** : photos et planches partagent le même cadre, donc le même
  rognage (aucun) dans les cartes, les squelettes de chargement, la galerie de fiche et ses vignettes. Changer
  ce format oblige à reprendre les deux sources ensemble (`scripts/build-plates.py` d'un côté, les
  packshots de l'autre) : c'est le seul endroit où le ratio est décidé.
- **Rail de filtres** : le corps des options est en **14 px** (jeton `--facet-font-size`,
  interligne `--facet-line-height` 1,4) et la cible tactile est portée par la ligne entière — 36 px au pointeur fin,
  44 px au doigt. Aucune troncature à 200 % de zoom ni avec les espacements WCAG 1.4.12.
- **Bande « Par besoin »** : une seule rangée de puces qui défile horizontalement
  (`src/shared/ui/chip-scroller.tsx`), jamais deux lignes. Masques et flèches n'apparaissent
  qu'en cas de dépassement ; la section entière se coupe par `NEXT_PUBLIC_SHOP_SHOW_NEEDS`
  (défaut `true`) sans désactiver le filtrage `?sous-rayon=`, qui vit dans `CategoryListing`.
- **Commandes de carte** : portions (*2 / 4 / 6*), *Ajouter* et cœur. Les portions et *Ajouter* sont des
  **pilules** (`--radius-pill`), hauteur 36 px sur la carte — 44 px y feraient passer les contrôles sur deux
  lignes, mesuré. Ils tiennent sur **une seule rangée dès 420 px** de carte et s'empilent en dessous ; les
  cibles tactiles restent au-dessus du minimum AA (24 px) et à 44 px partout ailleurs dans l'interface.

Remplacer une planche par une photo : déposer le JPEG dans `public/images/produits/`, passer le
`kind` du média à `packshot` et retirer la mention du texte alternatif. Aucun autre changement.
