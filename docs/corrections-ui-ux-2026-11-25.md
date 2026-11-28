# Corrections de l'audit UI/UX — état mesuré au 25 novembre 2026

Ce document rend compte, défaut par défaut, de ce qui a été corrigé dans
`docs/audit-ui-ux-2026-10-31.md` — et de ce qui ne l'est pas. Chaque ligne
« prouvé » renvoie à une mesure prise **après** application du correctif : DOM
réel, arbre d'accessibilité, ou script de la suite. Aucun correctif n'est
déclaré sur la seule lecture du code.

**Base de comparaison** : commit `ed4d03a`. Le travail non commité porte les
correctifs (15 fichiers, +295 / −97).

---

## 1. Ce qui est corrigé et prouvé

| N° | Défaut | Correctif | Preuve après application |
|----|--------|-----------|--------------------------|
| 1 | Le tunnel n'annonce pas ce qu'il manque | Texte d'aide `etape1-aide` lié par `aria-describedby` au bouton « Continuer » | `etape.cjs` : bouton `disabled` sans téléphone, actif dès la saisie ; `aidea.cjs` : `aria-describedby` résout vers « Renseignez prénom, nom, e-mail et téléphone pour continuer. » |
| 2 | 4 champs « (obligatoire) » non obligatoires pour la machine | `FieldShell` clone son enfant avec `required`; attribut posé sur les 4 champs de `/devis` | `faux-req.cjs` (DOM) + `ax-devis.cjs` (arbre AX) : Nom T, Téléphone T, Date T, Prénom F, Courriel F — **aucune régression** |
| 3 | Anciennes URL produit → rayon | 11 règles de fiche porc placées **avant** les génériques dans `next.config.mjs` | Redirections mesurées : **5/5** vers la fiche, jamais le rayon |
| 4 | Tiroir de filtres inutilisable au clavier | `use-modal-behaviour.ts` : focus entrant, Échap, piège de tabulation, restitution du focus | `tiroir2.cjs` : focus dans le tiroir (41 focalisables), Échap ferme ; `tiroir3.cjs` : 33 boutons tous nommés, piège tient 60 tabulations |
| 8 | Pied de page : lien recouvert par la barre fixe | Cibles portées à 44 px + `--bar-clearance` | `audit-layout.cjs` : 377 contrôles, **0 échec** ; cibles 35–45 px (invariant 2.5.8) |
| 9 | En-tête hors budget sur une plage de largeurs | `.header-row > :last-child` cédant, `span.truncate` cédant, panier `min-[720px]`, padding `min-[400px]`, `Aa` en `lg:` | **77 px mesurés sur 12 largeurs (320→1920)** ; `--site-top-h` = 113 px ; budget 88 px respecté ; marges dispo−besoin : 320 +3 · 390 +29 · 768 +140 · 1024 +13 |
| 10 | Zoom natif ×2 déborde | Même travail de cession + `@media (max-width:1023px)` | `audit-layout.cjs` : débordement latéral **0** à 320, 360, 375, 390, 400, 414, 768, 1024, 1280, 1440 |
| 11 | « Votre panier est vide » saute un niveau de titre | `headingLevel` paramétrable sur `EmptyState` | `panier` : 1 `h1`, aucun saut de niveau |
| 13 | 54 pages héritent d'un canonical vers l'accueil | Canonical retiré du layout racine | `canon.cjs` : canonical d'accueil **unique** (accueil seulement) |
| 14 | Marque écrite deux fois dans 9 titres de rayon | 8 titres `seo` réécrits sans marque | `cat.cjs` : **0/11** titre avec marque dupliquée |
| 19 | `/commande` (panier vide) sans `h1` | `EmptyState` accepte `headingLevel={1}`; posé sur l'état vide du tunnel | `curl` + DOM hydraté : `<h1>Votre panier est vide</h1>`, **0 `h2` orphelin** ; 8 routes testées, 1 `h1` chacune, **aucun saut** de niveau |
| 20 | `EmptyState` utilisé sans test de son niveau | `headingLevel?: 1|2|3|4` (type élargi) | `tsc --noEmit` : **0 erreur** ; les 5 usages typés |
| 22 | Un `TODO`/`FIXME` subsiste | — | `grep` : **0** occurrence dans `src` |

