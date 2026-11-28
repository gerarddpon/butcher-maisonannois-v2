# Maison Annois — Cahier des charges fonctionnel, technique et design (v2.0)

**Boucherie · Charcuterie · Volailles — Sannois, Franconville, Ermont (Val-d'Oise), depuis 1922**
**Version 2.0 — 28 novembre 2026**
**Statut :** Document de référence unifié (vitrine e-commerce + portail client + architecture & sécurité)

---

## Sommaire

1. [Synthèse exécutive & principes directeurs](#1-synthèse-exécutive--principes-directeurs)
2. [Architecture applicative & sécurité](#2-architecture-applicative--sécurité)
3. [Système de design adaptable (couleurs, typographie, rythme)](#3-système-de-design-adaptable-couleurs-typographie-rythme)
4. [Accessibilité (WCAG 2.2 AA) & ergonomie tactile](#4-accessibilité-wcag-22-aa--ergonomie-tactile)
5. [Spécifications fonctionnelles — Vitrine & Tunnel](#5-spécifications-fonctionnelles--vitrine--tunnel)
6. [Spécifications fonctionnelles — Espace client (`/account`)](#6-spécifications-fonctionnelles--espace-client-account)
7. [Règles métier autoritaires & conformité légale](#7-règles-métier-autoritaires--conformité-légale)
8. [Performance, SEO & résilience](#8-performance-seo--résilience)
9. [Critères d'acceptation & définition de terminé](#9-critères-dacceptation--définition-de-terminé)

---

## 1. Synthèse exécutive & principes directeurs

Maison Annois commercialise des pièces de boucherie, volailles et préparations artisanales **vendues principalement au poids**, découpées à la commande et remises en retrait Click & Collect (3 boutiques du Val-d'Oise) ou expédiées en colis réfrigéré (0–4 °C).

Ce cahier des charges **v2.0** consolide l'ensemble des arbitrages métier, techniques, ergonomiques et réglementaires validés dans le code de production, lève les ambiguïtés relevées lors des audits successifs et définit des standards souples sur l'expression visuelle tout en restant strict sur la véracité métier, l'accessibilité et la sécurité.

| # | Principe directeur | Exigence concrète dans l'interface et le code |
| --- | --- | --- |
| **P1** | **Incertitude affichée dès l'origine** | Tout produit au poids affiche le prix au kilo TTC, l'estimation par portion et la fourchette bornée à ±`tolerancePercent` (5 % par défaut). L'écart éventuel au-delà du plafond est absorbé par la Maison. |
| **P2** | **Le poids et le centime sont les vérités** | Tous les montants transitent et se calculent en **centimes entiers TTC** (zéro flottant monétaire). Tout prix forfaitaire reste accompagné d'une référence au poids ou au format. |
| **P3** | **Serveur autoritaire** | Aucune tarification, réduction, statut de commande ou règle d'arrhes envoyé par le navigateur n'est cru sans recalcul côté serveur contre le catalogue et le moteur de règles. |
| **P4** | **Règles versionnées & traçables** | Les barèmes d'arrhes, coupures et mentions légales sont versionnés (`DepositRuleVersion`, `MarketConfig`). Chaque commande fige la version en vigueur à sa création. |
| **P5** | **Un seul écosystème, deux contextes** | La vitrine éditoriale et l'espace client partagent la même grammaire de composants (`Button`, `Badge`, `Card`, `Dialog`, `Toast`), tout en adaptant la densité et le fond à l'usage (lecture vs gestion). |
| **P6** | **Accessibilité & inclusion universelles** | Conformité **WCAG 2.2 AA** mesurée automatiquement : corps 16 px, plancher absolu 12 px, cibles ≥ 44 px (24 px max pour liens inline), mode texte agrandi, contraste renforcé, réduction de mouvement. |

---

## 2. Architecture applicative & sécurité

### 2.1 Frontières serveur / client (Next.js App Router + React 19)

- **RSC par défaut :** Les pages de contenu, fiches catalogue, recettes (`/recettes`, `/recettes/[slug]`), FAQ (`/faq`) et écrans du portail sont rendus en **React Server Components** ; `'use client'` est strictement cantonné aux îlots interactifs (tiroir panier, sélecteur de poids, formulaire de devis, tunnel de commande, assistant réclamation).
- **Isolation serveur (`server-only`) :** Les modules manipulant les sessions, cookies signés, empreintes cryptographiques, hachage et ingestion de commandes (`src/portal/auth/*`, `src/portal/services/orders-ingest.ts`, `src/core/http/security.ts`) importent explicitement `server-only`.
- **Mode de données (`NEXT_PUBLIC_DATA_SOURCE`) :** Deux modes exclusifs (`mock` | `api`). Le magasin JSON local (`.data/portal.json`, hors Git) refuse de s'ouvrir lorsque le mode `api` est actif (`assertMockStoreMode`). Toute lecture de variable `NEXT_PUBLIC_*` passe par un accès littéral dans `src/core/config/env.ts`.

### 2.2 Sécurité périmétrique, API & RGPD

| Domaine | Solution autorisée et attendue |
| --- | --- |
| **Middleware périmétrique (`src/middleware.ts`)** | Pose les en-têtes `Content-Security-Policy`, `X-Frame-Options: SAMEORIGIN`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy` et `Strict-Transport-Security` (en HTTPS). Bloque en `403` toute mutation `/api/*` dont l'`Origin` diffère du `Host`. Redirige les requêtes non authentifiées vers `/account/**` (hors `/account/login`, `/account/register`, `/account/reset`, `/account/verify`, `/account/oauth`) avant le rendu RSC, en complément de `requireCustomer()`. |
| **Validation & assainissement (`Zod` + `sanitizePlainText`)** | Toute route API mutante (`POST /api/commandes`, `POST /api/devis`, `POST`/`DELETE /api/favourites`) valide son payload avec **Zod**, vérifie la provenance Same-Origin (`isSameOriginRequest`) et applique une limitation de débit par fenêtre glissante (`rateLimit`, statut `429` avec `Retry-After`). |
| **Ingestion autoritaire des commandes (`ingestOrder`)** | Le serveur résout chaque `slug` produit au catalogue, vérifie la disponibilité, recalcule le prix unitaire/ligne/total en centimes, réévalue les arrhes via `rulesService.simulate()` et contrôle le solde cagnotte (`walletUseFor`) avant persistance et émission de facture. |
| **Authentification & sessions** | Mots de passe (12–200 caractères) hachés en `scrypt` (sel 16 octets). Sessions stockées par empreinte SHA-256 en cookie `HttpOnly`, `SameSite=Lax`, `Secure` en HTTPS (inactivité 2 h, durée absolue 30 j, rotation à la connexion). Redirections `suite` filtrées par `safeNext()` (chemins internes uniquement). |
| **Cookies visiteurs & favoris** | Cookie `ma_visitor` signé par HMAC-SHA256 (`timingSafeEqual`), créé uniquement à la première écriture de favori, puis fusionné automatiquement dans le compte client à la connexion. |
| **Consentements RGPD** | Tout opt-in commercial (`marketingOptIn`, `smsOptIn`) est obligatoirement initialisé à **`false`** (`emptyDraft`). Les traceurs analytiques et de personnalisation sont soumis au consentement explicite. |
| **JSON-LD sans `dangerouslySetInnerHTML`** | Les scripts `<script type="application/ld+json">` utilisent des enfants texte sérialisés via `serializeJsonLd()` (neutralisant `<`, `>`, `&`, `\u2028`, `\u2029`) au lieu de `dangerouslySetInnerHTML`. |

---

## 3. Système de design adaptable (couleurs, typographie, rythme)

Ce cahier des charges définit **des rôles visuels, des seuils de contraste et une hiérarchie**, tout en **autorisant l'évolution des familles typographiques et des teintes exactes** dans les jetons de thème (`src/app/globals.css` et `src/app/design-tokens.css`), sous réserve de préserver la cohérence de marque et la conformité WCAG 2.2 AA.

### 3.1 Architecture des couleurs par rôle sémantique (palette flexible)

Plutôt que d'imposer des codes hexadécimaux immuables, le système exige **6 rôles chromatiques** configurés par jetons CSS (`--color-*`) :

| Rôle sémantique | Usage dans l'interface | Contraintes impératives (WCAG 2.2 AA) | Palette actuelle (référence Maison Annois) |
| --- | --- | --- | --- |
| **Encre principale & structure** | Titres, corps de texte, icônes, chrome sombre (pied de page, barre d'action) | Contraste texte ≥ **4,5:1** sur les fonds clairs (`>= 7:1` recommandé pour le corps) | Gamme `ardoise` (`#121316` → `#474c54`) |
| **Fonds papier & surfaces** | Fond vitrine, bandes narratives alternées, fond de travail du portail | Contraste suffisant entre fond portail et cartes blanches (`border` net ou écart de tonalité) | Gamme `lin` (`#fbf9f5`, `#f5f1e9`, `#e7e0d3`), `--portal-cream` (`#efebdf`), blanc `#ffffff` |
| **Accent primaire (action & prix)** | Boutons primaires, prix au kilo, liens d'action, indicateur actif | Contraste ≥ **4,5:1** avec le texte clair (`lin-50` / blanc) et sur fond clair | Gamme `bordeaux` (`#6d1619` → `#9b2226`) |
| **Accent métallique / éditorial** | Sur-titres (`overline`), filets d'honneur, étoiles d'avis, badges de savoir-faire | Si utilisé en texte, contraste ≥ **4,5:1** (ex. `laiton-700`); sinon réservé aux filets/icônes (≥ 3:1) | Gamme `laiton` (`#5a4420` → `#f4ecdd`) |
| **Filets de séparation vs contrôles** | Séparateurs décoratifs (`lin-200`/`300`) vs bordures de champs et sélecteurs | **Bordures de contrôles interactifs ≥ 3:1** (WCAG 1.4.11) | `lin-400` (`#9a8e77`, ~3,23:1 sur blanc) |
| **États métier & sémantiques** | Disponible/Prêt (`success`), Attention/Presque complet (`warning`), Erreur/Alerte (`danger`), Neutre/Info (`info`) | **Couleur jamais seule** (toujours accompagnée d'un libellé ou pictogramme). Pas de pastille statut en teinte primaire (`bordeaux`) dans le portail (`audit-zonage.cjs`) | `sauge`, `ocre`, `danger`, `info` |

> **Règle d'évolution des palettes :** Toute nouvelle déclinaison chromatique (saisonnière, marque blanche ou refonte) est permise en modifiant uniquement les variables `@theme` et `design-tokens.css` sans modifier les composants, à condition que les suites de contraste et `audit-zonage.cjs` passent à 100 %. **Interdiction formelle** d'écrire des codes hexadécimaux ou des valeurs `rgb(...)` en dur dans les composants `.tsx`.

### 3.2 Système typographique par rôle (polices flexibles)

Les polices ne sont pas figées à vie : elles sont injectées via `next/font/local` (ou `next/font/google` auto-hébergé si approuvé) dans `src/app/fonts.ts` et reliées aux **piles sémantiques** de `design-tokens.css`. Toute substitution est permise dès lors qu'elle respecte la distinction des 3 rôles suivants :

| Rôle typographique | Variable CSS | Rôle éditorial / fonctionnel | Référence actuelle (interchangeable via `fonts.ts`) |
| --- | --- | --- | --- |
| **Éditorial / Titres vitrine** | `--font-serif` | Titres (`display`, `h1`–`h4`), noms de pièces produit, citations avis | **Fraunces** (ou toute serif éditoriale à fort caractère avec graisses 400–700) |
| **Interface / Corps & chiffres** | `--font-sans` | Libellés, descriptions, formulaires, prix, poids, badges | **Inter** (ou toute sans-serif humaniste/néo-grotesque à chiffres tabulaires `tabular-nums`) |
| **Espace client (portail)** | `--font-portal-heading`, `--font-portal-body`, `--font-portal-conversation` | Titres opérationnels, tableaux financiers, zones de réclamation/messagerie | **Plus Jakarta Sans** + **Inter** + **DejaVu Sans** (ou paire sans-serif lisible à faible fatigue visuelle) |

**Échelle & plancher :**
- Corps par défaut : `1rem` (**16 px**).
- **Plancher absolu mesuré :** **12 px** (`0.75rem`) — aucun texte calculé à l'écran (ni mention légale, ni unité, ni badge) ne doit descendre sous 12 px (`scripts/audit-floor.cjs`).
- Chiffres financiers, poids et horaires : `tabular-nums` systématique, format français (virgule décimale, espace insécable avant `€`).

### 3.3 Rythme spatial, Hero compact, Conteneurs & Primitives `cva`

- **Conteneurs normalisés :** `--container-shell` (`80rem` / `1280px`), `--container-checkout` (`75rem`), `--container-header` (`90rem`) avec gouttière fluide `--gutter`.
- **Hero d'accueil — Mode compact vs Pleine hauteur :**
  - En mode **compact** (mode par défaut favorisant l'apparition du bandeau de réassurance et de l'amorce des rayons au-dessus de la ligne de flottaison sur 1280 × 800), la grille du Hero doit conserver une respiration verticale généreuse via les tokens Tailwind responsives : **`pt-10 pb-8 sm:pt-12 sm:pb-9 lg:pt-14 lg:pb-10`** (~56 px en haut et ~40 px en bas sur grand écran, zéro valeur fixe en dur). La carte produit vedette flottante (`spotlight`) reste contenue dans cette marge sans mordre sur le bandeau suivant.
  - En mode **pleine hauteur** (`HOME_HERO_ON_FULL_HEIGHT=true`), la grille occupe `min-h-[calc(100dvh-var(--header-height))]` avec `pb-14 pt-10 lg:pb-16 lg:pt-14`.
- **Continuité du fond portail & intégrité du pied de page (`AppShell` + `SiteFooter`) :**
  - Le fond crème du portail (`--portal-cream`) s'étend jusqu'au pied de page via la coque parente (`AppShell` : `has-[.portal,.portal-auth]:bg-[var(--portal-cream)]`).
  - **Interdiction des marges négatives de recouvrement** sur `PortalShell` : le pied de page (`SiteFooter`) doit impérativement conserver sa séparation supérieure (`mt-20`) et son rembourrage vertical complet (`py-14 sm:py-16`) sur l'ensemble des pages authentifiées comme sur la vitrine.
- **Primitives UI déclaratives (`cva`) :** `Button`, `Badge` et `Card` (`src/shared/ui/`) reposent sur `class-variance-authority` (`cva`) et `cn()`. Les actions primaires/secondaires adoptent la forme **pilule** (`rounded-pill`) avec hauteur minimale de 44 px (`h-11` à `h-14`) ; les segments de choix utilisent des bordures nettes (`lin-400`) plutôt que des pilules concurrentes.

### 3.4 Imagerie & packshots

- Utilisation systématique de **`next/image`** (`Image`) pour les photos éditoriales, fiches recettes, cartes catégories, cartes produits, vignette vedette et tiroir panier, avec attribut `sizes` adapté à la colonne réelle et `priority` sur le LCP au-dessus du pli.
- **Packshots produits :** fond neutralisé (`packshot` / `packshot-flat`), `object-contain` + `mix-blend-multiply` — jamais de recadrage agressif ni de voile sombre sur les découpes.

---

## 4. Accessibilité (WCAG 2.2 AA) & ergonomie tactile

- **Cibles tactiles :** ≥ **44 × 44 px** pour tout bouton, sélecteur, icône d'action, fermeture de dialogue ou ligne de retrait (`min-h-11` / `size-11` / zone active étendue `.tap-zone`) ; ≥ **24 px** minimum toléré uniquement pour les liens textuels en ligne dans un paragraphe ou tableau (WCAG 2.5.8).
- **Annonces dynamiques (`aria-live`) :** Toute variation de prix, de poids estimé, de compteur de résultats ou d'état de téléversement annonce sa mise à jour via `aria-live="polite"`. Les erreurs bloquantes de validation utilisent `role="alert"`.
- **Cohérence nom accessible / libellé visible (WCAG 2.5.3) :** Aucun `aria-label` ne réécrit le texte visible à l'écran ; si un complément est nécessaire (ex. fourchette de prix sur un bouton de portion ou nom de boutique sur « Horaires & accès »), il est ajouté en suffixe `.sr-only`.
- **Mobilité & confort :** Mode « Texte agrandi » et « Contraste + » accessibles depuis l'utilitaire d'en-tête ; support natif de `prefers-reduced-motion` coupant les animations et transitions décoratives.
- **Formulaires & assistants :** Pas d'attribut HTML `required` sur un champ caché dans un onglet/étape `hidden` (validation serveur + gestion d'erreur explicite étape par étape, comme dans `ClaimWizard`). Attributs JSX React normalisés (`strokeWidth`, `strokeLinecap`, `strokeLinejoin`).

---

## 5. Spécifications fonctionnelles — Vitrine & Tunnel

- **Navigation & recherche :** En-tête à double rangée claire (utilitaires + 8 familles/rayons + recherche prédictive + sélecteur de mode retrait/livraison + accès compte + panier). Sur mobile, barre d'action fixe (appel direct + accès panier nommé) avec dégagement `--bar-clearance` sur `<main>`.
- **Catalogue & filtres (`/boutique`, `/boutique/[categorie]`) :** Grille de sous-rayons et facettes (mode de cuisson, labels, origine, tranche de prix, portions). Cible d'évolution : synchronisation bidirectionnelle URL (`?sous-rayon=`, `?tri=`, facettes) pour partage et navigation historique navigateur.
- **Fiche produit (`SmartWeightSelector`) :**
  - Trois modes de saisie : **par convives** (2/4/6/8+ × appétit léger/normal/généreux), **au poids exact** (curseur + saisie directe en grammes, pas de 50/100 g), ou **à la pièce / colis**.
  - Affichage permanent du prix au kilo, de la fourchette ±`tolerancePercent`, du délai de préparation et des options de parage/cuisson.
- **Panier & tiroir (`MiniCartDrawer`, `/panier`) :**
  - Ajout rapide silencieux depuis les grilles avec toast de confirmation.
  - Suppression de ligne non destructive avec **action « Annuler » (`restoreLine`)** dans un toast dédié.
  - Jauge dynamique vers le seuil de livraison offerte (`PROVISIONAL_FREE_ABOVE_CENTS`, à faire converger vers la règle serveur).
  - Alerte automatique sur la ligne imposant le délai le plus long (`slowestLine`).
- **Tunnel de commande (`/commande`) :** 3 étapes (Coordonnées → Retrait/Livraison & Créneau → Récapitulatif arrhes/solde & Règlement), choix de paiement (« Arrhes en ligne », « Totalité en ligne » ou « Payer au retrait » si `counterAllowed`), consentements RGPD décochés par défaut.
- **Recettes (`/recettes`, `/recettes/[slug]`) & FAQ (`/faq`) :** Rendues côté serveur avec liens directs vers les découpes du catalogue et filtrage instantané sans double requête client.
- **Devis événements (`/devis`) :** Formulaire validé par Zod côté client et serveur (`POST /api/devis`) générant une référence unique `DEV-YYMMDD-XX-HHHH`.

---

## 6. Spécifications fonctionnelles — Espace client (`/account`)

- **Tableau de bord (`/account`) :**
  1. Bandeau de repères synthétiques (`StatStrip`) : commandes en cours, reste à régler, factures disponibles, points de fidélité.
  2. Carte clé (`portal-zone-key`) du **prochain retrait ou livraison** avec frise d'étapes, bouton « Payer et suivre », modification de créneau en dialogue (si autorisée par les droits) et **laissez-passer QR** avec zoom plein écran (`PassZoom`).
  3. **Rangée 2 colonnes sur `md` et `lg` (`md:grid-cols-2`) :** « Solde à régler au retrait » et « Vos documents » alignés côte à côte à hauteur égale (`flex-col` + lien de pied aligné).
  4. **Rangée 2 colonnes sur `md` et `lg` (`md:grid-cols-2`) :** « Vos préférences » et « Votre statut » (critère de fidélité transparent + numéro du comptoir).
  5. Grille d'accès rapide avec compteurs calculés côté serveur.
- **Arrhes, acomptes & consignes (`/account/deposits`) :**
  - Synthèse chiffrée en 3 cartes (« Versé », « À régler au retrait », « Déjà reversé »).
  - **En-tête explicatif complet :** le bouton dépliant « En savoir plus » sous le titre doit obligatoirement afficher la **règle concrète issue de `getMarketConfig()`** (marché actif, version de barème, distinction juridique arrhes/acompte, plafond de versement, plafond de doublement en cas d'annulation boutique, ajustement au poids réel) — jamais une phrase de renvoi vide.
  - Tableau chronologique des mouvements (`StatusTable`) + simulateur d'issue en cas d'annulation + bloc unique et non redondant d'explication juridique (`art. L. 214-1 C. conso.`).
- **Réclamations (`/account/orders/[no]/claim`) :** Assistant en 3 étapes (`ClaimWizard`) avec rappel permanent de l'article/lot/DLC sélectionné, téléversement local prévisualisé sans fuite de métadonnées EXIF (`PhotoUploader`, max 5 photos / 5 Mo, photo requise uniquement pour le motif `quality`), et validation serveur stricte.
- **Autres écrans du portail :** Commandes, suivi invité (`/track`), factures & XML structuré, préférences de découpe & bacs isothermes, cagnotte & cartes cadeaux, abonnements (préavis 3 j), compte pro B2B (SIREN + 2FA), rappels de sécurité produit (`/account/safety`) et confidentialité / effacement à 30 j (`/account/privacy`).

---

## 7. Règles métier autoritaires & conformité légale

Les valeurs de référence ci-dessous s'alignent avec `REGLES.md` et `src/portal/config/market.ts` :

1. **Moteur d'arrhes (`deposit-engine.ts`, v4) :**
   - Livraison réfrigérée (`R-DEL`) : 100 % en ligne (`override`).
   - Événementiel > 72 h (`R1b`) : 50 % (min 50 €, max 600 €).
   - Pièce d'exception / sur-mesure (`R1`) : 50 % des lignes concernées (min 10 €, max 300 € ; plafonné à 30 € pour tier `trusted`).
   - Panier ≥ 120 € (`R2`) : `max(30 %, 40 €)`, plafond 300 €.
   - Panier 50–119,99 € au retrait (`R2b`) : 20 % (min 10 €).
   - Panier ≤ 49,99 € standard au retrait (`R3`) : choix client en ligne ou au comptoir (sauf tier `watch` / `prepay`).
2. **Tolérance de pesée :** ±5 % (`env.product.weightTolerancePercent`, configurable 0–20 %). Au-delà, blocage atelier et appel client ou ajustement ; trop-perçu remboursé sous 3 jours ouvrés.
3. **Créneaux & coupures :** Granularité 30 min, horizon 14 j, cut-off par défaut 2 h avant créneau, délais produit (`0 h` / `24 h` / `48 h` / `72 h`), fermeture dimanche/lundi selon boutique, jours fériés FR automatiques.
4. **Droit de rétractation & conformité :** Denrées périssables exclues du droit de rétractation de 14 j (`art. L. 221-28 C. conso.`), garantie légale de conformité de 2 ans (`art. L. 217-7` et `L. 217-12`) et médiation CM2C (`art. R. 616-1`) explicitement publiées en pied de page et dans le portail.
5. **Programme de fidélité & avis :** 1 point par euro encaissé, 320 points de bienvenue (idempotent), 15 points par avis vérifié (`REVIEW_POINTS`), validité points 730 j / bons 365 j.

---

## 8. Performance, SEO & résilience

- **Polices :** Chargement exclusif via `next/font/local` (préchargement automatique sur `Fraunces` et `Inter` ; `preload: false` sur les polices secondaires du portail).
- **SEO & métadonnées :** `metadataBase` piloté par `siteOrigin()` (`https://www.maison-annois.fr` par défaut), balises canoniques par route, `robots.ts` excluant `/panier`, `/commande`, `/account`, `/track`, `/api`, et `sitemap.ts` couvrant pages fixes, rayons, fiches produits (`pageSize: 500`) et recettes.
- **Données structurées JSON-LD :** `Butcher` (Organization), `WebSite` (`SearchAction`), `CollectionPage`, `Product` (prix au kg `UnitPriceSpecification` + `AggregateRating`), `Recipe`, `FAQPage` et `BreadcrumbList`.
- **Frontières de chargement et d'erreur :** `global-error.tsx`, `error.tsx` (zéro `console.error`, reprise `reset()` + lien téléphone), `not-found.tsx` et squelettes `loading.tsx` (`role="status"`, `aria-busy="true"`) sur les segments clés (`/boutique`, `/boutique/[categorie]`, `/boutique/[categorie]/[produit]`, `/recettes`, `/panier`, `/commande`, `/account`).

---

## 9. Critères d'acceptation & définition de terminé

Une livraison n'est déclarée conforme qu'à l'issue des vérifications suivantes :

1. **Typage & compilation :** `npm run typecheck` (`tsc --noEmit`) → **0 erreur** ; `npm run build` (`next build`) → **succès complet** sans avertissement bloquant.
2. **Contrôles statiques & qualité :**
   - `node scripts/audit-feedback.cjs` → vert (aucun code de succès dans le canal d'erreur).
   - Aucun `console.log`, aucun `any` implicite ou explicite, aucun `dangerouslySetInnerHTML`, aucun secret exposé côté client.
3. **Contrôles dynamiques (Playwright + axe-core) :**
   - `scripts/audit-floor.cjs` → **0 texte sous 12 px** à 390 px et 1280 px.
   - `scripts/audit-zonage.cjs` → respect strict des tons de statut.
   - Aucun débordement horizontal de 320 px à 1440 px et en mode confort texte agrandi.
4. **Revue visuelle & fonctionnelle :** Vérification des zones sensibles (Hero compact, pied de page en zone `/account/**`, alignement 2 colonnes du tableau de bord `/account`, dépliant de règle active sur `/account/deposits`).
