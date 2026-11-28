# Maison Annois — Cahier des charges fonctionnel, technique et design (v2.0)

**Boucherie · Charcuterie · Volailles — Sannois, Franconville, Ermont (Val-d'Oise), depuis 1922**
**Version 2.0 — 28 novembre 2026**
**Document de référence :** `cdc-maison-annois-v2.md` (successeur de `docs/cdc-maison-annois.md` v1.0)
**Artefact exécutable associé :** application Next.js 15 (App Router) + React 19 du dépôt `butcher-maisonannois-v2`

---

## Sommaire

1. [Synthèse exécutive](#1-synthèse-exécutive)
2. [Architecture applicative, sécurité & refactorisations v2.0](#2-architecture-applicative-sécurité--refactorisations-v20)
3. [Personas](#3-personas)
4. [Arborescences](#4-arborescences)
5. [Parcours clés](#5-parcours-clés)
6. [Spécifications écran par écran](#6-spécifications-écran-par-écran)
7. [Design system adaptable (couleurs, typographie, rythme)](#7-design-system-adaptable-couleurs-typographie-rythme)
8. [Règles métier autoritaires & conformité légale](#8-règles-métier-autoritaires--conformité-légale)
9. [Modèle de données](#9-modèle-de-données)
10. [Matrices RBAC et notifications](#10-matrices-rbac-et-notifications)
11. [Indicateurs de performance](#11-indicateurs-de-performance)
12. [Périmètre MVP / V2 et recommandations techniques](#12-périmètre-mvp--v2-et-recommandations-techniques)
13. [Questions ouvertes](#13-questions-ouvertes)

[Annexe A — Vérification & audits automatisés v2.0](#annexe-a--vérification--audits-automatisés-v20)

---

## 1. Synthèse exécutive

**Cinq lignes.** Maison Annois vend de la viande au kilo, découpée à la commande, dans trois boutiques du Val-d'Oise (Sannois, Franconville, Ermont) : le site ne doit pas « digitaliser » ce métier, il doit le rendre commandable sans le trahir. Le cœur produit associe un **sélecteur de poids intelligent** (convives, poids précis ou pièce), un **moteur d'arrhes versionné** (`DepositRuleVersion`) qui protège l'atelier sans braquer le client, et un **portail client complet (`/account` + `/track`)** couvrant suivi de commande, modification de créneau (F-13), rétractation, réclamations avec avoir PDF, facturation structurée (e-invoicing / XML), préférences d'atelier, abonnements, cagnotte, cartes cadeaux, espace professionnel B2B (SIREN + TOTP 2FA) et confidentialité RGPD. L'application Next.js 15 / React 19 (37 routes applicatives générées, zéro erreur TypeScript) fonctionne en mode démonstration isolé (`PORTAL_DATA_DIR`, `NEXT_PUBLIC_DATA_SOURCE=mock`) comme en mode API serveur, avec autorité stricte côté serveur sur les prix, arrhes, capacités et cagnottes.

**Huit principes directeurs**

| # | Principe | Conséquence concrète dans l'interface et le code v2.0 |
| --- | --- | --- |
| **P1** | **L'incertitude est dite, jamais cachée** | Le prix affiché est une estimation ; la fourchette ±5 % (`env.product.weightTolerancePercent`) et le prix après pesée apparaissent dès la fiche produit, dans le panier, au tunnel et sur la confirmation. |
| **P2** | **Deux publics, un seul écosystème** | Corps à 16 px, plancher typographique strict à 12 px (`--text-floor`), cibles tactiles ≥ 44 px (notices bornées par le registre `LEXC_44`), boutons « Texte plus grand » et « Contraste + » en bandeau haut, parcours critiques réalisables sans compte (`/track`). |
| **P3** | **Le poids et le centime sont les vérités** | Tous les montants transitent et se calculent en **centimes entiers TTC** (zéro flottant monétaire). Tout prix forfaitaire conserve une référence au poids ou au format. |
| **P4** | **Chaque règle commerciale est publiable, versionnée, simulée** | Aucune valeur d'arrhes, de coupure ou de délai légal en dur dans les vues : tout vient d'une `DepositRuleVersion` et d'une `MarketConfig` versionnée (`src/portal/config/market.ts`), avec traçabilité sur chaque commande. |
| **P5** | **Le créneau est une ressource finie** | Capacités par boutique × créneau (retrait par nombre de commandes ; livraison par commandes + cumul des kg), délais produit/options et fermetures/jours fériés : revalidation serveur systématique avant écriture (`availableOrderChangeSlotsFromRepositories`). |
| **P6** | **L'atelier et la conformité d'abord** | Fiches de découpe détaillées, avis de rappel sécurité (`/account/safety`), mentions art. L. 221-28 par ligne, réclamations avec photo obligatoire sur défaut de fraîcheur, preuve de remise et relevé de température (`POD_RETENTION_DAYS`). |
| **P7** | **La confiance se calcule mais ne se montre pas** | Le score de fiabilité pilote les arrhes et plafonds ; le client ne voit que le bénéfice positif (« arrhes plafonnées ») ou la règle neutre applicable, jamais une note punitive. |
| **P8** | **Serveur autoritaire & un seul code métier** | Moteur d'arrhes, créneaux, droits (`orderEntitlements`), ingestion (`ingestOrder`) et cagnotte (`walletUseFor`) sont recalculés côté serveur ; aucun payload navigateur n'est cru sans vérification contre le catalogue et la base. |

---

## 2. Architecture applicative, sécurité & refactorisations v2.0

Dépôt de référence initial (`docs/cdc-maison-annois.md` v1.0) comparé et enrichi jusqu'à la livraison v2.0. Cette section consigne à la fois l'héritage architectural conservé, les corrections critiques apportées sur l'existant et la couche sécurité/RSC introduite en v2.0.

### 2.1 Ce que nous gardons de l'existant

| Élément | Pourquoi on le garde | Où il atterrit |
| --- | --- | --- |
| Entrées de rayons simples avec accroche | Un client pressé comprend un rayon en 2 secondes | `/boutique` et carrousel/tuiles de `/` |
| Rayon « Méchoui & Réceptions » séparé | Besoin événementiel réel, délai 72 h, panier élevé | `/boutique/mechoui` et `/devis` |
| Règles métier externalisées et versionnées | Évite tout hardcoding d'arrhes ou de coupures | `DepositRuleVersion` + `src/portal/config/market.ts` |
| Sélecteur de créneau contraint par délai, capacité et fermeture | Empêche les commandes intenables | `src/core/rules/slots.ts` + `src/portal/services/order-slots.ts` |
| Prix au kilo systématique & `gramsPerPerson` | Norme du métier et ergonomie « par convives » | `SmartWeightSelector` + `ProductCard` |
| Tolérance ±% affichée en fourchette | Honnêteté et confiance client | Fiche produit, `/panier`, `/commande`, confirmation |
| Ajustement par tier de fiabilité + `counterAllowed` | Maîtrise du risque de non-retrait sans pénaliser les fidèles | `src/core/rules/deposit-engine.ts` + `reliability.ts` |
| Modèle de statut à branches (`PortalStatus`) | Même socle, séparation nette Retrait vs Livraison | `src/portal/core/status.ts` + `entitlements.ts` |

### 2.2 Ce qui a été corrigé et durci (v1 → v2.0)

| Défaut constaté | Risque | Correction livrée en v2.0 |
| --- | --- | --- |
| Absence de garde périmétrique Edge et en-têtes dispersés | CSRF sur mutations API, fuite de referrer sur le portail privé, iframes/XSS | `src/middleware.ts` (CSP, `X-Frame-Options: SAMEORIGIN`, `X-Content-Type-Options: nosniff`, `Permissions-Policy`, `HSTS` en HTTPS, contrôle `Origin`/`Host` en `403` sur `/api/*`, `Referrer-Policy: no-referrer` sur `/account*` et `/track*`, garde cookie `/account/**`) + `next.config.mjs`. |
| Ingestion `POST /api/commandes` faisant confiance au payload client | Forgerie de prix, de statut, d'arrhes ou de montant de cagnotte | `src/portal/services/orders-ingest.ts` (`ingestOrder`) : validation **Zod** (`orderIngestSchema`, `depositClass` domaine `"standard" \| "sur-mesure" \| "exception"`, champs optionnels/nullables sécurisés), recalcul autoritaire contre `catalogueService.getProduct()`, réévaluation des arrhes et plafonnement strict de `walletCents` via `walletUseFor` + idempotence. |
| Routes mutantes sans limitation ni assainissement uniforme | Spam devis/commandes, injection texte | `src/core/http/security.ts` (`isSameOriginRequest`, `rateLimit` 429 avec `Retry-After`, `sanitizePlainText`) sur `/api/commandes`, `/api/devis`, `/api/favourites`. |
| Données structurées JSON-LD via `dangerouslySetInnerHTML` | Surface XSS potentielle sur contenus catalogue/recettes | `src/shared/lib/json-ld.ts` (`serializeJsonLd` neutralisant `<`, `>`, `&`, `\u2028`, `\u2029`) + composant `<JsonLd />` sans `dangerouslySetInnerHTML`. |
| Mismatch d'hydratation React #418 sur l'état session client | Erreur console et clignotement d'en-tête entre SSR visiteur et `sessionStore` | `src/shared/lib/use-hydrated.ts` (`useHydrated`) utilisé dans `utility-rail.tsx`, `site-header.tsx`, `account-aware-link.tsx` et `change-fulfilment-dialog.tsx` (`disabled={!hydrated}` évitant tout clic pré-hydratation). |
| Bouton F-13 et rendu `/account/orders/[no]` sensibles aux micro-latences | 11 `await` séquentiels provoquant des retards de streaming RSC | Parallélisation `Promise.all` dans `src/app/account/(app)/orders/[no]/page.tsx`. |
| Défauts de mise en page mobile/tablette (`320–768 px`) et cibles < 44 px | Débordement horizontal, texte < 12 px, cartes tronquées | `src/portal/ui/kit.tsx` (`min-w-0`, `equalHeight`), `support/[ref]/page.tsx` (`grid-cols-[minmax(0,1fr)]`, `min-h-11`), `portal-nav.tsx` et `change-fulfilment-dialog.tsx` (plancher 12 px `--text-floor`), `button.tsx` (`variant="link"` `min-h-11`), `home-sections.tsx` (`Hero` compact, `Reassurance` `size-9`, `EventBand`), `@source not "../../docs"` dans `globals.css`. |
| Pages `/recettes`, `/recettes/[slug]`, `/faq` en rendu client superflu + balises `<img>` brutes | Poids JS inutile, LCP dégradé | Passage en React Server Components + généralisation `next/image` (`Image`) avec `sizes` et `priority`. |

### 2.3 Frontières serveur / client, authentification & RGPD

- **Isolation serveur (`server-only`) :** Tous les modules d'authentification (`src/portal/auth/*`), d'ingestion (`src/portal/services/orders-ingest.ts`), d'audit, de génération PDF/XML et de sécurité HTTP (`src/core/http/security.ts`) importent explicitement `server-only`.
- **Mode de données (`NEXT_PUBLIC_DATA_SOURCE`) :** Deux modes exclusifs (`mock` | `api`). Le magasin JSON local (`PORTAL_DATA_DIR/portal.json` ou `.data/portal.json`, exclu de Git) refuse de s'ouvrir lorsque le mode `api` est actif (`assertMockStoreMode`). Toute lecture de `NEXT_PUBLIC_*` passe par `src/core/config/env.ts`.
- **Authentification & sessions :** Mots de passe (12–200 caractères) hachés en `scrypt` (sel 16 octets). Sessions stockées par empreinte SHA-256 dans un cookie `HttpOnly`, `SameSite=Lax`, `Secure` en HTTPS (inactivité 2 h, durée absolue 30 j, rotation à la connexion). Redirections `suite` filtrées par `safeNext()`. OAuth Google / démo isolé via `/account/oauth/*`.
- **Anti-énumération & codes d'accès :** Les écrans `/account/login`, `/account/reset` et `/track` retournent des messages neutres sans révéler l'existence d'un compte ou d'une commande ; les codes OTP à 6 chiffres sont hachés/rédigés dans l'outbox (`[code rédigé]`) après émission.
- **Cookies visiteurs & favoris :** Cookie `ma_visitor` signé HMAC-SHA256 (`timingSafeEqual`), créé uniquement à la première écriture de favori, puis fusionné automatiquement dans le compte client à la connexion.
- **Consentements RGPD & droit à l'effacement :** Opt-in commerciaux (`marketingOptIn`, `smsOptIn`) initialisés à **`false`**. L'effacement RGPD (`/account/privacy`) anonymise identité/adresse/téléphone, détruit sessions, préférences d'atelier, adresses et allergies, mais **conserve et re-rattache** factures (obligation légale 10 ans) et réclamations tout en produisant un export JSON et une attestation PDF téléchargeable en pièce jointe (`Content-Disposition: attachment`).

---

## 3. Personas

### 3.1 Clients

| Persona | Profil | JTBD principal | Ce qui doit être vrai pour lui en v2.0 |
| --- | --- | --- | --- |
| **Marie Lefèvre / Lemoine, 41 ans** — cliente active, Sannois | Commande depuis son téléphone pour le week-end | « Quand je reçois du monde, je veux être sûre d'avoir la bonne quantité, changer mon créneau si besoin et suivre mes factures. » | Poids conseillé par convives, modification de créneau F-13 en modale, factures PDF/XML, laissez-passer QR détaché. |
| **Pierre Duval, 68 ans** — retraité, faible aisance numérique | Lit peu, préfère commander sans compte ou par téléphone | « Je veux commander comme je parle à mon boucher : “un rôti pour six”, et pouvoir suivre sans mot de passe. » | Boutons « Texte + » et « Contraste + », plancher 12 px / corps 16 px, cibles ≥ 44 px, suivi invité `/track` en 2 étapes + OTP, téléphone visible partout (`01 39 47 12 12`). |
| **Nadia Brahimi, 34 ans** — organisatrice de repas & événements | Commande méchoui / gros volumes ou demande un devis | « Pour 30 personnes, je veux savoir le délai 72 h, les arrhes et obtenir un chiffrage atelier formel. » | Rayon `/boutique/mechoui`, formulaire `/devis` (`DEV-…`), arrhes 50 % explicites, rappels J-3/J-2. |
| **Camille Roussel / Julien Kessler** — client régulier ou pro B2B | Réassort rapide, cagnotte, abonnements ou facturation SIREN | « Je veux recommander en 1 clic, imputer ma cagnotte sans erreur de centime ou facturer mon entreprise. » | Réassort F-15 aux prix courants (R10), imputation cagnotte plafonnée côté serveur, espace B2B avec vérification Luhn du SIREN et TOTP 2FA obligatoire. |

### 3.2 Équipe (atelier, gérance, comptoir)

| Persona | Rôle | JTBD | Contraintes terrain |
| --- | --- | --- | --- |
| **Karim Belhadj / Antoine Roux** — chef boucher | Pesée, découpe, ficelage, bacs isothermes | « Je veux voir les consignes exactes de coupe/épaisseur/préparation et les notes libres avec alerte allergènes. » | Tablette, mains occupées, notes atelier structurées (`/account/butchery`), avertissement contamination croisée (R9). |
| **Hélène Annois / Sophie Marchand** — propriétaire / gérante | Arbitrage des règles, modération avis, rappels sanitaires | « Je veux publier une version de règles, modérer les avis à crédit fixe, traiter les avoirs et notifier un rappel produit. » | Audit immuable de chaque action sensible, crédit d'avis indépendant de la note (15 pts). |
| **Sabrina Lopez / Thomas Renard** — comptoir & support | Remise Click & Collect, suivi colis, résolution litiges | « Je veux scanner le laissez-passer, encaisser le solde exact et suivre les réclamations jusqu'à l'avoir. » | Code de retrait `whitespace-nowrap`, statut réconciliation des arrhes et cartes cadeaux. |

---

## 4. Arborescences

### 4.1 Storefront & Espace client livrés (37 routes Next.js)

```text
/                                           Accueil éditorial (Hero, rayons, réassurance, sélection, récits)
├── /boutique                               Tous les rayons + recherche et facettes
│   └── /boutique/[categorie]               Rayon (bœuf, veau, agneau, canard, volailles, préparations-maison, mechoui, colis)
│       └── /boutique/[categorie]/[produit] Fiche produit + sélecteur de poids 3 modes + rappel sécurité + préférence atelier
│           └── /avis                       Avis vérifiés du produit
├── /panier                                 Panier + édition inline poids/découpe + annulation toast (Undo)
├── /commande                               Tunnel en 3 étapes (Coordonnées → Créneau → Paiement/Cagnotte)
│   └── /commande/confirmation?ref=         Confirmation, QR code, timeline, .ics
├── /recherche                              Recherche normalisée (accents/casse tolérés)
├── /conseiller-repas                       Conseiller repas (portionnement guidé)
├── /devis                                  Demande de devis événementiel / professionnel (POST /api/devis)
├── /recettes · /recettes/[slug]            Recettes de la Maison (RSC + liens catalogue)
├── /notre-maison · /boutiques · /avis      Identité, 3 boutiques Val-d'Oise, avis vérifiés
├── /livraison-retrait · /allergenes-origines · /professionnels · /faq
├── /cgv · /mentions-legales · /confidentialite · /cookies · /legal/notices · /legal/accessibility
├── /track                                  Suivi invité sans compte (statut + OTP 6 chiffres)
│   ├── /track/[no]                         Détail invité (lot, origine, conservation, rétractation)
│   └── /track/[no]/invoice                 Facture invité
├── /account/login · /register · /verify · /reset · /oauth/*    Entrées authentification
└── /account                                Portail client protégé (no-store, noindex, no-referrer)
    ├── /account/orders                     Liste des commandes + filtres
    │   └── /account/orders/[no]            Détail, lot, origine, allergènes, F-13 (modale créneau), message atelier
    │       ├── /bon-commande               Bon de commande
    │       ├── /facture-acompte            Facture d'acompte
    │       ├── /withdraw                   Assistant rétractation (perishable exclu art. L. 221-28)
    │       ├── /claim                      Assistant réclamation 3 étapes (photo obligatoire qualité)
    │       └── /reorder                    Réassort F-15 aux prix courants
    ├── /account/documents · /[number] · /[number]/xml    Factures séquentielles + XML structuré + empreinte
    ├── /account/payments · /account/deposits             Paiements, arrhes, consignes Pfand (règle active dépliable)
    ├── /account/support · /account/support/[ref] · /avoir Suivi réclamations 4 étapes + avoir PDF
    ├── /account/butchery · /preferences · /addresses     Consignes boucher, bacs isothermes, adresses
    ├── /account/subscriptions · /[id] · /[id]/cancel     Abonnements, mandat SCA, résiliation explicite
    ├── /account/wallet · /account/business               Cagnotte & cartes cadeaux · B2B (SIREN Luhn, devis, TOTP 2FA)
    ├── /account/reviews · /account/safety                Avis vérifiés (6 critères, crédit neutre) · Rappels sanitaires
    ├── /account/notifications · /settings · /favourites  Préférences contact, appareils/sécurité, carnet favoris
    └── /account/privacy · /export · /attestation         Export JSON, gestion traceurs, attestation PDF, effacement RGPD
```

*(Routes API internes : `/api/commandes`, `/api/devis`, `/api/favourites`, `/api/session` ; redirections legacy `/compte*` → `/account*` via `next.config.mjs`.)*

### 4.2 Back-office (Angular — phase `[LATER]`)

```text
/back                               Tableau de bord (jour, créneaux, alertes)
├── /back/commandes · /[ref]        Kanban 5 colonnes + pesée tablette + hors tolérance ±5 %
├── /back/comptoir                  Remise Click & Collect + scan QR + encaissement du solde
├── /back/clients · /[id]           Profil 360°, notes boucher, allergies, tier & dérogation
├── /back/regles · /simulateur      Moteur d'arrhes versionné + simulateur 10 paniers types
├── /back/catalogue · /[slug]       Produits, portions, classes d'arrhes, délais
└── /back/utilisateurs · /parametres Rôles RBAC, horaires, capacités, notifications
```

---

## 5. Parcours clés

### J1 — Côte de bœuf en Click & Collect

1. Accueil → rayon **Bœuf** → fiche « Côte de bœuf maturée sur os ».
2. Sélecteur de poids : mode **par convives**, 4 personnes → proposition 1,8 kg, prix estimé 89,82 €, fourchette 85,32 € – 94,32 €.
3. Épaisseur **3 cm**, préparation **parée, ficelée** (ou préférence atelier mémorisée du compte + avertissement contamination croisée R9 sur note libre) → ajout au panier.
4. Panier : alerte *« Préparation 24 h »*, choix retrait/livraison, possibilité d'annuler une suppression via toast `Annuler`.
5. `/commande` étapes 1 → 2 → 3 : coordonnées, calendrier filtré par délai/capacité, règlement arrhes ou totalité (avec option cagnotte imputée et vérifiée côté serveur via `POST /api/commandes`).
6. Confirmation `/commande/confirmation?ref=CMD-…` + laissez-passer QR + facture si réglé en totalité.

### J2 — Méchoui 72 h & Devis événementiel

1. `/boutique/mechoui` → « Agneau entier méchoui » (badge **« Sur commande 72 h »**, arrhes 50 %, plancher 50 €, plafond 600 €) ou `/devis` pour demande sur mesure (`DEV-…`).
2. Calendrier bloqué à moins de 72 h ; côté B2B (`/account/business`), le devis naît non chiffré, reçoit un chiffrage atelier, offre Accepter/Refuser, puis génère l'annonce de facture avec SIREN, catégorie d'opération et adresse de livraison.

### J3 — Réassort F-15 & modification de créneau F-13

1. `/account/orders/CMD-9003/reorder` reprend les articles disponibles **aux prix courants du catalogue** (aucune référence de prix antérieur sur denrées périssables, règle R10) et alimente le panier vitrine.
2. Sur une commande modifiable (`CMD-2452`), `orderEntitlements()` ouvre le dialogue F-13 (`ChangeFulfilmentDialog`, actif après hydratation) présentant calendrier mois/semaine/jour issu uniquement des créneaux serveur (`availableOrderChangeSlotsFromRepositories`). Toute soumission forgée ou hors capacité est rejetée sans mutation (`?erreur=creneau-indisponible`).

### J4 — Réclamation avec photo & avoir PDF

1. `/account/orders/[no]/claim` : assistant en 3 étapes avec rappel article/lot/DLC ; un motif fraîcheur/qualité bloque l'étape 3 tant qu'aucune photo n'est déposée (`PhotoUploader`, sans fuite EXIF).
2. `/account/support/[ref]` : frise 4 étapes datées (jamais « en cours » une fois close) ; pour un dossier résolu (`REC-2026-0114`), l'avoir affiché est le montant arrêté (`12,80 €`) avec PDF téléchargeable portant le même montant (`0` avoir produit sur un dossier ouvert ou refusé).

### J5 — Accès invité sans compte (G1 / G2)

1. `/track` : couple référence + identité (e-mail/téléphone). En cas d'échec, aucune donnée révélée.
2. Statut seul visible d'abord ; demande d'accès complet → envoi d'un code OTP à 6 chiffres (6 cases, panneau avantages dans la même carte, corps haché/rédigé en base) ouvrant `/track/[no]` avec lot et consignes de conservation.

### J6 — Confidentialité, effacement RGPD & rappel sanitaire

1. `/account/safety` et fiche produit concernée affichent l'avis de rappel produit actif et verrouillent l'ajout au panier tant que l'acquittement n'est pas confirmé.
2. `/account/privacy` : bloc « Gestion des cookies et traceurs » (nécessaires toujours actifs sans interrupteur), export JSON exploitable, attestation PDF téléchargeable en pièce jointe (`attachment`), et suppression de compte par modale avec inventaire préalable, case de conséquence et vérification du mot de passe.

### J7 — Abonnements, cagnotte, B2B (SIREN + 2FA) & avis vérifiés

1. `/account/subscriptions` : création depuis commande remise, authentification forte (SCA) à la première échéance carte, résiliation via page dédiée exigeant le mot-clé `RESILIER`.
2. `/account/wallet` : points fidélité issus de commandes remises, cartes cadeaux réconciliées avec leurs mouvements, rattachement (`MA-AMIS-30`), accord grammatical singulier/pluriel exact (`1 carte rattachée` / `2 cartes rattachées`).
3. `/account/business` : contrôle Luhn du SIREN avec motif explicite, paiement à échéance bloqué sans vérification de solvabilité, facturation pro bloquée tant que TOTP 2FA n'est pas activé.
4. `/account/reviews` : seuls les produits de commandes remises sont éligibles ; 6 critères d'atelier ; 15 points crédités uniquement à la publication, identiques quelle que soit la note (1★ ou 5★), sans aucun champ d'incitation.

---

## 6. Spécifications écran par écran

> Convention de lecture : **Objectif · Disposition · Composants · Microcopie · Interactions · États · Accessibilité.**

### 6.1 Accueil `/`

- **Objectif :** en 5 secondes, faire comprendre ce qu'on vend, comment on le reçoit et le savoir-faire de la Maison.
- **Disposition :** bandeau utilitaire (livraison offerte dès 99 €, `01 39 47 12 12`, `Texte +`, `Contraste +`) · en-tête collant (`SiteHeader`) · Hero compact (`pt-10 pb-8 sm:pt-12 sm:pb-9 lg:pt-14 lg:pb-10`, texte + carte vedette + photo atelier) · bandeau de réassurance divisé (4 icônes `20 px` dans cadres laiton `size-9`) · rayons (carrousel horizontal fluide `snap-proximity`) · bandeau temps juste & étapes (`EventBand`, `StepsExplainer`) · sélection produit · récits & avis · pied de page 4 colonnes (`SiteFooter`).
- **Composants :** `UtilityRail`, `SiteHeader`, `Hero`, `ReassuranceStrip`, `CategoryCarousel`, `ProductCard`, `EventBand`, `StepsExplainer`, `SiteFooter`.
- **A11y :** un seul `h1`, titres de sections hiérarchisés, icônes décoratives `aria-hidden="true" focusable="false"`, flèches de carrousel reliées via `aria-controls`, zéro débordement à `320–1920 px`.

### 6.2 Rayons `/boutique` & `/boutique/[categorie]`

- **Objectif :** qualifier l'envie et filtrer sans friction (0 troncature de nom de rayon sur 7 largeurs).
- **Disposition :** fil d'Ariane · en-tête éditorial · barre de rayons en pastilles (`CategoryPills`, cibles ≥ 44 px) · colonne de facettes collante (desktop) ou tiroir (mobile, lignes 44 px) + grille `.card-grid` (`min-w-0`, titres alignés à hauteur constante).
- **Interactions & A11y :** facettes à 14 px / interligne `1.4`, paramètre `?sous-rayon=` synchronisé, `fieldset`/`legend`, compteur en `aria-live="polite"`, `loading.tsx` dédié.

### 6.3 Fiche produit `/boutique/[categorie]/[produit]`

- **Objectif :** convertir l'intention en poids précis, options de découpe et fourchette honnête.
- **Disposition :** 2 colonnes (galerie `next/image` `packshot-flat` / `object-contain` à gauche ; prix/kg, `SmartWeightSelector` 3 modes, options radio, rappel préférence du compte + avertissement R9 contamination croisée, notice tolérance ±5 %, CTA `Ajouter au panier` ou verrouillage rappel produit à droite) + fiche technique traçabilité/allergènes/recettes/avis.
- **A11y :** `input type="range"` avec `aria-valuetext`, `aria-live="polite"` sur prix/poids, modale zoom fermable à `Échap`, `loading.tsx` dédié.

### 6.4 Mini-panier (tiroir) & `/panier`

- **Objectif :** lever les doutes sur quantité, délai le plus long (`slowestLine`), créneau et arrhes.
- **Interactions :** ajout silencieux depuis les grilles avec toast ; suppression réversible via bouton **« Annuler »** (`restoreLine`) dans le toast ; jauge livraison offerte (`99 €`) ; alerte délai préparation max.
- **A11y :** dialogue `aria-modal="true"`, restauration du focus, cibles ≥ 44 px, `loading.tsx` dédié.

### 6.5 Tunnel de commande `/commande` & Confirmation `/commande/confirmation`

- **Objectif :** 3 étapes explicites (`44 px` sur les étapes de progression), calendrier dynamique, transparence totale `Aujourd'hui réglé (carte + cagnotte)` vs `Au retrait`.
- **Sécurité :** appel `POST /api/commandes` recalculé et plafonné côté serveur (`ingestOrder`) ; consentements opt-in initialisés à `false` ; double-clic bloqué.
- **Confirmation :** référence `CMD-…`, QR code sans donnée personnelle, timeline 4 étapes, `.ics`, copie référence avec annonce vocale.

### 6.6 Portail client `/account` (vue d'ensemble & navigation)

- **Objectif :** piloter les commandes en cours et accéder aux 18 sous-écrans sans perte de contexte.
- **Disposition :** tiroir de navigation mobile plein écran accessible via bouton ≥ 44 px (`PortalNav`, libellés ≥ 12 px) + rail latéral desktop ; carte clé du prochain retrait (frise horizontale 4 étapes sur une ligne, carte laissez-passer blanche détachée, bouton F-13 `Modifier le créneau`, message à l'atelier 4 sujets) ; rangée 2 colonnes à hauteur égale (`equalHeight` sur `md:grid-cols-2`) pour « Solde à régler » & « Documents », puis « Préférences » & « Statut ».
- **Continuité visuelle :** fond `--portal-cream` continu jusqu'au pied de page (`SiteFooter` conservant `mt-20` et `py-14 sm:py-16`, aucune marge négative).

### 6.7 Commandes, documents, arrhes & support (`/account/orders/[no]`, `/documents`, `/deposits`, `/support/[ref]`)

- **Détail commande :** lot, origine, allergènes, TVA par taux, motif légal par ligne exclue de rétractation (`art. L. 221-28, 3°/4° C. conso.`), facture liée + XML structuré téléchargeable + empreinte SHA-256, bouton F-13 (`ChangeFulfilmentDialog` avec `disabled={!hydrated}`), message atelier.
- **Arrhes & consignes (`/account/deposits`) :** 3 cartes synthétiques + dépliant « En savoir plus » exposant la règle réelle issue de `getMarketConfig()` (version, plafond 50 %, doublement art. L. 214-1, ajustement au poids réel) + table chronologique + encart Pfand hors assiette TVA.
- **Support (`/account/support/[ref]`) :** responsive `grid-cols-[minmax(0,1fr)]` mobile, vignette `ProductThumb`, frise close sans étape « en cours », avoir arrêté + PDF téléchargeable.

---

## 7. Design system adaptable (couleurs, typographie, rythme)

Le système définit **des rôles sémantiques, seuils de contraste et contraintes de rythme** centralisés dans `src/app/globals.css`, `src/app/design-tokens.css` et `src/app/fonts.ts`, permettant toute évolution visuelle sans réécrire les composants.

### 7.1 Couleurs sémantiques (WCAG 2.2 AA)

| Rôle sémantique | Tokens CSS | Contrainte impérative | Palette de référence v2.0 |
| --- | --- | --- | --- |
| **Encre principale & chrome** | `--color-ardoise-900` → `500` | Contraste texte ≥ 4,5:1 (≥ 7:1 sur corps) | `#121316` → `#474c54` |
| **Fonds papier & portail** | `--color-lin-50/100/200`, `--portal-cream` | Séparation nette entre fond portail et cartes `#ffffff` | `#fbf9f5`, `#f5f1e9`, `#e7e0d3`, `#efebdf` |
| **Accent primaire (action)** | `--color-bordeaux-700` → `500` | Contraste ≥ 4,5:1 ; **interdit sur les pastilles de statut portail** | `#6d1619` → `#9b2226` |
| **Accent éditorial / laiton** | `--color-laiton-700` → `200` | ≥ 4,5:1 si texte (`laiton-700`), ≥ 3:1 pour filets/cadres | `#5a4420` → `#f4ecdd` |
| **Bordures de contrôles** | `--color-lin-400` | Bordures d'inputs/boutons ≥ 3:1 sur blanc (WCAG 1.4.11) | `#9a8e77` (~3,23:1) |
| **États métier (zonage)** | `success`, `warning`, `danger`, `info`, `brass`, `slate` | **Couleur jamais seule** ; un ton = un sens (`audit-zonage.cjs`) | Sauge, Ocre, Danger, Info, Laiton, Ardoise |

*Interdiction d'écrire des couleurs hexadécimales ou `rgb(...)` en dur dans les composants `.tsx`.*

### 7.2 Typographie par rôle

- Injectée via `next/font/local` dans `src/app/fonts.ts` (`Fraunces` en `--font-serif` et `Inter` en `--font-sans` préchargés ; `Plus Jakarta Sans` et `DejaVu Sans` pour `--font-portal-*` avec `preload: false`).
- **Échelle :** corps `1rem` (`16 px`) ; **plancher absolu 12 px (`--text-floor: 0.75rem`)** vérifié sur 94 pages × largeurs par `audit-floor.cjs`.
- **Chiffres :** `tabular-nums` systématique, format `fr-FR` (virgule décimale, espace insécable avant `€`).

### 7.3 Espacement, cibles tactiles, primitives `cva` & imagerie

- **Conteneurs :** `--container-shell` (`80rem`), `--container-checkout` (`75rem`), `--container-header` (`90rem`), gouttières `--gutter`, `.card-grid` sans débordement à `320 px` (`minmax(0, 1fr)`).
- **Primitives `cva` (`src/shared/ui/{button,badge,card}.tsx`) :** `Button` pilule (`rounded-pill`, `h-11` à `h-14`, `variant="link"` conservant `min-h-11`), `Badge` toujours accompagné d'un libellé, `Block` avec `min-w-0` et `equalHeight`.
- **Registre `LEXC_44` :** seules les 3 exceptions déclarées (`footer-link`, `topbar-phone`, `carousel-arrow`) sont admises sous 44 px (notices 24–44 px bornées par `audit-lexc44.cjs`).
- **Imagerie :** `next/image` généralisé ; packshots `object-contain` + `mix-blend-multiply`.
- **Mouvement :** `--ease-artisan`, durée ≤ 240 ms, neutralisation complète sous `prefers-reduced-motion` et mode confort.

---

## 8. Règles métier autoritaires & conformité légale

1. **Moteur d'arrhes (`src/core/rules/deposit-engine.ts`, v4) :**
   - `R-DEL` (livraison réfrigérée) : 100 % en ligne (`override`).
   - `R1b` (événementiel > 72 h) : 50 %, plancher 50 €, plafond 600 €.
   - `R1` (`sur-mesure` / `exception`) : 50 % des lignes concernées, plancher 10 €, plafond 300 € (`cap-at` 30 € pour tier `trusted`).
   - `R2` (panier ≥ 120 €) : `max(30 %, 40 €)`, plafond 300 €.
   - `R2b` (panier 50–119,99 € au retrait) : 20 %, plancher 10 €.
   - `R3` (panier ≤ 49,99 € standard) : choix en ligne ou au comptoir (sauf tiers `watch` / `prepay`).
2. **Pesée & tolérance :** ±5 % ; tout dépassement bloque l'enregistrement jusqu'à ajustement ou accord client ; trop-perçu remboursé sous 3 jours ouvrés.
3. **Créneaux & capacités :** granularité 30 min, horizon 14 j, coupure par défaut 24 h par boutique (`MarketConfig.cutoffs`) et 2 h en prise de commande, délais produit `0 / 24 / 48 / 72 h`, jours fériés FR calculés. Retrait plafonné en nombre de commandes ; livraison plafonnée en commandes + cumul des kg (`order-slots.ts`).
4. **Droit de rétractation & médiation :** exclusion des denrées périssables motivée par ligne (`art. L. 221-28, 3°/4° C. conso.`), garantie légale de conformité de 2 ans (`art. L. 217-12 C. conso.`), médiation CM2C publiée en pied de page et dans le portail.
5. **Fidélité, cagnotte & avis :** 320 points de bienvenue (idempotent), 15 points par avis vérifié **uniquement à la publication** (indépendant de la note), plafond d'imputation cagnotte recalculé et vérifié serveur (`ingestOrder` + `walletUseFor`).

---

## 9. Modèle de données

Les entités canoniques sont typées en TypeScript strict dans `src/core/domain/*` et `src/portal/repositories/contracts.ts` :

- **Catalogue & panier :** `Category`, `Product` (`depositClass: "standard" | "sur-mesure" | "exception"`), `Variant`, `PreparationOption`, `CartLine` (persistance `ma-cart-v1` v2).
- **Commandes & finances :** `Order` (`CMD-XXXX`), `OrderLine`, `DepositRuleVersion`, `DepositRule`, `DepositDecision`, `Payment`, `OrderEvent`, `Invoice` / XML e-invoicing, `CreditNote` (`avoir` PDF).
- **Client, portail & B2B :** `Customer`, `Session`, `Address`, `ButcheryPreference`, `GiftCard` & `GiftCardTransaction`, `LoyaltyEntry`, `Subscription` (mandat SCA), `BusinessProfile` (SIREN + 2FA `totpSecret`), `QuoteRequest` (`DEV-…`), `SupportClaim`, `PrivacyDeletionRequest`.
- **Logistique, qualité & conformité :** `Store`, `Slot`, `DeliveryTracking` (relevé température + `POD_RETENTION_DAYS`), `ProductRecall`, `Review` (6 critères atelier), `NotificationLog` (corps OTP rédigés), `AuditLogEntry`, `WasteLog`, `Recipe`.

Contraintes transverses : montants exclusivement en **centimes entiers TTC** ; dates ISO 8601 en UTC affichées `fr-FR` ; suppression logique / anonymisation RGPD conservant les pièces comptables 10 ans.

---

## 10. Matrices RBAC et notifications

### 10.1 Permissions (contrôlées côté serveur)

| Permission | Propriétaire | Gérant | Boucher | Comptoir | Livreur |
| --- | :---: | :---: | :---: | :---: | :---: |
| `orders.read` | ✔ | ✔ | ✔ | ✔ | ✔ |
| `orders.write` / `orders.cancel` | ✔ | ✔ | — | ✔ | — |
| `orders.weigh` / `waste.write` | ✔ | ✔ | ✔ | — / ✔ | — |
| `orders.noshow` / `rules.write` | ✔ | ✔ | — | — | — |
| `rules.publish` / `users.manage` / `settings.manage` | ✔ | — | — | — | — |
| `customers.read` | ✔ | ✔ | — | ✔ | ✔ |
| `customers.write` / `catalogue.write` / `analytics.read` | ✔ | ✔ | — | — | — |

### 10.2 Notifications (`NotificationLog` + `outbox`)

- Envois transactionnels immédiats : confirmation commande, pesée effectuée, prête au retrait, non-retrait, incident chaîne du froid (< 2 h), accusé de rétractation (obligatoire), résiliation d'abonnement immédiate, demande d'effacement.
- Envois sur consentement explicite (`opt-in`) uniquement : offres saisonnières, demandes d'avis J+1.
- Sécurité outbox : aucun code OTP invité conservé en clair après émission (`[code rédigé]`).

---

## 11. Indicateurs de performance

| KPI | Définition | Cible |
| --- | --- | --- |
| Taux d'ajout au panier | Sessions avec ajout / sessions fiche | ≥ 22 % |
| Complétion tunnel / abandon étape 2 | Commandes / checkouts ; sorties créneau | ≥ 62 % / ≤ 18 % |
| Écart de pesée & litiges | Moyenne `|écart %|` ; réclamations / pesées | ≤ 2,5 % / ≤ 0,8 % |
| Taux de no-show & temps remise | Non-retraits ; médiane comptoir | ≤ 3 % / ≤ 90 s |
| Accessibilité automatisée | `axe-core` (48 scans vitrine + 203 scans portail) | **0 violation** (atteint) |
| Plancher typo & cibles | `audit-floor.cjs` + `audit-lexc44.cjs` | **0 écart** (atteint) |

---

## 12. Périmètre MVP / V2 et recommandations techniques

### 12.1 Périmètre livré vs phase ultérieure `[LATER]`

- **Livré et vérifié en v2.0 :** Storefront complet (catalogue 8 rayons, sélecteur 3 modes, conseiller repas, recettes/FAQ RSC, recherche, panier Undo, tunnel 3 étapes + cagnotte, devis `DEV-…`), Portail client complet (`/account/*` : commandes, F-13, factures PDF/XML, arrhes/Pfand, rétractation, réclamations/avoir PDF, réassort F-15, consignes boucher, abonnements SCA, cagnotte/cartes cadeaux, B2B SIREN + TOTP 2FA, livraison/température, avis vérifiés, rappels sécurité, RGPD export/attestation/anonymisation), Suivi invité OTP (`/track`), Sécurité Edge/API (`middleware.ts`, `security.ts`, `orders-ingest.ts`).
- **Phase `[LATER]` :** Back-office Angular 19 (`/back/*` spécifié ci-dessus) et branchement Stripe/Chronofresh/transporteur réel derrière les dépôts `repositories/api.ts`.

### 12.2 Stack & outillage validés

- **Next.js 15.5 (`App Router`) + React 19 + TypeScript strict (`tsc --noEmit`)**
- **Tailwind CSS v4** (`@theme` + `design-tokens.css`) + **`class-variance-authority` (`cva`)**
- **Zod** (validation client & serveur) + **Zustand** (état client versionné `ma-cart-v1`)
- **Playwright (`playwright-core`) + `axe-core` + `tsx`** pour les suites de non-régression automatisées (`scripts/*`).

---

## 13. Questions ouvertes

| # | Question | Impact | Statut |
| --- | --- | --- | --- |
| 1 | Étendre « tout régler au retrait » au-delà de 50 € pour `trusted` ? | R3 / `counterAllowed` | **[À valider par le client]** |
| 2 | Remboursement partiel automatique sous 3 j vs manuel sous 48 h sur R-DEL ? | R-DEL, support | **[À valider par le client]** |
| 3 | Règle de capacité par créneau (retrait vs livraison) | Calendrier | **Résolu (19 nov. 2026)** : retrait en commandes, livraison en commandes + kg ; plafonds par boutique à confirmer. |
| 4 | Broche et charbon inclus ou en option sur le méchoui ? | Catalogue, panier | **[À valider par le client]** |
| 5 | Jours fériés ouvrés exceptionnels (ex. 15 août) ? | `slots.ts` | **[À valider par le client]** |
| 6 | Traitement fiscal définitif des contenants consignés (`outside_scope` vs `standard_rate`) ? | `MarketConfig.deposit.pfandTaxTreatment` | **[À valider avec expert-comptable]** |
| 7 | Conservation des notes boucher & allergies entre commandes (durée RGPD) ? | Profil, confidentialité | **[À valider par le client]** |
| 8 | Mode « commande téléphonique assistée » en back-office ? | Back-office, RBAC | **[À valider par le client]** |

---

## Annexe A — Vérification & audits automatisés v2.0

### A.1 Contrôles de compilation, typage et qualité statique

| Contrôle | Commande | Résultat vérifié (28 nov. 2026) |
| --- | --- | --- |
| Typage strict | `npm run typecheck` (`tsc --noEmit`) | **0 erreur** |
| Build production Next.js 15 | `npm run build` | **37/37 routes générées**, exit `0` |
| Qualité retours utilisateur | `node scripts/audit-feedback.cjs` | **Vert** (aucun code succès dans le canal d'erreur) |
| Familles atelier × catégories | `node scripts/audit-familles.cjs` | **15/15 catégories mappées**, 0 sans famille |
| Zonage chromatique portail | `node scripts/audit-zonage.cjs` | **19 statuts + 46 pastilles sur 9 pages**, 0 bordeaux sur statut |
| Invariants métier F-13 & F-21 | `npx tsx --test scripts/review-slot-invariants.cjs` | **26/26 invariants réussis** |

### A.2 Contrôles navigateur automatisés (Playwright + `axe-core` sur serveur de production)

| Suite de vérification | Périmètre mesuré | Résultat vérifié |
| --- | --- | --- |
| **Accessibilité vitrine** (`audit-a11y.cjs`) | 22 routes + 2 états × 2 largeurs (`375 px`, `1280 px`) | **48/48 scans · 0 violation `axe-core`** |
| **Accessibilité & responsive portail** (`audit-portal-a11y.cjs`) | 33–34 écrans × 5–6 largeurs (`320` → `1440 px`, dont `650 px` proxy 200 %) | **203/203 scans · 0 finding · 0 `pageerror` · 0 requête externe** |
| **Navigation clavier & focus** (`audit-focus.cjs`) | 11 écrans clés vitrine + portail + FAQ + recherche | **901/901 cibles focusables avec anneau visible** |
| **Mise en page & zoom confort 150 %** (`audit-layout.cjs`) | En-tête, rayons, cartes, tiroir portail, pied de page, 40 pages × 10 largeurs (`320` → `1440 px`), 4 états interactifs | **377/377 contrôles réussis, 0 échec** |
| **Plancher typographique** (`audit-floor.cjs`) | 47 routes × 2 largeurs (`390 px`, `1280 px`) | **94/94 pages · 0 texte < 12 px** |
| **Audits UI & densité texte** (`audit-ui.cjs`) | 27 routes × 2 largeurs (`390 px`, `1440 px`) | **54/54 pages · 0 écart** |
| **Tuiles de rayons** (`audit-tuiles.cjs`) | `/` et `/boutique` sur 7 largeurs (`390` → `1920 px`) | **133/133 tuiles · 0 rognage** |
| **Registre cibles tactiles** (`audit-lexc44.cjs`) | 7 pages clés × registre `LEXC_44` (3 exceptions) | **7/7 pages conformes** |
| **Non-régression passe 16** (`regression-passe16.cjs`) | Facettes, icônes, carrousel `320–1536 px`, recherche, rappel sécurité, tunnel, confort `320 px` | **114/114 assertions · Suite verte** |
| **Session vitrine ↔ portail** (`audit-session-vitrine.cjs`) | Parcours visiteur vs membre, confirmation, rappel sécurité | **25/25 assertions · 0 erreur JS** |
| **Intégration E2E F-13 isolée** (`f13-fulfilment-save-e2e.cjs`) | Auth démo, sauvegarde choix serveur, rejet choix indisponible/malformé sans mutation | **PASS** (100 %) |
| **Suite E2E complète portail & boutique** (`portal-e2e.cjs`) | §1–§12 (auth, F-13, lots/TVA/XML, rétractation, réclamations/avoir PDF, RGPD, OTP invité, réassort, atelier, abonnements, cagnotte, B2B/TOTP, avis, OAuth, headers, ingestion `POST /api/commandes` & anti-forgerie) | **252/252 assertions réussies, 0 échec** |

### A.3 Écarts connus et décisions assumées

| Écart / Observation | Décision et justification |
| --- | --- |
| Back-office Angular (`/back/*`) non inclus dans ce dépôt | Phase **[LATER]** confirmée ; contrats API, permissions RBAC et règles partagées sont en place. |
| `audit-portal-structure.cjs` (script hérité) signale 4 écarts de contrat (`<table>` sur `payments`/`documents`/`deposits` et entrée `/account/orders` dupliquée avec `img: 0` puis `img: 2`) | Décision assumée : les écrans `payments`/`documents`/`deposits` utilisent des cartes/listes structurées `DataList`/`<ul>` sans débordement à 320 px (validé à 100 % par `audit-portal-a11y.cjs` et `audit-layout.cjs`) ; ne pas revenir à des tableaux rigides. |
| Paiement Stripe & transporteur en mode démonstration (`mock`) | Montants d'arrhes, soldes, cagnottes et factures sont réels et autoritaires côté serveur ; seuls les connecteurs PSP/transporteur restent simulés jusqu'au passage en mode `api`. |