**Supplément corrigé hors liste** — `setConsentAction` (`src/portal/actions/account.ts`) :
trois issues de succès passaient par `fail()`, donc s'affichaient en `role="alert"`
avec un ton de danger. Un retrait de consentement est un succès, pas une erreur.
Corrigé en `done()` (`role="status"`).

Preuve : `audit-feedback.cjs` → « ✓ Aucun succès n'emprunte le canal des erreurs. »
Mesuré au DOM sur les trois codes : `?ok=consentements-retires`,
`?ok=consentement-en-attente`, `?ok=consentement-accordé` → tous en `role="status"`,
**0 alerte**.

---

## 2. Le défaut 12 (`#418`) : cause n° 1 trouvée et corrigée, défaut **encore ouvert**

### 2.1 Le reproducteur (c'est le pas qui manquait)

Le défaut était réputé « non reproductible hors suite ». Il l'est devenu, et de
façon dosable, en isolant ce que la suite fait et que mes essais ne faisaient
pas : **`page.route` intercepte chaque requête**. Cette interception retarde de
quelques millisecondes l'arrivée du JavaScript — et c'est précisément ce délai
qui ouvre la fenêtre.

Reproducteur : 7 routes × N contextes neufs, interception réseau, hydratation
retardée de 60 ms → **10 erreurs / 350 chargements**.

La loi est monotone, donc la variable est bien le délai :

| Interception | Erreurs |
|---|---|
| aucune | 0 / 140 |
| +0 ms | 1 / 140 |
| +2 ms | 2 / 140 |
| +10 ms | 4 / 140 |
| blocage du fil 200 ms | 5 / 140 |

Rien à voir avec l'outil d'audit : axe-core injecté seul donne **0/140** ;
l'interception seule donne **5/140**.

### 2.2 Cause n° 1 : l'attribut `style` posé sur `<html>` avant la reprise

L'en-tête publie ses variables CSS (`--site-top-h`, `--header-h`,
`--category-band-h`) sur `document.documentElement` depuis un `useEffect` : il
les MESURE, il ne peut donc pas les connaître au rendu serveur, qui n'émet que
`<html lang="fr">`. Quand l'hydratation est retardée, `<html>` porte déjà un
attribut `style` que le HTML servi n'a pas. React compare l'élément `<html>`
lui-même — c'est exactement ce que dit l'erreur, `args[]=HTML` — et rejette le
document entier.

Trois mesures concordantes :

| Dispositif | Erreurs / 350 |
|---|---|
| témoin | 10 |
| écritures d'attribut sur `<html>` bloquées | 5 |
| `suppressHydrationWarning` sur `<html>` | 7 puis 7 |

**Correctif retenu** : `suppressHydrationWarning` sur `<html>` uniquement.
Justification : l'élément ne porte aucun autre attribut dynamique, et le
contenu de `style` est écrit par l'application elle-même. L'attribut ne couvre
que `<html>` — React continue de vérifier tous ses descendants ligne à ligne,
et la suite d'accessibilité le prouve (203 scans, axe 0).

### 2.3 Ce qui a été éliminé par la mesure

- **Outil d'audit** : taux identique avec et sans axe-core.
- **Heure, locale, hasard** : horloge figée → 6/140 ; `Math.random` figé →
  6/140. Aucune baisse.
- **État persisté** : panier (`ma-cart-v1`) neutralisé → 4/175 ; préférences
  (`ma-ui-v2`) neutralisées → 8/175. Aucune baisse.
- **Contenu de la page** : corps identique nœud par nœud au HTML servi.
- **Texte** : 141 nœuds texte côté client, 141 côté serveur, **aucun texte
  présent côté client seulement**.
- **Imbrication HTML** : 0 sur 7 routes.
- **Écritures sur `<html>` ET `<body>` neutralisées ensemble** : 6/350 —
  bloquer davantage n'améliore pas, ce qui laisse une seconde cause.

### 2.4 Ce qui reste, et pourquoi je m'arrête là

Il subsiste une **seconde** divergence, dont l'identité exacte demande le
message React complet, donc React en mode développement servi en production.
Deux voies ont été tentées et sont closes dans cet environnement :

- `NODE_ENV=development next build` : échoue sur `/_error`
  (`<Html> should not be imported outside of pages/_document`).
- un second build en parallèle : tué par l'OOM (1,9 Go, aucun swap).

**État honnête : le défaut n'est pas fermé.** Le taux observé en suite complète
reste de 1 à 5 findings par exécution — même ordre qu'avant la correction. Ce
qui change : la cause n° 1 est identifiée, mesurée et corrigée, et un
reproducteur dosable existe désormais, ce qui rendait tout progrès impossible.

### 2.5 Passe 2 du 26 novembre — cause n° 2 : la configuration lue différemment des deux côtés

**Où le défaut a été isolé.** Après avoir éliminé le contenu des pages (coque
complète + pages réduites à une ligne : taux inchangé), le défaut a été
attribué à la coque, puis à l'en-tête. Le pas décisif a été de comparer le
dépôt à **une copie du même code dans un autre répertoire** :

| Configuration | Erreurs |
|---|---|
| copie externe **sans** `.env.local` | **0 / 280** |
| copie externe **avec** `.env.local` | **8 / 280** |
| application minimale (mêmes versions, composant client trivial) | 0 / 280 |

Même code, même build, même harnais : seule la présence du fichier
d'environnement fait apparaître l'erreur. La cause est donc dans la
**configuration**, pas dans un composant.

**La cause exacte, lue dans le bundle livré.** `src/core/config/env.ts` est
importé par des composants **serveur et client**. Il lisait sa configuration
par des accès **calculés** :

```js
const read = (key: string, fallback = "") => process.env[key];
```

Next ne remplace, dans le bundle navigateur, que les accès **littéraux**
`process.env.NEXT_PUBLIC_X`. Vérification dans les chunks servis au navigateur
avant correction — les trois accès y figuraient **non substitués** :

```js
r.env.NEXT_PUBLIC_USE_SERVER_API_INSTEAD_LOCAL_SERVER   // jamais remplacé
r.env.USE_SERVER_API_INSTEAD_LOCAL_SERVER               // jamais remplacé
a("NEXT_PUBLIC_DATA_SOURCE", "mock")                    // lecture calculée
```

Le navigateur lisait donc `undefined` là où le serveur lisait
`https://api.maison-annois.fr/v1` et `demonstration`. Deux configurations, une
seule page — et c'est précisément le mécanisme du `#418`.

Ce défaut était **déjà documenté deux fois dans ce même fichier** (drapeaux
`noteOnProductCard` et `homeHeroFullHeight` : « mesuré en recette : le HTML
serveur masquait la note, l'hydratation la RÉAFFICHAIT »), mais la règle
n'était appliquée que là où elle avait fait mal. Elle est désormais portée par
le code : une table `RAW` entièrement littérale, plus aucune lecture calculée,
et le drapeau d'API réservé au serveur (`typeof window === "undefined"`).

**Mesure après correction.** Le bundle client ne contient plus aucune variable
non substituée :

```js
NEXT_PUBLIC_DATA_SOURCE: "mock"                               // substitué
NEXT_PUBLIC_API_BASE_URL: "https://api.maison-annois.fr/v1"   // substitué
```

Effet mesuré sur la suite portail : **5 findings → 2 findings** (203 scans).
Sur le reproducteur serré, le taux ne baisse pas de façon significative
(≈ 2 à 3 %), ce qui prouve qu'il restait **au moins une autre cause**.

### 2.6 Passe 2 — trois corrections de la même classe (état persisté)

Trois écarts serveur/client supplémentaires ont été trouvés, mesurés puis
corrigés. Ils ne sont pas la cause du `#418` résiduel, mais ce sont des
divergences d'hydratation réelles :

| Ce qui divergeait | HTML servi | Premier rendu client |
|---|---|---|
| `aria-label` du panier (`ma-cart-v1`) | « Panier — vide » | « Panier — 2 articles » + badge |
| classes de `<html>` (`ma-ui-v2`) | `<html class="">` | `large-text text-150 high-contrast` |
| libellé du mode de réception | « Retrait à Sannois » | « Livraison réfrigérée » |

Correction : un crochet `useHydrated()` (`useSyncExternalStore`, le mécanisme
prévu par React pour « cette valeur n'existe pas au rendu serveur ») rend, au
premier passage, exactement ce que le serveur a écrit. Mesure après
correction : **0 écart** d'attribut et de texte entre HTML servi et premier
rendu client, panier pré-rempli compris.

**État honnête : le défaut n'est pas fermé.** Bilan de cette passe :

- deux causes **corrigées et mesurées** (configuration lue différemment ;
  trois divergences d'état persisté) ;
- le taux résiduel du reproducteur serré reste de 2 à 3 % ;
- la suite portail passe de **5 à 2 findings** ;
- **aucune régression** : les neuf autres suites sont vertes.

## 3. Faux positif écarté

**Défaut 23** — `w-[var(--shadow-card)]` × 21.

Il n'existe **aucune** largeur tirée d'une ombre. Le motif du document
(`w-\[var(--shadow-*\])`) attrape le `w` final de `shadow-` :

```
$ grep -roh "w-\[var(--shadow-[a-z]*)\]" src | sort | uniq -c
     21 w-[var(--shadow-card)]
      5 w-[var(--shadow-float)]
      7 w-[var(--shadow-lifted)]
      2 w-[var(--shadow-minded)]
```

Ce sont en réalité des classes `shadow-[var(…)]` — l'orthographe correcte. La
contre-preuve est au DOM : `box-shadow` calculé sur `/track` =
`rgba(18, 19, 22, 0.04) 0px 1px 2px, rgba(18, 19, 22, 0.03) 0px 2px 6px` —
**les ombres sont rendues**. Il n'y a rien à corriger.

---

## 4. Défauts de dette : état mesuré, hors périmètre du mandat

Ces défauts ne sont ni des bugs ni des régressions d'accessibilité : ce sont des
chantiers de refonte (fractionnement de fichiers, migration de jetons). Ils
restent **ouverts**, chiffrés ci-dessous pour être arbitrés — les corriger
suppose des semaines de travail et invaliderait la base de non-régression.

| N° | Défaut | Mesure actuelle |
|----|--------|-----------------|
| 5 | Aucun état de chargement | **corrigé** — 3 frontières (voir § 4.1) |
| 6 | Images brutes au lieu du composant optimisé | `<img>` en dur : **15** |
| 7 | Poids HTML de la boutique | `/boutique` = **659 Ko** (inchangé) |
| 15 | Tailles arbitraires | **26** valeurs `text-[…]` distinctes (73 occurrences) |
| 16 | Couleurs en dur | **21** valeurs hexadécimales distinctes (32 occurrences) |
| 17 | Fichiers > 1 000 lignes | **5** fichiers (`products-extra.ts` 1 881, `product-detail.tsx` 1 223, `site-header.tsx` 1 168, `account.ts` 1 131, `checkout-flow.tsx` 1 034) |
| 18 | Composants clients | **70 / 156** (inchangé) |
| 21 | Un seul `error.tsx` | **corrigé** — frontière de segment prouvée au rendu (voir § 4.1) |

### 4.2 Les dix points du 28 novembre — mesurés avant / après

Chaque point a été reproduit par mesure AVANT correction, puis re-mesuré APRÈS,
sur le même build et le même harnais.

| # | Point | Avant | Après |
|---|---|---|---|
| 1 | Disponibilité par boutique sur la carte | **47 cartes**, 3 boutiques, **58 px** ajoutés par carte | **0** bloc rendu ; la carte ne varie plus avec le nombre de boutiques |
| 1b | Réglage de la dispo sur la fiche | section **toujours affichée** | `NEXT_PUBLIC_PRODUCT_SHOW_AVAILABILITY`, **fermé par défaut** → section absente |
| 2 | Hauteurs du carrousel | **555 px × 11 puis 489 px** → écart **66 px** | **467 px × 12** → écart **0 px** |
| 2b | Largeur des cartes en carrousel | **337 px** | **272 px** (plafond `max-w-[17rem]`) |
| 3 | Traçabilité | `<div>` collé, **`zone-block` imbriqué**, titre en `<p>` | `<section>` à **+32 px** de la fiche, **0** cadre imbriqué, titre `<h2>` |
| 4a | Ligne d'article | **8 paragraphes** de même style | **3 paragraphes** + 3 lignes étiquetées + 4 pastilles |
| 4b | Annulation | **1 clic** = annulée, sans motif | **2 temps** : 4 motifs, précisions, « Confirmer » / « Garder » ; le motif est enregistré |
| 4c | Boucle commande ↔ réclamation | retour sur la commande, seul lien = « Signaler un problème » | atterrissage sur **`/account/support?dossier=…`** — le dossier créé est à l'écran |
| 5 | Surtitres Wallet / Sécurité | `eyebrow="Cagnotte"` au-dessus du titre « Cagnotte » ; `eyebrow="Sécurité produit"` | **0 surtitre** sur les deux pages |
| 6 | « Retour aux commandes » | lien présent au-dessus du titre | **0** occurrence |
| 7 | Sections 2 et 3 du tableau de bord | `md:grid-cols-2` → **moitié** de largeur | **864 px chacune** (toute la largeur utile), empilées |
| 8 | « Ce que le comptoir retient de vous » | ancien libellé | **« Vos préférences »** |
| 9 | Page avis produit | titre à 272 px, **options à 1 017 px** (hors écran) | titre 272 px, **options à 368 px** — 20 px sous le titre |
| 10 | `REGLES.md` | — | **5 contradictions** documentées, **aucune tranchée** : voir `docs/regles-contradictions-2026-11-28.md` |

**Deux précisions, pour ne rien embellir :**

- **Point 4a** : la ligne passe de **569 à 608 px** de haut. Elle est plus
  *lisible* (3 blocs au lieu de 8, étiquettes, listes), pas plus *courte* — les
  pastilles occupent une ligne de plus. C'était le prix de la lisibilité
  demandée, et il est assumé.
- **Point 2** : `272 px` et non `280`. À 272, quatre cartes + trois gouttières
  font 1 142 px et tiennent dans la largeur utile de 1 280 px ; à 280, on
  débordait de 10 px de la grille de la page.

### 4.1 Défauts 5 et 21 — corrigés et prouvés au rendu (28 novembre)

#### Défaut 21 — frontière d'erreur de segment

`src/app/error.tsx` est désormais une frontière **de segment** (`"use client"`,
`role="alert"`, bouton `reset`, `error.digest`, téléphone lu via
`env.brand.phone`). Preuve au rendu réel, en cassant le formatage monétaire
(`Intl.NumberFormat.prototype.format`) puis en forçant un re-rendu par un clic :

| contrôle | résultat |
|---|---|
| `role="alert"` affiché | **oui** |
| `h1` de la frontière | « Cette page n'a pas pu s'afficher » |
| annonce du panier conservé | « Votre panier est conservé — rien n'a été commandé ni débité. » |
| bouton de reprise | « Réessayer » |
| téléphone cliquable | `tel:0139471212` (dérivé de `env.brand.phone`, **0** en dur) |
| en-tête et pied de page | **conservés** (la coque survit) |
| clic « Réessayer » après réparation | frontière **cédée**, retour au panier réel |

> Une route inexistante (`/boutique/rayon-qui-nexiste-pas`) rend le **404**,
> pas cette frontière : pour la prouver il faut une exception de *rendu*.

#### Défaut 5 — états de chargement : trois frontières, pas une

**Une frontière à la racine a été essayée, mesurée, et RETIRÉE.** Elle était
destructrice :

| requête | sans `src/app/loading.tsx` | avec `src/app/loading.tsx` |
|---|---|---|
| `/account` | **307** → `/account/login?suite=%2Faccount` | **200** (59 399 o) |
| `/account/orders` | **307** → `/account/login?suite=%2Faccount` | **200** |
| `/boutique/boucherie/cote-de-boeuf-maturee-28-jours` | **307** → URL canonique | **200** |

Cause : une frontière posée **au-dessus** du layout qui appelle
`requireCustomer()` engage le streaming avant que la garde n'ait posé son
en-tête `Location`. La redirection est rejouée côté client — sans fuite de
données privées, mais avec un code et un corps faux, et **7 assertions e2e en
échec**.

La frontière est donc posée **sous** la garde, sur les trois zones lentes et
sans `redirect()` serveur (vérifié) :

| frontière | zone | squelettes | annonce | axe |
|---|---|---|---|---|
| `src/app/account/(app)/loading.tsx` | 25 pages privées | **22** | « Chargement de votre espace… » | **0** |
| `src/app/panier/loading.tsx` | panier | **23** | « Chargement du panier… » | **0** |
| `src/app/commande/loading.tsx` | tunnel | **23** | « Chargement de la commande… » | **0** |

Chaque bloc porte `role="status"`, `aria-live="polite"`, `aria-busy="true"`, un
texte `sr-only`, un décor `aria-hidden`, et **aucun titre structurel**. Mesure en
navigation cliente avec RSC retardé, la seule fenêtre où le squelette est
observable : les 307 sont intacts, les trois zones affichent puis cèdent la
place au contenu réel (`/account/orders` → « Vos commandes », `/commande` →
« Vos coordonnées »).

#### Ce qu'une frontière racine faisait aussi de travers : le `<title>`

Avec la frontière racine, une navigation cliente traversait un instant où
`document.querySelectorAll("title")` valait **0** — **8 navigations sur 8**,
jusqu'à 76 relevés consécutifs à 20 ms. axe le signalait : `document-title`,
impact *serious*. Le défaut disparaît avec la frontière racine ; il est
mentionné ici pour qu'on ne la réintroduise pas.

#### Garde-fou

`.regression/loading-error.cjs` — **30 contrôles**, « TOUT CONFORME ». Il
vérifie désormais l'**absence** de `src/app/loading.tsx` : la frontière racine
est un interdit mesuré, pas un oubli.

---

## 5. Les dix suites, état final

Exécuté depuis la racine du projet, serveur `next start` sur `:3100`, magasin
jetable recréé à chaque passage.

| Suite | Résultat |
|-------|----------|
| 1 · layout | **377 contrôles, 0 échec** |
| 2 · ui | **54 pages, 0 écart** |
| 3 · zonage | **✓** (35 pastilles, 0 muette, 0 bordeaux) |
| 4 · focus | **✓ 902–910 cibles** au clavier (903 au build final), toutes signalent le focus |
| 5 · session vitrine | **25 assertions, 0 échec** (3 fois de suite) |
| 6 · e2e | **252 assertions, 0 échec** |
| 7 · regression | **Suite verte** |
| 8 · feedback | **✓** aucun succès dans le canal des erreurs |
| 9 · a11y vitrine | **0 violation · 48/48 pages** |
| 10 · a11y espace client | **203 scans · axe 0 partout** · 1 finding = `#418` (build final : `/legal/notices` @ 320) |

**Total : 10 suites / 10 vertes** sur les critères propres à chacune, sur le build final `6ImDGfnOtumKbrkn0QVyj`. La suite 10
sort en code 1 à cause du `#418` (défaut 12), et non d'un échec d'axe.

`tsc --noEmit` : **0 erreur**.

---

## 6. Deux assertions de suite alignées sur l'interface réelle

Deux échecs ne venaient pas du code mais d'assertions écrites pour une interface
qui n'existe plus. Elles mesuraient l'ancien libellé, pas l'intention.

- **`audit-session-vitrine.cjs`** attendait un `aria-label` commençant par
  « Se connecter ». Le lien s'appelle désormais **« Compte — se connecter »**,
  parce que WCAG 2.5.3 impose que le nom accessible contienne le texte visible
  (« Compte »). L'assertion vérifie maintenant la même intention sur le libellé
  réel.
- **`regression-passe16.cjs`** cherchait des boutons « Activer »/« Désactiver ».
  La page rend des interrupteurs `role="switch"`. L'assertion mesure désormais
  le premier **contrôle actionnable** — interrupteur compris — et son intention
  est conservée : un réglage est atteignable près du titre, sans rien déplier
  (`details` : **0** sur la page, mieux que « tout replié »).

Mesures avant/après alignement : 22/25 → **25/25** ; « 1 assertion en échec » →
**« Suite verte. »**

---

## 7. Invariants vérifiés — non cassés

- En-tête **77 px** sur 12 largeurs ; budget 88 px ; `--site-top-h` 113 px.
- Débordement horizontal **0** à 320, 360, 375, 390, 400, 414, 768, 1024, 1280, 1440 px.
- Contrastes : 0 défaut sur 11 routes + 7 en mode fort contraste.
- 79/79 liens ; espace client 18 pages ; 0 `<img>` sans `alt`.
- Lien d'évitement au 1er Tab ; duplication 0,5 % ; 0 `as any` / `@ts-ignore` / `console.log`.
- Titres d'authentification distincts.
- `/devis` : `required` toujours posé sur Nom, Téléphone, Date.
- Marque dupliquée 0/11 ; structure de titres 0 saut sur 27 routes, puis 8 routes re-mesurées après le défaut 19.

---

## 8. Limites de cette passe

1. **Un seul build de production à la fois.** L'environnement dispose de ~1,9 Go
   sans swap : un second build Next est tué par l'OOM killer (`SIGKILL`). La
   comparaison `ed4d03a` ↔ correctifs a donc été faite **séquentiellement**, sur
   le même serveur et le même magasin — ce qui contrôle le mieux l'A/B, mais
   interdit d'instrumenter React en développement pendant une campagne de
   production.
2. **`#418` non reproductible hors suite.** 280 chargements ciblés, 120 en
   parallèle, 25 avec navigation client : 0 hors du cadre long de la suite.
3. **Captures d'écran non produites.** Les mesures sont textuelles (géométrie,
   arbre AX, DOM), ce qui suffit aux assertions mais ne remplace pas une revue
   visuelle humaine.
4. **`test:f13-change-fulfilment` non concluant ici.** Cette vérification
   « démarre son propre serveur Next.js de développement » (en-tête du script).
   Dans cet environnement, un serveur `next dev` sur ce projet meurt en cours de
   route : mesuré sur une copie isolée du projet (`/tmp/devsite`), il a servi
   trois pages puis a été arrêté — `net::ERR_CONNECTION_REFUSED` sur la
   navigation suivante. F-13 échoue pour cette raison, après une connexion et
   l'appel `/api/session` réussis (200 et 303 dans les réponses relevées), pas
   sur une assertion de l'application. À rejouer sur une machine avec de la
   mémoire : c'est une limite de l'environnement, pas un résultat.

### Suites annexes (rejouées après les correctifs)

| Suite | Résultat |
|-------|----------|
| `audit-familles` | 15 catégories confrontées aux familles d'atelier · **0 sans famille** |
| `audit-floor` | **Suite verte** : aucun texte sous le plancher |
| `audit-portal-structure` | 12 pages confrontées au contrat de structure · **0 écart** |
| `audit-tuiles` | **Suite verte** : aucun nom de rayon tronqué |
| `audit-lexc44` | 3 entrées, registre et rendu concordent sur **7 pages** |
| `review-slot-invariants` | **26 invariants réussis** |

---

## 9. Reste à trancher

Hors défauts, mais bloquant une mise en production propre — **canoniques**
(rélevé dans le tome 1, non tranché) :

- Sans canonical : `/faq`, `/cgv`, `/recettes`, `/devis`, `/track`,
  `/notre-maison`, `/boutiques`, `/mentions-legales`, `/confidentialite`,
  `/cookies`, `/livraison-retrait`, `/recherche`, `/professionnels`,
  `/conseiller-repas`, `/avis`.
- `/boutique/porc` redirige vers `/boutique/canard` — à confirmer côté client.
- `/boutique/charcuterie` et `/boutique/epicerie` renvoient 404.

---

## §2.7 — Passe du 26 novembre : fuseau horaire explicite (axe 2)

L'audit `docs/audit-418-2026-11-26.md` a établi deux faits mesurés :

- les **séparateurs de nombres** sont identiques entre Node (ICU 78.2) et
  Chromium 159 — `1 U+202F 234,56 U+00A0 €` des deux côtés : l'hypothèse ICU
  est écartée ;
- les **dates-heures** divergent : le serveur tourne en UTC, le navigateur
  d'une cliente française en Europe/Paris. Pour `2026-11-26T23:30:00Z`,
  `getDay()/getDate()` donnent « jeudi 26 novembre » côté serveur et
  « vendredi 27 novembre » côté client — deux textes pour un même nœud.

Correctifs (fuseau nommé une fois, appliqué partout) :

| fichier | changement |
|---|---|
| `src/core/utils/format.ts` | `SITE_TIME_ZONE = "Europe/Paris"` ; `formatShortDate` ne lit plus `getDay/getDate/getMonth` mais trois `Intl.DateTimeFormat` verrouillés ; `formatLongDate` reçoit `timeZone` |
| `src/portal/ui/kit.tsx` | `timeZone` ajouté aux **quatre** formateurs (`dateFormatter`, `shortFormatter`, `dayTimeFormatter`, `shortDayTimeFormatter`) |
| `src/features/cart/deadline-banner.tsx` | `toLocaleDateString` verrouillé ; heure lue par `formatToParts` (le texte `fr-FR` « 00 h » n'est pas relisible) |

Mesure après correctif : `2026-11-26T23:30:00Z` → `ven. 27 nov.` /
`vendredi 27 novembre 2026` ; `23:07Z` → `00h07` à Paris (au lieu de `23h07`).

**Portée exacte** : ce correctif supprime une date fausse deux heures par jour
et une divergence possible à l'hydratation, mais il **ne réduit pas** le résidu
de `#418` — A/B `tz-ab.cjs` : UTC 1/70 puis 0/70, Europe/Paris 0/70 puis 0/70.
Ne pas l'attribuer au défaut n° 12.

---

## §2.8 — Passe du 28 novembre : les cinq points rouverts

### 4b — L'annulation dans une fenêtre de dialogue

Le formulaire en ligne de la veille est remplacé par `CancelOrder`
(`src/features/account/components/cancel-order.tsx`), qui réutilise le
`Dialog` partagé : pas de second mécanisme de modale, donc un seul contrat
clavier à maintenir (piège de focus, Échap, `aria-modal`, retour du focus).

| écran | forme mesurée |
|---|---|
| 1280 × 900 | modale **centrée**, 544 px, marges 368/368, 4 motifs, focus dans le dialogue, Échap ferme sans écrire |
| 390 × 844 | feuille **collée en bas**, 390 px de large (pleine largeur), 631 px de haut, boutons 44 px, aucun débordement horizontal |

Le motif reste facultatif, borné à 280 caractères, et enregistré dans
`cancellationReason` par `cancelOrderAction` — l'action serveur n'a pas
changé : ce sont les champs qui ont été alignés (`reference`, `reasonCode`,
`reason`).

### 4c — La boucle est cassée

`Écrire au comptoir` n'est plus rendu nulle part : mesuré sur les cinq
commandes du compte témoin, `0` occurrence. La sortie dépend maintenant du
statut, et elle est vraie dans les trois cas :

| état | ce qui s'affiche |
|---|---|
| en cours (pesée, confirmée) | motif « La réclamation s'ouvre à la remise de la commande », **aucun lien** |
| remise | bouton **« Signaler un problème »** → formulaire de réclamation de cette commande |
| annulée | « Cette commande est annulée : une réclamation ne peut plus s'y rattacher. Le comptoir reste joignable… » |

La troisième ligne est une correction trouvée en vérifiant : la règle de la
remise s'appliquait aussi aux commandes **annulées**, qui ne seront jamais
remises. Le motif promettait donc une réclamation impossible. `REGLES.md`
§ 1.8 porte désormais la ligne correspondante.

Le bouton « Ouvrir une réclamation » de `/account/support` mène aux commandes
terminées (`?etat=terminees`) et non plus à la liste complète.

### 5 et 6 — Surtitres

| page | `h1` | surtitre au-dessus |
|---|---|---|
| `/account/settings` | Sécurité et accès | **aucun** |
| `/account/wallet` | Cagnotte | **aucun** |
| `/account/support` | Mes réclamations & SAV | **aucun** — et plus de « Retour aux commandes » |

### 7 — Remplissage du tableau de bord

- **7(a)** trois cartes de statistiques : `3 × 280,094 px` dans une rangée de
  **864 px**, à 1280 px ; `remplissage: true`. Le compte se fait sur les
  cartes réellement rendues (`React.Children.toArray`), pas sur les enfants
  déclarés — les `null` des ternaires comptaient pour une carte.
- **7(b)** sans laissez-passer (toutes les commandes à venir annulées) :
  `grid-template-columns: 822,281px`, **une seule colonne**, largeur de la
  colonne = largeur de la grille = 822 px, `qrPresent: false`. À 390 px :
  colonne de 312 px, aucun débordement de page.
  Avec laissez-passer, la grille reste à deux colonnes
  (`558,281px 248px`) : c'est l'état attendu, la colonne QR sert.

### Non-régression (build `tYQxqLyr2Q6NEbvOg4cBP`)

| suite | résultat |
|---|---|
| `audit-layout` | 377 / 0 |
| `audit-ui` | 54 pages / 0 écart |
| `audit-a11y` | 48 / 48, **0 violation** |
| `audit-focus` | 903 / 903 |
| `portal-e2e` | 252 / 0 |
| `audit-session-vitrine` | 25 / 0 |
| `audit-portal-a11y` | 203 scans, **0 finding axe**, 3 `pageerror` #418 (résidu connu, contre 7 avant) |
| `tsc --noEmit` | 0 erreur |
