# Maison Annois — Cahier des charges fonctionnel et technique

**Boucherie · Charcuterie · Volailles — Sannois, Val-d'Oise, depuis 1922**
Version 1.0 — 27 octobre 2026
Document de référence : `docs/cdc-maison-annois.md`
Artefact exécutable associé : application Next.js du dossier `maison-annois/`

---

## Sommaire

1. [Synthèse exécutive](#1-synthèse-exécutive)
2. [Analyse du dépôt de référence](#2-analyse-du-dépôt-de-référence)
3. [Personas](#3-personas)
4. [Arborescences](#4-arborescences)
5. [Parcours clés](#5-parcours-clés)
6. [Spécifications écran par écran](#6-spécifications-écran-par-écran)
7. [Design system](#7-design-system)
8. [Règles métier](#8-règles-métier)
9. [Modèle de données](#9-modèle-de-données)
10. [Matrices RBAC et notifications](#10-matrices-rbac-et-notifications)
11. [Indicateurs de performance](#11-indicateurs-de-performance)
12. [Périmètre MVP / V2 et recommandations techniques](#12-périmètre-mvp--v2-et-recommandations-techniques)
13. [Questions ouvertes](#13-questions-ouvertes)

Annexe A — [Vérification 11.2](#annexe-a--vérification-112)

---

## 1. Synthèse exécutive

**Cinq lignes.** Maison Annois vend de la viande au kilo, découpée à la commande, dans trois boutiques du Val-d'Oise : le site ne doit pas « digitaliser » ce métier, il doit le rendre commandable sans le trahir. Le produit central n'est donc pas un catalogue mais un **sélecteur de poids intelligent** — combien de convives, quelle épaisseur, quel poids réel, quel prix après pesée — et sa contrepartie commerciale, un **moteur d'arrhes** qui protège l'atelier sans braquer le client. Nous livrons un storefront React/Next.js complet (catalogue, fiche produit, panier, créneau, paiement, confirmation, compte) adossé à des services serveur et à un back-office Angular ultérieur, avec un jeu de démonstration permettant de jouer tout le parcours sans API réelle. L'objectif opérationnel : 0 commande ambiguë en atelier, moins de 20 secondes pour peser et remettre une commande, moins de 60 secondes pour qu'un client de confiance recommande son panier habituel.

**Huit principes directeurs**

| # | Principe | Conséquence concrète |
|---|---|---|
| P1 | **L'incertitude est dite, jamais cachée** | Le prix affiché est une estimation ; la fourchette ±5 % et le prix après pesée apparaissent dès la fiche produit, jamais seulement au paiement. |
| P2 | **Deux publics, une interface** | 16 px minimum, cibles 44–48 px, boutons « Texte plus grand » et « Contraste + » au bandeau haut, parcours critiques réalisables sans compte. |
| P3 | **Le poids est l'unité de vérité** | Tout est exprimé en g/kg TTC, y compris les arrhes et les écarts de pesée. Aucun prix « à partir de » sans référence au kilo. |
| P4 | **Chaque règle commerciale est publiable, versionnée, simulée** | Aucune valeur d'arrhes, de tolérance ou de seuil dans le code : tout vient d'une `DepositRuleVersion` publiée, avec simulateur et journal d'audit. |
| P5 | **Le créneau est une ressource finie** | Capacités par boutique × créneau, délais de préparation par produit, jours de fermeture : le calendrier ne propose jamais un créneau intenable. |
| P6 | **L'atelier d'abord** | Les écrans internes sont conçus pour un boucher debout, avec des gants, sur tablette : gros boutons, une action par écran, pas de menu caché. |
| P7 | **La confiance se calcule mais ne se montre pas** | Le score de fiabilité client pilote les arrhes ; le client ne voit qu'un bénéfice positif (« arrhes réduites de moitié »), jamais une sanction. |
| P8 | **Un seul code métier, deux interfaces** | Moteur d'arrhes, calcul de créneau, machine à états : fonctions pures partagées, exécutées côté serveur comme autorité et côté client comme aperçu. |

---

## 2. Analyse du dépôt de référence

Dépôt analysé : `https://github.com/gerarddpon/butcher-shop-view2.git` (clone superficiel dans `ref/`). Deux sites de référence ont été comparés : **Sannois** (le mockup Lovable/TanStack Start du dépôt) et **Maison Lascours** (référence artisanale haut de gamme prise comme contre-modèle esthétique et éditorial).

### 2.1 Ce que nous gardons

| Élément | Pourquoi on le garde | Où il atterrit |
|---|---|---|
| Entrées de rayons simples avec accroche | Un client pressé comprend un rayon en 2 secondes | `/boutique` (grille de rayons) |
| Rayon « Méchoui & Réceptions » séparé | Besoin réel, panier très élevé, logique de délai différente | `/boutique/mechoui` |
| Objet `Rules` éditable (arrhes, portions, tolérance) | La bonne intuition : les règles ne sont pas du code | `DepositRuleVersion` + back-office §6.12 |
| Sélecteur de créneau contraint par délai et fermeture | Évite les commandes impossibles | `core/rules/slots.ts` |
| Prix au kilo systématique | Norme du métier, attente client | Tous les composants prix |
| Modèle `gramsPerPerson` | Le client pense en convives, pas en grammes | `SmartWeightSelector` (mode « par convives ») |
| Tolérance ±% affichée en fourchette | Honnêteté = confiance | Panier, checkout, confirmation |
| Ajustement des arrhes par tier + drapeau `counterAllowed` | Anticipe le risque de no-show | Moteur d'arrhes (§8.1) |

### 2.2 Ce que nous corrigeons

| Défaut constaté | Risque | Correction |
|---|---|---|
| `Context` + `localStorage` dans un seul fichier | Aucune séparation présentation / données, aucun test possible | Couche `services/` + `core/` + `features/`, même en mode mock |
| `src/lib/data.ts` en dur | Impossible de brancher une API sans toucher l'UI | Aucun import de mock dans un composant ; `isMock` lu depuis l'environnement |
| Géographie fausse (Aisne) et téléphones factices | Perte de crédibilité immédiate | Données Val-d'Oise, 3 boutiques, un seul numéro réel par boutique |
| `computeDeposit` mélange les règles | Résultat non auditable, non simulable | Règles déclaratives + « la plus stricte gagne » + plancher/plafond + versionnement (§8.1) |
| Seulement deux modes de poids | Le client ne peut pas exprimer « 1,5 kg » ou « 4 personnes » | Trois modes : convives / poids précis / pièce (variantes) |
| Logique « pièce d'exception » dans le composant | Règle métier dans la vue | Déplacée dans `depositClass` du produit |
| Pas de zod, pas d'états vide/erreur/chargement | Formulaires fragiles, pages qui « sautent » | RHF + zod partout, squelettes et états vides systématiques |
| Aucune accessibilité | Exclut une partie de la clientèle historique | WCAG 2.2 AA, mode grand texte, contraste renforcé (§7.6) |
| Pas de machine à états de commande | Statuts incohérents en boutique | `order-state.ts` + Kanban back-office |
| Pas de score client | Impossible de moduler les arrhes | `core/rules/reliability.ts` (§8.4) |

### 2.3 Ce que nous réinventons

| Réinvention | Description |
|---|---|
| **Sélecteur de poids intelligent** | Le cœur du produit : trois modes, annonce du prix en `aria-live`, comparaison « par personne », tolérance et prix après pesée visibles en permanence. |
| **Moteur d'arrhes versionné + simulateur** | Le gérant modifie une règle, voit l'effet sur 10 paniers types, publie en un clic ; chaque commande garde la version appliquée. |
| **Paiement transparent : aujourd'hui vs au retrait** | Deux montants côte à côte, jamais un total unique trompeur : « 45,00 € d'arrhes aujourd'hui · 44,82 € au retrait ». |
| **Calendrier de créneaux dérivé** | Délai le plus long du panier × capacité restante × fermetures × jours fériés, présenté en onglets jour (jamais 120 boutons d'un coup). |
| **Direction artistique ardoise / lin / bordeaux / laiton** | Un artisanat haut de gamme, serif éditorial, filets d'un pixel, aucun arrondi générique. |
| **Kanban atelier + pesée tablette** | La commande est vue comme un flux physique : à préparer, pesée, prête, retirée. |
| **Pilule de réception dans l'en-tête** | Le client sait en permanence où et quand il retire, sans ouvrir un menu. |

---

## 3. Personas

### 3.1 Clients

| Persona | Profil | JTBD principal | Ce qui doit être vrai pour lui |
|---|---|---|---|
| **Marie Lemoine, 41 ans** — mère de famille pressée, Sannois | 2 enfants, travaille, commande depuis son téléphone le mercredi soir | « Quand je reçois du monde samedi, je veux être sûre d'avoir la bonne quantité, sans passer 20 minutes à calculer des grammes. » | Poids conseillé par convives, retrait en 1 créneau, arrhes comprises en une phrase |
| **Pierre Duval, 68 ans** — retraité, faible aisance numérique | Lit peu, ne tape pas de mot de passe, préfère le téléphone | « Je veux commander comme je parle à mon boucher : “un rôti pour six”, et être sûr que c'est noté. » | Gros caractères, un seul champ par écran, récapitulatif imprimable, numéro de téléphone visible partout |
| **Nadia Brahimi, 34 ans** — organisatrice de repas de famille | Commande méchoui et agneau entier 1 à 2 fois par an | « Pour 30 personnes, je veux savoir ce que je dois réserver, quand, et combien d'arrhes. » | Délai 72 h clair, quantité estimée, arrhes 50 % expliquées, rappel J-2 |
| **Julien Kessler, 29 ans** — client de confiance | Commandes mensuelles, côte de bœuf 3 cm, CB enregistrée | « Je veux refaire ma commande habituelle en moins d'une minute, sans re-saisir mes créneaux. » | Recommandation en 1 clic, créneau mémorisé, arrhes allégées |

### 3.2 Équipe

| Persona | Rôle | JTBD | Contraintes terrain |
|---|---|---|---|
| **Karim Belhadj, chef boucher** | Pesée, découpe, mise en rayon | « Je veux voir ma liste de découpe du jour, peser, et passer à la suivante — sans quitter mes gants. » | Tablette, mains occupées, 20 secondes par commande |
| **Sophie Marchand, gérante Franconville** | Arbitrage des règles, litiges, plannings | « Je veux savoir pourquoi une commande a été refusée ou surtaxée, et changer la règle sans appeler l'informatique. » | Simulateur avant publication, journal d'audit lisible |
| **Thomas Renard, comptoir Click & Collect** | Remise, encaissement du solde, appels | « Je veux retrouver une commande en 3 secondes par téléphone, scanner le QR et encaisser le solde. » | Recherche unique (référence / nom / téléphone), scan caméra |

---

## 4. Arborescences

### 4.1 Storefront client

```
/                                   Accueil éditorial
├── /boutique                       Tous les rayons + recherche
│   ├── /boutique/[categorie]       Rayon (bœuf, veau, agneau, porc, volailles,
│   │                               préparations-maison, mechoui, colis)
│   │   └── /boutique/[categorie]/[produit]   Fiche produit + sélecteur de poids
│   └── (facettes : labels, origine, convives, prix/kg, fait maison)
├── /panier                         Panier + édition inline poids/découpe
│   └── (tiroir mini-panier accessible depuis toutes les pages)
├── /commande                       Tunnel en 3 étapes
│   ├── étape 1 · Coordonnées (+ adresse si livraison)
│   ├── étape 2 · Créneau (calendrier par jour)
│   └── étape 3 · Paiement (arrhes vs total, CGV)
│       └── /commande/confirmation?ref=CMD-XXXX   QR code, timeline, .ics
├── /compte                         Vue d'ensemble (prochaine commande, statut)
│   └── /compte/commandes           Historique, filtres, recherche par référence
├── /conseiller                     Conseiller repas (portionnement guidé)
├── /recettes · /recettes/[slug]    Recettes de la Maison
├── /notre-maison                   Récit, frise, atelier, équipe, boutiques
├── /boutiques                      Adresses, horaires, accès, itinéraires
├── /livraison-retrait              Click & Collect, Chronofresh, capacités
├── /allergenes-origines            Origines, allergènes, déclaration
├── /avis                           Avis vérifiés
├── /faq                            Questions fréquentes
├── /cgv · /mentions-legales · /confidentialite · /cookies
└── 404 + frontière d'erreur       Recherche, rayons, téléphone
```

### 4.2 Back-office (Angular — phase [LATER])

```
/back                               Tableau de bord (jour, créneaux, alertes)
├── /back/commandes                 Kanban : Confirmée → En préparation → Pesée
│   │                               → Prête → Retirée (+ Non retirée)
│   └── /back/commandes/[ref]       Détail : pesée tablette, solde, historique
├── /back/comptoir                  Remise + scan QR + encaissement du solde
├── /back/clients                   Liste, recherche, segment
│   └── /back/clients/[id]          Profil 360°, notes boucher, allergies, tier
├── /back/regles                    Moteur d'arrhes : règles, versions, simulateur
│   └── /back/regles/simulateur     10 paniers types × avant/après publication
├── /back/catalogue                 Produits, portions, classes d'arrhes, délais
│   └── /back/catalogue/[slug]      Fiche produit (prix/kg, options, capacités)
├── /back/utilisateurs              Comptes, rôles, permissions
└── /back/parametres                Boutiques, horaires, capacités, notifications
```

---

## 5. Parcours clés

### J1 — Côte de bœuf en Click & Collect (Marie, 41 ans)

1. Accueil → rayon **Bœuf** → fiche « Côte de bœuf maturée sur os ».
2. Sélecteur de poids : mode **par convives**, 4 personnes, appétit normal → proposition 1,8 kg, prix estimé 89,82 €, fourchette 85,32 € – 94,32 €.
3. Épaisseur **3 cm**, préparation **parée, ficelée**, assaisonnement **nature** → ajout au panier.
4. Panier : alerte *« Préparation 24 h : premier créneau jeudi 29 octobre »*, pilule de retrait mise à jour.
5. `/commande` étape 1 : nom, e-mail, téléphone (pas de compte).
6. Étape 2 : jeudi 29 octobre présélectionné, créneau **08h00 – 08h30** choisi.
7. Étape 3 : règle R1 → **45,00 € d'arrhes aujourd'hui** (50 % des lignes sur mesure), **44,82 € au retrait** après pesée ; CGV cochées ; paiement.
8. Confirmation : référence `CMD-2510`, QR code, jeton de sécurité, timeline, ajout au calendrier.
9. Le lendemain : SMS « pesée effectuée : 1,84 kg, solde 45,16 € ».

### J2 — Méchoui 72 h (Nadia, 34 ans)

1. `/boutique/mechoui` → « Agneau entier méchoui » → variante **entier 18 kg**, 30 convives.
2. La fiche affiche immédiatement le badge **« Sur commande 72 h »** et l'arrhes 50 %.
3. Ajout au panier → l'alerte de délai interdit tout créneau à moins de 72 h ; le calendrier démarre au premier jour ouvré possible.
4. Checkout : règle **R1b** (commande événementielle) → arrhes 50 % avec plancher 50 €, plafond 600 €.
5. Confirmation + e-mail « votre méchoui est réservé, préparation bloquée » ; rappel J-2 automatique.
6. En boutique : la ligne apparaît en tête du Kanban avec l'étiquette **« Méchoui · broche fournie · charbon 5 kg »**.

### J3 — Ré-commande d'un client de confiance en moins de 60 s (Julien, 29 ans)

1. `/compte` → carte « Votre commande habituelle » issue du dernier panier.
2. **Recommander en 1 clic** → panier reconstitué (côte 1,8 kg 3 cm, merguez 0,5 kg), créneau et boutique préférés préremplis.
3. Tier `trusted` → R1 plafonné à 30 € : le checkout affiche « Client de confiance : arrhes plafonnées à 30,00 € ».
4. Trois clics au total, 45 secondes mesurées.

### J4 — Remboursement Chronofresh (litige chaîne du froid)

1. `/compte/commandes` → commande livrée → **« Signaler un problème de chaîne du froid »** (formulaire 2 champs + photo).
2. Le back-office crée une tâche prioritaire ; en < 2 h, un gérant applique la règle **R-DEL** (paiement intégral) : remboursement total.
3. Statut passé à `cancelled` avec motif `refund` ; e-mail + notification dans le compte ; ligne d'audit conservée.

### J5 — La journée du boucher (Karim)

1. 6 h 30 : ouverture du Kanban filtré **« À préparer aujourd'hui »** (date de préparation = créneau − délai).
2. Colonne **En préparation** : il ouvre la fiche, voit la liste de découpe imprimable (pièce, épaisseur, ficelage, note client).
3. Colonne **Pesée** : tablette, pavé numérique, poids réel saisi au gramme. Si l'écart dépasse ±5 %, l'écran bloque et propose **« appeler le client »** ou **« ajuster la pièce »**.
4. Le statut passe à **Prête**, un SMS part automatiquement, la ligne sort du Kanban du jour.

### J6 — Non-retrait (no-show)

1. 30 minutes après la fin du créneau, le back-office propose **« Marquer non retirée »** (permission `orders.noshow`).
2. Le système applique la règle des arrhes (acquises), enregistre un événement de fiabilité (`noShow`), recalcule le score client (§8.4).
3. Le client reçoit un e-mail neutre ; au 2ᵉ non-retrait, le tier passe à `prepay` et les arrhes deviennent obligatoires — le client voit seulement « commande à régler en ligne ». Le gérant peut lever un `tierOverride` motivé.

### J7 — Le gérant modifie R2 dans le simulateur

1. `/back/regles` → version **v4 publiée**, brouillon **v5** ouvert.
2. Sophie modifie R2 : seuil 120 € → 110 €, minimum 40 € inchangé.
3. **Simulateur** : 10 paniers types (35 €, 52 €, 78 €, 95 €, 128 €, 187 €, 240 €, méchoui 340 €, Wagyu 180 €, livraison 88 €) → colonne *avant* / *après*, delta d'arrhes par panier, impact estimé sur le taux de conversion.
4. Publication : motif obligatoire, date d'effet, notification aux gérantes. Chaque nouvelle commande référence `rv-5` ; les commandes en cours restent sur `rv-4`.

---

## 6. Spécifications écran par écran

> Convention de lecture de chaque fiche : **Objectif · Disposition (desktop / mobile) · Composants · Microcopie française · Interactions · États · Accessibilité.**

### 6.1 Accueil `/`

- **Objectif** : en 5 secondes, faire comprendre *ce qu'on vend*, *comment on le reçoit*, *pourquoi ici*.
- **Disposition** — Desktop : bandeau utilitaire (livraison offerte dès 99 €, téléphone, accessibilité) · en-tête collant (logo, 5 entrées, pilule de retrait, recherche, compte, panier) · hero éditorial texte + photo atelier · grille de 4 rayons (bœuf, volailles, charcuterie, méchoui) · bandeau « Le temps juste » (maturation, pesée, découpe) · sélection de produits phares · récit de la Maison · avis · bandeau réassurance · pied de page 4 colonnes. Mobile : hero en colonne, rayons en carrousel scrollable, pilule de retrait réduite à une icône + libellé court.
- **Composants** : `HeaderRibbon`, `SiteHeader`, `HeroEditorial`, `CategoryTile[]`, `ProductCard[]`, `HeritageBand`, `ReviewsStrip`, `Footer`.
- **Microcopie** : titre `Le goût du temps juste` · sous-titre `Quatre générations de bouchers à Sannois. Viandes maturées sur os, volailles abattues sur place, découpe pour vous, à la commande.` · CTA `Commander une pièce` / `Voir les rayons` · pilule `Retrait · choisir un créneau`.
- **Interactions** : survol de rayon = photo en duotone + accroche ; clic pilule = tiroir de réception ; tiroir panier s'ouvre à l'ajout.
- **États** : chargement = squelettes de cartes (4) + hero statique (pas de saut de mise en page) ; erreur service = bloc `Impossible de charger la sélection.` + bouton `Réessayer` (le reste de la page reste utilisable).
- **A11y** : un seul `h1`, titres de sections en `h2`, lien d'évitement, carrousel navigable au clavier avec `aria-roledescription="carrousel"`.

```text
┌──────────────────────────────────────────────────────────────────────────┐
│ ✦ Livraison offerte dès 99 €        01 39 47 12 12  Texte +  Contraste +│
├──────────────────────────────────────────────────────────────────────────┤
│ Maison Annois   La Boutique  Méchoui  Conseiller  Notre Maison           │
│ BOUCHERIE · CHARCUTERIE · VOLAILLES      ◧ Retrait·créneau  ⌕  ♡  PANIER  │
├──────────────────────────────────────────────────────────────────────────┤
│   SANNOIS · VAL-D'OISE · DEPUIS 1922          ┌────────────────────────┐ │
│   Le goût du temps juste                      │                        │ │
│   Quatre générations de bouchers…            │   [photo atelier]      │ │
│   [ Commander une pièce ] [ Voir les rayons ] │                        │ │
│   1922 · 3 boutiques · 28 j · 100 % volaille  └────────────────────────┘ │
├──────────────────────────────────────────────────────────────────────────┤
│  RAYONS                                                                  │
│  ┌─────────┐ ┌─────────┐ ┌─────────┐ ┌─────────┐                        │
│  │  Bœuf   │ │Volaille │ │Charcut. │ │Méchoui  │                        │
│  └─────────┘ └─────────┘ └─────────┘ └─────────┘                        │
└──────────────────────────────────────────────────────────────────────────┘
```

### 6.2 Rayon `/boutique/[categorie]`

- **Objectif** : qualifier l'envie (« du bœuf ») puis filtrer sans friction.
- **Disposition** — Desktop : fil d'Ariane · en-tête éditorial (accroche, titre, texte, compteur, badges, téléphone) + visuel · barre de rayons en pastilles scrollables · colonne de filtres collante (16 rem) + grille 3 colonnes ; tri en haut à droite. Mobile : en-tête en colonne, filtres derrière un bouton `Filtrer (n)`, grille 1 colonne, tri en `select` pleine largeur.
- **Composants** : `Breadcrumbs`, `CategoryHero`, `CategoryPills`, `FilterPanel` (labels, origine, convives, prix/kg max, fait maison), `SortSelect`, `ProductCard`, `ResultCount`, `EmptyState`.
- **Microcopie** : `Races à viande, maturées sur os` · `3 produits` · `Découpe à la commande` · `Retrait gratuit` · `Aucun produit ne correspond à ces filtres. Élargissez la recherche ou appelez-nous au 01 39 47 12 12.`
- **Interactions** : facettes cumulatives, réinitialisation avec compteur, tri (recommandés, prix/kg croissant, poids conseillé, nouveautés) ; recherche locale dans le rayon.
- **États** : chargement = 6 squelettes de cartes (ratio 4/5 conservé) ; vide filtré = `EmptyState` + `Réinitialiser les filtres` ; erreur = bandeau `Le rayon n'a pas pu être chargé` + `Réessayer` ; facette absente = mention `Aucun label dans ce rayon.` (jamais une case vide).
- **A11y** : `fieldset`/`legend` pour chaque groupe de facettes, pastilles `aria-pressed`, compteur de résultats en `aria-live="polite"`.

### 6.3 Fiche produit `/boutique/[categorie]/[produit]` — avec sélecteur de poids

- **Objectif** : transformer « je veux de la côte de bœuf » en « 1,8 kg, 3 cm, parée, 89,82 € estimés » sans jamais mentir sur le prix.
- **Disposition** — Desktop : 2 colonnes. Gauche : galerie (vignettes + zoom), crédit photo. Droite : nom, prix/kg + prix estimé, badges, note et nombre d'avis, **sélecteur de poids** (3 onglets : *Par convives* / *Poids précis* / *Pièce*), options de découpe (radio-cards), note libre, encart tolérance, CTA `Ajouter au panier`, réassurance. Sous la ligne de flottaison : fiche technique (traçabilité, origine, maturation), allergènes, glossaire, recettes associées, avis, produits complémentaires. Mobile : galerie, prix, sélecteur, CTA collant en bas, accordéons pour le reste.
- **Composants** : `ProductGallery`, `PriceBlock` (prix/kg + estimation + fourchette), `SmartWeightSelector`, `WeightSlider`, `OptionRadioGroup`, `NoteField`, `ToleranceNotice`, `DepositNotice`, `StickyAddToCart`, `TraceabilityTable`, `AllergenList`, `GlossaryTip`, `RecipeCard`, `ReviewList`, `CrossSell`.
- **Microcopie** : `49,90 €/kg · 1,8 kg ≈ 89,82 €` · onglet `Par convives` · `4 convives` · aide `Comptez 250 g par personne pour une côte à os.` · encart `Prix estimé, ajusté après pesée (fourchette 85,32 € – 94,32 €)` · CTA `Ajouter au panier` · note `Le boucher lira votre demande avant découpe.`
- **Interactions** : changement de mode sans perte de valeur ; curseur de poids (pas de 100 g) annoncé en `aria-live` ; épaisseur → recalcul du temps de cuisson conseillé ; ouverture du tiroir panier à l'ajout avec récap estimation.
- **États** : chargement = squelette 2 colonnes ; produit indisponible = CTA remplacé par `Indisponible cette semaine` + `Être prévenu` ; poids hors bornes = message d'aide, pas d'erreur bloquante ; erreur d'ajout = toast `Le panier n'a pas pu être mis à jour. Réessayez.`
- **A11y** : `fieldset` pour les options, `input type="range"` natif avec `aria-valuetext` (« 1,8 kilogramme »), annonces prix/poids en `aria-live="polite"`, zoom accessible au clavier (Échap ferme), tableaux de traçabilité avec `caption`.

```text
┌──────────────────────────────┬───────────────────────────────────────────┐
│ ┌──────────────────────────┐ │ CÔTE DE BŒUF MATURÉE SUR OS               │
│ │                          │ │ Charolaise · Val-d'Oise · 28 jours         │
│ │      [photo produit]     │ │ 49,90 €/kg   ≈ 89,82 €                     │
│ │                          │ │ ★ 4,9/5 · 312 avis                         │
│ └──────────────────────────┘ │ ┌───────────────────────────────────────┐ │
│ [v1][v2][v3][v4]             │ │ Par convives │ Poids précis │ Pièce    │ │
│                              │ │ Convives  [−]  4  [+]                 │ │
│                              │ │ ●───●────── 1,8 kg                    │ │
│                              │ │ ≈ 89,82 €  (85,32 € – 94,32 €)        │ │
│                              │ └───────────────────────────────────────┘ │
│                              │ Épaisseur  ( ) 2 cm  (•) 3 cm  ( ) 4 cm    │
│                              │ Préparation (•) Parée, ficelée  ( ) ...    │ │
│                              │ ⓘ Prix estimé, ajusté après pesée          │ │
│                              │ [        Ajouter au panier — 89,82 €     ] │ │
└──────────────────────────────┴───────────────────────────────────────────┘
```

### 6.4 Mini-panier (tiroir)

- **Objectif** : confirmer l'ajout et pousser vers le panier sans interrompre la navigation.
- **Disposition** : tiroir droit 420 px (desktop), plein écran (mobile < 640 px), en-tête `Votre panier`, liste de 3 lignes max scrollable, sous-total estimé, alerte de délai, CTA `Voir le panier` + lien `Continuer mes achats`.
- **Composants** : `MiniCartDrawer`, `MiniCartLine`, `DelayAlert`, `Subtotal`.
- **Microcopie** : `Prix estimé — ajusté après pesée` · `Préparation 24 h minimum : premier créneau jeudi 29 octobre` · `Voir le panier (3)`.
- **Interactions** : fermeture Échap / clic hors tiroir, focus piégé puis rendu à l'élément déclencheur, quantité modifiable sans quitter le tiroir.
- **États** : vide = `Votre panier est vide.` + `Parcourir la boutique` ; erreur mise à jour = ligne en erreur + `Réessayer`.
- **A11y** : `role="dialog"` + `aria-modal="true"`, `aria-labelledby`, fond non focusable, annonce `Article ajouté au panier` en `aria-live="assertive"`.

### 6.5 Panier `/panier`

- **Objectif** : lever les trois doutes (quantité, créneau, montant) avant le tunnel.
- **Disposition** — Desktop 2 colonnes : lignes de commande éditables (poids/découpe inline, suppression), section *Mode de réception* (`FulfilmentPanel` : retrait / livraison Chronofresh, boutique, créneau), jauge « livraison offerte », bloc arrhes expliqué ; colonne droite collante : sous-total estimé, livraison, total estimé + fourchette, CTA `Commander`, réassurances. Mobile : lignes puis résumé repliable en bas + CTA fixe.
- **Composants** : `CartLine`, `CartLineEditor` (curseur de poids, convives), `FulfilmentPanel`, `FreeDeliveryProgress`, `DepositBlock`, `OrderSummary`, `LeadTimeAlert`.
- **Microcopie** : `≈ 89,82 €` · `Prix ajusté après pesée` · `3 cm · Parée, ficelée · Nature` · `Retrait gratuit en boutique` · `Livraison réfrigérée 12,90 € — offerte dès 99 €` · `Montant final entre 85,32 € et 94,32 € après pesée (tolérance ±5 %)` · CTA `Commander`.
- **Interactions** : toute modification recalcule immédiatement sous-total, arrhes et créneaux disponibles ; suppression avec `Annuler` dans le toast ; saut direct au point de livraison si aucun créneau choisi.
- **États** : vide = explication + 3 produits suggérés ; chargement = squelettes de lignes ; erreur de recalcul = bandeau `Le total n'a pas pu être recalculé.` avec valeurs précédentes conservées.
- **A11y** : chaque ligne est une `li` avec nom accessible complet ; `aria-live` sur le sous-total ; boutons ± avec libellés explicites (`Diminuer la quantité de côte de bœuf`).

### 6.6 Créneau `/commande` (étape 2)

- **Objectif** : choisir un jour puis une heure en deux gestes, sans mur de boutons.
- **Disposition** : récapitulatif sticky à droite ; à gauche, `Retrait en boutique` (boutique + créneau) en bandeau, puis **onglets jour** (7 jours visibles, `Complet` grisé) et grille de créneaux 4 colonnes (2 en mobile) pour le jour actif.
- **Composants** : `FulfilmentChoice`, `StoreRadioCard`, `SlotCalendar` (onglets + grille), `DelayBanner`, `CheckoutProgress`.
- **Microcopie** : `Le créneau est calculé à partir de la préparation la plus longue de votre panier.` · `Choisir un jour` · `22 créneaux` / `Complet` · `Créneaux du jeudi 29 octobre` · `08h00 — Disponible` / `Plus que 2` / `Indisponible` · `Les créneaux grisés ne respectent pas le délai de préparation de votre panier le plus lent.`
- **Interactions** : jour présélectionné = premier jour avec créneau disponible ; changement de boutique recalcule les créneaux ; retour possible vers l'étape 1 sans perte.
- **États** : aucun créneau = `Aucun créneau disponible sur cette période.` + `Nous pouvons vous appeler pour trouver une solution` (téléphone) ; erreur service = `Le calendrier n'a pas pu être chargé.` + `Réessayer`.
- **A11y** : onglets jours en `role="tablist"` avec navigation flèches, boutons `aria-pressed`, statut jamais indiqué par la couleur seule (`Disponible` / `Plus que 2` / `Complet` en texte).

```text
┌───────────────────────────────────────────────────────────────┬───────────┐
│ ① Coordonnées ✓ ─── ② Créneau ─── ③ Paiement                  │ Votre     │
│                                                               │ commande  │
│ Retrait en boutique                              [ Modifier ] │ 1,8 kg    │
│                                                               │ 89,82 €   │
│ CHOISIR UN JOUR                                               │           │
│ [mar.27 Complet] [mer.28 Complet] [jeu.29 22 créneaux] …      │ ≈ 80,82 € │
│                                                               │           │
│ CRÉNEAUX DU JEUDI 29 OCTOBRE                                  │ 45,00 €   │
│ [08h00 Disponible] [08h30 Disponible] [10h00 Disponible] …    │ aujourd'hui│
│ [ … grille 4 colonnes, créneaux complets grisés … ]           │ 44,82 €   │
│                                                               │ au retrait│
│ [ Retour ]                        [ Continuer vers le paiement│           │
└───────────────────────────────────────────────────────────────┴───────────┘
```

### 6.7 Paiement `/commande` (étape 3)

- **Objectif** : lever l'ambiguïté « pourquoi paie-t-on 45 € pour une commande de 90 € ».
- **Disposition** : deux encarts côte à côte `AUJOURD'HUI EN LIGNE` (45,00 €, `Arrhes · 50 % du montant estimé`) et `AU RETRAIT` (44,82 €, `Ajusté sur le poids réel`) ; choix de règlement en radio-cards ; bloc Stripe (3-D Secure) ; CGV ; CTA `Payer 45,00 € et confirmer` + mention `En payant, vous recevez immédiatement votre confirmation par e-mail et votre QR code de retrait.`
- **Composants** : `AmountSplitCard`, `PaymentChoiceRadio`, `StripePaymentElement`, `TermsCheckbox`, `PayButton`, `OrderSummary`, `HelpStrip`.
- **Microcopie** : `Comment souhaitez-vous régler ?` · `Régler 45,00 € d'arrhes maintenant` `RECOMMANDÉ` · `Tout régler en ligne (89,82 €)` `Si votre pièce est plus légère, la différence vous est remboursée sous 3 jours.` · `Tout régler au retrait` `Possible car votre panier est standard et inférieur au seuil d'arrhes.` · `J'accepte les conditions générales de vente et les conditions d'arrhes : annulation gratuite jusqu'à 24 h avant le créneau ; arrhes conservées ensuite.`
- **Interactions** : choix de règlement → recalcul du montant du bouton ; double-clic bloqué (`isSubmitting`) ; échec de paiement → message du prestataire traduit en français simple + `Réessayer` ; expiration de l'autorisation carte (7 jours) expliquée si le créneau est plus lointain.
- **États** : en cours = bouton `Paiement en cours…` désactivé + `aria-busy` ; refus = encart rouge `Le paiement a été refusé par votre banque.` + `Essayer une autre carte` ; succès = redirection immédiate.
- **A11y** : encarts montants avec `dl`/`dt`/`dd`, erreur CGV annoncée en `role="alert"`, focus sur le premier champ en erreur, aucune information portée par la couleur seule.

```text
┌──────────────────────────────────────────────┬────────────────────────┐
│ AUJOURD'HUI EN LIGNE   │ AU RETRAIT          │ Votre commande         │
│ 45,00 €                │ 44,82 €             │ 1,8 kg · 89,82 €       │
│ Arrhes · 50 % estimé   │ Ajusté au poids réel│ ─────────────────      │
│                                              │ Aujourd'hui   45,00 €  │
│ COMMENT SOUHAITEZ-VOUS RÉGLER ?              │ Au retrait    44,82 €  │
│ (•) Régler 45,00 € d'arrhes   [RECOMMANDÉ]   │ ≈ 89,82 €              │
│ ( ) Tout régler en ligne (89,82 €)           │ 85,32 € – 94,32 €      │
│ ( ) Tout régler au retrait                   │ 🔒 3-D Secure          │
│ ── Carte bancaire ────────────────────       │ 01 39 47 12 12         │
│ [ élément Stripe — démonstration ]           │                        │
│ [ ] J'accepte les CGV et les conditions…     │                        │
│ [      Payer 45,00 € et confirmer         ]  │                        │
└──────────────────────────────────────────────┴────────────────────────┘
```

### 6.8 Confirmation `/commande/confirmation?ref=`

- **Objectif** : donner la preuve d'achat, le QR de retrait et la prochaine étape.
- **Disposition** : `COMMANDE CONFIRMÉE` + `Merci, Camille.` + phrase de synthèse · carte `Votre retrait` (date longue, adresse, consignes, parking, `Ajouter à mon agenda`, `Copier la référence`) · carte `Ce que vous avez réglé` (payé / solde / total estimé + encart tolérance) · carte `Ce que se passe maintenant` (timeline 4 étapes) · carte QR code + mention de sécurité · `Détail` + statut · `Une question ?` (téléphone, `Suivre ma commande`).
- **Composants** : `ConfirmationHeader`, `PickupCard`, `PaymentSummary`, `Timeline`, `QrCard`, `OrderLinesCard`, `HelpCard`.
- **Microcopie** : `Votre commande CMD-2510 est enregistrée. Vous recevez un e-mail de confirmation, puis un SMS dès que votre pièce sera pesée.` · `Le prix final sera calculé sur le poids réel de votre pièce, dans la limite de +5 % du montant estimé.` · `Ce code contient uniquement votre référence : aucune donnée personnelle n'y figure.`
- **Interactions** : téléchargement `.ics`, copie de référence (avec confirmation `Référence copiée`), impression, lien `Suivre ma commande`.
- **États** : chargement = squelette ; référence inconnue = `Commande introuvable` + `Ce lien n'est plus valide, ou la commande n'existe pas.` + `Voir mes commandes` ; QR non généré (échec lib) = fallback `Référence CMD-2510 · jeton MA-2510-IKT3` sans QR.
- **A11y** : QR avec `alt` explicite + référence en texte ; timeline en `ol` avec `aria-current="step"` sur l'étape courante ; boutons copier annonçant le résultat.

### 6.9 Compte `/compte` et `/compte/commandes`

- **Objectif** : retrouver sa commande, son statut, son QR, et recommander.
- **Disposition** : carte prochaine commande + carte statut fidélité, 4 raccourcis, préférences de découpe ; page commandes : bandeau fidélité (commandes honorées, client depuis, panier moyen), filtres `Toutes / À venir / Passées`, recherche par référence, liste de cartes (référence, statut, créneau, montant payé/solde, lignes, phrase de prochaine étape, 2 actions).
- **Composants** : `AccountOverview`, `LoyaltyCard`, `OrdersFilter`, `LookupForm`, `OrderCard`, `EmptyState`.
- **Microcopie** : `Bonjour Marie` · `Client depuis sam. 2 mars` · `23,00 € réglés · 53,26 € au retrait` · `Pesée effectuée : le solde éventuel se règle au comptoir lors du retrait.` · `Retrouver une commande par référence` · `Aucune commande dans cette vue`.
- **Interactions** : filtre instantané, recherche par référence (validation zod, message d'erreur si inconnue), ouverture du détail.
- **États** : chargement = squelettes ; aucune commande = état vide + `Parcourir la boutique` ; référence invalide = `Aucune commande ne porte la référence CMD-XXXX. Vérifiez l'e-mail de confirmation.`
- **A11y** : liste `ul`/`li`, statut en badge texte + couleur, tableaux de montants avec `th` explicites.

### 6.10 Back-office · Tableau de bord `/back`

- **Objectif** : en 10 secondes, savoir si la journée est tenable.
- **Disposition** : 4 tuiles (commandes du jour, kg à préparer, créneaux à risque, no-shows J-1), courbe de charge par créneau, liste `À peser maintenant`, alertes (rupture de stock, commande en retard de pesée).
- **Microcopie** : `Charge du jour` · `À peser maintenant` · `2 créneaux à risque : capacité 90 %`.
- **États** : chargement squelettes, erreur `Les indicateurs ne sont pas disponibles.` + `Réessayer`, vide `Aucune commande aujourd'hui.`

### 6.11 Back-office · Kanban `/back/commandes`

- **Objectif** : faire avancer la commande physiquement.
- **Disposition** : 5 colonnes (`Confirmée`, `En préparation`, `Pesée`, `Prête`, `Retirée`) + vue `Non retirées` ; carte = référence, heure de créneau, poids estimé, nombre de lignes, badges (méchoui, allergie, sur-mesure).
- **Microcopie** : `Glisser pour changer d'étape` · `Allergie déclarée : arachide` · `Pesée en retard de 15 min`.
- **États** : colonne vide `Rien à préparer` ; carte bloquée `Pesée requise avant de passer en prête`.
- **A11y** : alternative clavier au glisser-déposer (`select` « Déplacer vers »), annonce du déplacement.

### 6.12 Back-office · Détail commande et pesée `/back/commandes/[ref]`

- **Objectif** : peser en 20 secondes, encaisser le solde, tracer.
- **Disposition** : bandeau référence/statut/créneau ; colonne gauche = lignes à peser (pavé numérique 48 px, poids estimé rappelé, écart % calculé en direct, bouton `Enregistrer la pesée`) ; colonne droite = client, historique, paiement, notes boucher.
- **Microcopie** : `Poids estimé 1,80 kg · tolérance ±5 % (1,71 – 1,89 kg)` · `Écart +2,2 % — dans la tolérance` · `Écart +7,4 % — hors tolérance : appelez le client ou ajustez la pièce.` · `Solde à encaisser 45,16 €`.
- **États** : hors tolérance = bouton bloqué + deux issues proposées ; succès = passage automatique en `Prête` + SMS.
- **A11y** : champs numériques avec `inputmode="decimal"`, erreurs annoncées, contraste élevé pour l'écran d'atelier.

### 6.13 Back-office · Comptoir `/back/comptoir`

- **Objectif** : remettre une commande en moins d'une minute.
- **Disposition** : champ unique de recherche (référence, nom, téléphone), résultat unique en grande carte, bouton `Scanner le QR`, montant du solde en très gros, `Encaisser`, `Marquer retirée`.
- **Microcopie** : `Commande prête depuis 10h12` · `Solde à encaisser 45,16 €` · `Retrait confirmé — ticket envoyé par e-mail`.
- **États** : introuvable = `Aucune commande ne correspond.` + `Rechercher par téléphone` ; pas prête = `Cette commande n'est pas encore pesée.` + `Ouvrir la pesée`.

### 6.14 Back-office · Clients `/back/clients` et profil

- **Objectif** : reconnaître le client et décider du niveau de confiance.
- **Disposition** : liste filtrable (segment, boutique, tier, no-shows) ; profil = 360° (coordonnées, tiers, score, historique, panier habituel, allergies, notes boucher, `tierOverride` motivé).
- **Microcopie** : `Score de fiabilité : 88/100 (usage interne)` · `Bénéfice affiché au client : arrhes réduites de moitié` · `Dérogation de tier — motif obligatoire`.
- **États** : client sans commande `Nouveau client — aucune commande` ; données manquantes `Téléphone non renseigné`.

### 6.15 Back-office · Moteur de règles et simulateur `/back/regles`

- **Objectif** : modifier une règle commerciale sans informaticien, et sans surprise.
- **Disposition** : liste des règles ordonnées par priorité (R1, R1b, R2, R2b, R3, R-DEL) avec état actif, portée, action, plancher/plafond ; éditeur en panneau latéral ; onglet `Simulateur` (10 paniers types, avant/après, delta) ; onglet `Historique` (versions, motif, auteur, date d'effet) ; bouton `Publier la version`.
- **Microcopie** : `Si le panier dépasse 120 €, alors 30 % d'arrhes, minimum 40 €.` · `Aperçu client : « Panier supérieur à 120 € : arrhes de 30 % du panier, avec un minimum de 40 €. »` · `Impact simulé : +1,20 € d'arrhes moyens sur 10 paniers types.` · `Publier la version 5 — motif obligatoire.`
- **États** : brouillon non publié = bandeau `Brouillon — non appliqué aux commandes` ; erreur de validation = règle en rouge + motif ; succès = `Version 5 publiée, effective le 5 novembre 2026.`
- **A11y** : éditeur de règle en formulaire étiqueté, aperçu client lisible à voix haute, confirmation de publication par `role="alertdialog"`.

### 6.16 Back-office · Catalogue `/back/catalogue`

- **Objectif** : tenir le catalogue sans casser les règles.
- **Disposition** : table (photo, nom, rayon, prix/kg, classe d'arrhes, délai, actif), recherche, filtre par rayon ; formulaire produit (identité, portions min/conseillé/max, options de découpe, allergènes, traçabilité, délai, classe d'arrhes).
- **Microcopie** : `Classe d'arrhes : standard / sur-mesure / exception` · `Délai de préparation : 24 h` · `Aperçu du sélecteur de poids`.
- **États** : validation `Le poids maximum doit être supérieur au poids minimum.` ; succès `Produit enregistré.`

### 6.17 Back-office · Utilisateurs & rôles `/back/utilisateurs`

- **Objectif** : donner le bon niveau d'accès, révoquer vite.
- **Disposition** : table utilisateurs (nom, rôle, boutique, dernier accès, statut), matrice de permissions en lecture seule, actions `Inviter`, `Révoquer`, `Changer de rôle`.
- **Microcopie** : `Un boucher ne voit ni les prix d'achat ni les règles.` · `Révocation immédiate de la session en cours.`

### 6.18 Back-office · Paramètres `/back/parametres`

- **Objectif** : régler le cadre physique de l'activité.
- **Disposition** : sections boutiques (adresses, horaires, jours de fermeture), capacités par créneau (commandes et kg), notifications (modèles, canaux, délais), paiement (empreinte 7 jours, seuils), livraison (Chronofresh : jours d'expédition, frais, seuil de gratuité).
- **Microcopie** : `Jours de fermeture : dimanche, lundi` · `Capacité par créneau : 12 commandes / 90 kg` · `Empreinte bancaire : 7 jours`.
- **États** : modification non enregistrée = bandeau `Modifications non enregistrées` ; conflit de capacité = `La capacité du créneau 10h00 est déjà pleine : les commandes existantes sont conservées.`

---

## 7. Design system

### 7.1 Couleurs (tokens sémantiques)

| Token | Valeur | Usage |
|---|---|---|
| `--color-ardoise-900` | `#121316` | Texte principal, chrome sombre, pied de page |
| `--color-ardoise-700/600/500` | `#2A2C33` / `#4A4D57` / `#6B6E7A` | Texte secondaire, légendes |
| `--color-lin-50` | `#FBF9F5` | Fond de page |
| `--color-lin-100` | `#F3EFE7` | Surfaces alternées, encarts |
| `--color-lin-200` | `#E7E0D3` | Filets, séparateurs |
| `--color-bordeaux-700` | `#9B2226` | Action principale, prix |
| `--color-terracotta-600` | `#C93B2B` | Accents éditoriaux, liens d'alerte douce |
| `--color-laiton-400` | `#B08D57` | Filets d'honneur, badges de preuve |
| `--color-laiton-300` | `#D4B483` | Dégradé laiton, ornements |
| `--color-sauge-600` | `#4F6F52` | Succès, disponibilité |
| `--color-ocre-600` | `#A9741A` | Avertissement (presque complet) |
| `--color-danger-600` | `#B3261E` | Erreur, annulation |
| `--color-info-600` | `#2A5D8F` | Information, statut neutre |

### 7.2 Typographie

| Rôle | Police | Taille (min → max) | Interligne | Détail |
|---|---|---|---|---|
| `display` / `h1` | Serif éditorial | 2 rem → 3,25 rem | 1,08 | Interlettrage −0,015 em |
| `h2` | Serif | 1,5 rem → 2,25 rem | 1,15 | Titres de section |
| `h3` | Serif | 1,25 rem → 1,5 rem | 1,25 | Sous-sections, cartes |
| `h4` | Serif | 1,125 rem | 1,35 | Titres de cartes |
| `lead` | Sans | 1,0625 → 1,1875 rem | 1,5 | Chapeau |
| `body` | Sans | 1 rem (16 px, plancher absolu) | 1,6 | Courant |
| `small` | Sans | 0,875 rem | 1,55 | Secondaire |
| `caption` | Sans | 0,75 rem | 1,4 | Mentions légales, aides |
| `overline` | Sans | 0,6875 rem, capitales, 0,18 em | 1,2 | Étiquettes de section |

Chiffres : `font-variant-numeric: tabular-nums` sur tous les prix, poids, dates et compteurs ; séparateur décimal virgule, espace insécable avant `€`.

### 7.3 Espacement, rayons, élévation

| Token | Valeur | Usage |
|---|---|---|
| Échelle d'espacement | 4 px (Tailwind par défaut, non surchargée) | Marges, paddings |
| `--radius-xs` → `--radius-lg` | 2 px → 6 px | Rayons courts, jamais de pilule sur les cartes |
| `--shadow-card` | `0 1px 2px rgba(18,19,22,.06)` | Seule ombre autorisée |
| Filet | `1px solid var(--color-lin-200)` | Toutes les séparations |
| Largeur de lecture | 68 ch (`measure`), 46 ch (`measure-tight`) | Corps de texte |
| Conteneur | `max-width: 1400px`, gouttières 16 / 24 px | Pages |
| Cible tactile | 44 px minimum (48 px pour les actions critiques) | Boutons, champs, pastilles |

### 7.4 Composants (bibliothèque `src/shared/ui`)

| Composant | Variantes / props | Notes |
|---|---|---|
| `Button` | `primary` (bordeaux), `secondary` (filet), `ghost`, `brass`, `destructive`, `link` ; tailles `sm/md/lg/xl` | `disabled` + `aria-busy` gérés ; pas de `asChild` |
| `Badge` | `brass`, `bordeaux`, `success`, `warning`, `danger`, `info`, `slate`, `outline` | Toujours couleur + libellé |
| `Input`, `Textarea`, `Select`, `Checkbox`, `FieldShell` | erreur, aide, compteur | Label visible, erreur en `role="alert"` |
| `RadioCard` | `title`, `description`, `trailing`, `recommended` | Choix de réception, options de règlement |
| `WeightSlider` | `range` natif, pas de 100 g, `aria-valuetext` | Clavier natif, annonce vocale |
| `Stepper` | 3 étapes, état `done/current/todo` | Tunnel de commande |
| `Dialog`, `Toast`, `InfoTip`, `Skeleton`, `EmptyState`, `PriceTag`, `ProgressBar`, `Rating`, `Card`, `StatusDot` | — | Base de tous les écrans |

### 7.5 Mouvement

| Token | Valeur | Usage |
|---|---|---|
| `--ease-artisan` | `cubic-bezier(.2,.7,.3,1)` | Transitions de couleur 150–200 ms |
| Durée max | 240 ms | Aucune animation au-delà |
| `prefers-reduced-motion` | Coupe transitions et translations | Respecté globalement + classe `reduced-motion` manuelle |

### 7.6 Accessibilité (WCAG 2.2 AA)

| Exigence | Implémentation |
|---|---|
| Taille de texte | 16 px minimum ; mode `large-text` = racine à 112,5 % piloté depuis l'en-tête |
| Contraste | Palette validée ≥ 4,5:1 (texte) et ≥ 3:1 (grands textes, filets d'action) ; mode `high-contrast` |
| Cibles tactiles | 44 px (48 px actions critiques) ; espacement ≥ 8 px |
| Clavier | Ordre logique, focus visible 2 px, pas de piège hors dialogues |
| Sémantique | `fieldset`/`legend` pour les groupes, `aria-pressed` sur les bascules, `aria-live` pour prix/poids/résultats |
| Couleur jamais seule | Statuts doublés d'un texte (`Disponible`, `Complet`, `Prête`) |
| Formulaires | Erreurs inline reliées par `aria-describedby`, focus sur le premier champ fautif, double-soumission bloquée |
| Documents | QR code + référence en texte, récapitulatif imprimable |

---

## 8. Règles métier

### 8.1 Moteur d'arrhes

**Entrées** : `DepositContext` (mode, boutique, total panier, lignes avec `depositClass`/poids/délai, tier client, date de créneau) + `DepositRuleVersion` publiée.

**Sortie** : `DepositDecision` (montant dû aujourd'hui, montant au retrait, règles appliquées, texte client, empreinte vs capture, `counterAllowed`).

**Pseudo-code**

```text
FONCTION calculateDeposit(ctx, version):
  règles  ← version.rules où enabled ET scope.mode contient ctx.mode
  règles  ← trier par priority ASCENDANTE (1 = prioritaire)
  matches ← [ r pour r dans règles SI ruleMatches(r, ctx) ]

  SI matches est vide:                       # filet de sécurité commercial
     RETOUR { dueNow: 0, balanceDue: total, kind: "none", applied: [] }

  SI au moins un match a override = vrai:
     décision ← le match override de plus petite priorité     # ex. R-DEL
  SINON:
     décision ← le match avec le montant le plus ÉLEVÉ         # « la plus stricte gagne »

  # Base de calcul
  SI décision.calculationBase = "concerned-lines":
     base ← Σ (lignes dont depositClass ∈ décision.conditions.depositClasses)
  SINON:
     base ← ctx.cartTotalCents

  # Action
  SELON décision.action.kind:
     "percent"         → montant ← base × percent / 100
     "fixed"           → montant ← amountCents
     "higher-of"       → montant ← max(base × percent/100, amountCents)
     "full"            → montant ← ctx.cartTotal
     "customer-choice" → montant ← 0, choix laissé au client (counterAllowed = vrai)

  # Bornes et arrondi
  montant ← max(montant, décision.floorCents ?? 0)
  montant ← min(montant, décision.capCents ?? +∞)
  SI décision.rounding = "up-to-euro": montant ← arrondiSupérieurÀL euro(montant)

  # Modificateur CRM — jamais connu du client
  SI décision.crmModifier ET décision.crmModifier.tier = ctx.tier:
     "halve"      → montant ← montant / 2
     "cap-at"     → montant ← min(montant, valeur × 100)
     "waive"      → montant ← 0
     "force-full" → montant ← ctx.cartTotal

  # Cohérence finale : jamais plus que le panier
  montant ← min(montant, ctx.cartTotal)

  RETOUR {
     dueNow: montant,
     balanceDue: ctx.cartTotal − montant,
     appliedRuleIds: [ids],
     versionId: version.id,
     customerText: décision.customerText,
     counterAllowed: (montant = 0 ET panier ≤ standardCounterMax),
     captureMode: (slotDate − now > authHoldDays) ? "empreinte" : "capture"
  }
```

**Valeurs par défaut (version publiée v4)** — toutes modifiables en back-office :

| Paramètre | Défaut | Où |
|---|---|---|
| `tolerancePercent` | 5 % | Fiche produit, panier, checkout, pesée |
| `heavyRoastGrams` | 1 500 g | Alerte « pièce lourde » |
| `freeDeliveryThresholdCents` | 9 900 (99 €) | Panier, en-tête |
| `deliveryFeeCents` | 1 290 (12,90 €) | Panier |
| `standardCounterMaxCents` | 5 000 (50 €) | Choix « régler au retrait » |
| `onlineChoiceMinCents` | 0 | Seuil minimal du choix en ligne |
| R1 — exception/sur-mesure | 50 % des lignes concernées, plancher 10 €, plafond 300 €, `cap-at` 30 € pour `trusted` | Règle |
| R1b — événementiel (> 72 h) | 50 %, plancher 50 €, plafond 600 € | Règle |
| R2 — panier ≥ 120 € | `higher-of` 30 % / 40 €, plancher 40 €, plafond 300 € | Règle |
| R2b — panier 50–119,99 € (retrait) | 20 %, plancher 10 € | Règle |
| R3 — panier ≤ 49,99 € standard | `customer-choice`, `force-full` pour tier `watch` | Règle |
| R-DEL — livraison | `full`, override prioritaire | Règle |

**Garde-fous** : montant jamais > total ; arrhes jamais négatives ; toute décision enregistre `versionId` + `appliedRuleIds` ; publication d'une version = validation par le serveur, journal d'audit, date d'effet.

### 8.2 Pesée et ajustement

```text
À LA PESÉE (tablette atelier):
  POUR CHAQUE ligne de la commande:
     réel ← saisie en grammes
     écart% ← (réel − estimé) / estimé × 100
     SI |écart%| > tolerancePercent:
        BLOQUER l'enregistrement
        PROPOSER "Ajuster la pièce" (retirer/ajouter de la matière) OU "Appeler le client"
        SI client joint et accepte: autoriser avec motif + auteur
     prixLigne ← arrondi(reelGrammes × prixKg / 1000) × quantité
     facturer ← min(prixLigne, estimé × (1 + tolérance))   # plafond de protection
  totalFinal ← Σ prixLigne + livraison
  solde ← max(0, totalFinal − payé)
  tropPerçu ← max(0, payé − totalFinal) → remboursement sous 3 jours ouvrés
  STATUT → "pesée" puis "prête" ; SMS/ e-mail automatique
```

### 8.3 Délais et créneaux

```text
délaiPanier ← MAX(délai produit + heures supplémentaires d'options) sur toutes les lignes
jourLePlusTôt ← premier instant t ≥ maintenant + délaiPanier
               où la boutique est ouverte et t n'est pas un jour férié
POUR CHAQUE jour des 14 prochains jours:
   SI jour fermé ou férié: ignorer
   POUR CHAQUE créneau de 30 min:
      capacitéRestante ← capacitéCréneau − commandesDéjàPrévues(kg et nb)
      SI maintenant + 2 h > début du créneau: marquer "unavailable" (cut-off)
      SINON SI capacitéRestante ≤ 0: marquer "full"
      SINON SI capacitéRestante ≤ 25 %: marquer "almost-full" (texte "Plus que 2")
      SINON: "available"
   SI au moins un créneau disponible: exposer le jour
PRÉSÉLECTION ← premier jour disponible, premier créneau disponible
```

| Paramètre | Défaut | Note |
|---|---|---|
| Granularité de créneau | 30 min | — |
| Cut-off avant créneau | 2 h | Empêche les commandes impossibles |
| Jours de fermeture | dimanche, lundi | Modifiable par boutique |
| Capacité par créneau | Valeurs de référence : 12 commandes / 90 kg (seuils numériques par boutique à confirmer) | Retrait : nombre de commandes; livraison : nombre de commandes + cumul des kg (décision produit du 19 nov. 2026) |
| Horizon d'affichage | 14 jours | 7 onglets visibles, défilement horizontal |
| Délais produit | 0 h volaille/merguez · 24 h côte/rôti/gigot/colis · 48 h Wagyu/presa · 72 h méchoui | Par produit |
| Jours fériés | Calculés par année (France) | `core/rules/slots.ts` |

### 8.4 Machine à états de commande

```text
draft ──► pending_payment ──► paid_deposit ──► confirmed
                                            └► in_preparation ──► weighed ──► ready
ready ──► collected ──► closed
ready ──► no_show ──► closed
shipped (livraison) ──► delivered ──► closed
* ──► cancelled (permission orders.cancel, motif obligatoire)
```

| Transition | Acteurs autorisés | Automatisme |
|---|---|---|
| `draft → pending_payment` | client, comptoir | — |
| `pending_payment → paid_deposit` | système (webhook paiement) | e-mail de confirmation |
| `paid_deposit → confirmed` | système | planification de la préparation |
| `confirmed → in_preparation` | boucher, gérant | la veille du créneau |
| `in_preparation → weighed` | boucher | à la saisie du poids |
| `weighed → ready` | boucher, comptoir | SMS + e-mail |
| `ready → collected` | comptoir | facture, ticket |
| `ready → no_show` | gérant, propriétaire | événement de fiabilité, arrhes acquises |
| `* → cancelled` | gérant, propriétaire | remboursement selon règle |

Toute transition écrit un `OrderEvent` (auteur, canal, horodatage, message) — jamais d'écrasement d'historique.

### 8.5 Score de fiabilité CRM

```text
scoreBase ← 100
scoreBase ← scoreBase − 25 × noShows(365 j)
scoreBase ← scoreBase − 10 × annulationsTardives(365 j)      # < 24 h
scoreBase ← scoreBase − 5  × retardsRetrait(365 j)            # > 30 min
scoreBase ← scoreBase + 3  × commandesHonorées(365 j, plafond 15)
scoreBase ← borné(0, 100)

tier:
  trusted  SI score ≥ 85 ET commandes ≥ 10 ET noShows = 0
  reliable SI score ≥ 70 ET commandes ≥ 3  ET noShows = 0
  prepay   SI noShows ≥ 2 OU score < 25
  watch    SI noShows ≥ 1 OU score < 45
  SINON new

décroissance: un événement perd 50 % de son poids après 12 mois, 100 % après 24 mois
dérogation: tierOverride { tier, motif, auteur, échéance } prime sur le calcul
```

| Paramètre | Défaut |
|---|---|
| Pénalité no-show | −25 |
| Pénalité annulation tardive | −10 |
| Pénalité retard de retrait | −5 |
| Bonus commande honorée | +3 (plafond 15 commandes) |
| Seuil `trusted` | 85 / 10 commandes |
| Seuil `reliable` | 70 / 3 commandes |
| Demi-vie de décote | 12 mois |

---

## 9. Modèle de données

| Entité | Champs clés | Relations | Notes |
|---|---|---|---|
| `Category` | `id`, `slug`, `name`, `tagline`, `editorialTitle`, `editorialText`, `image`, `position`, `enabled`, `seo` | 1‑n `Product` | Ordre géré en back-office |
| `Product` | `id`, `slug`, `categorySlug`, `name`, `shortName`, `summary`, `pricePerKgCents`, `saleMode` (`weight`/`bundle`), `portion` (min/conseillé/max, g/convive), `variants[]`, `preparationOptions[]`, `depositClass`, `leadTimeHours`, `maturation`, `origin`, `labels[]`, `allergens[]`, `traceability`, `media[]`, `available` | n‑1 `Category` ; n‑n `Recipe` | `depositClass` ∈ `standard`/`sur-mesure`/`exception` |
| `Variant` | `id`, `label`, `grams`, `priceCents` | n‑1 `Product` | Colis, ½ agneau… |
| `PreparationOption` | `id`, `label`, `type` (`single`/`multi`/`text`), `values[]`, `defaultValue`, `extraLeadHours` | n‑1 `Product` | Épaisseur, ficelage, assaisonnement |
| `CartLine` | `id`, `productId`, `slug`, `categorySlug`, `name`, `saleMode`, `inputMode`, `guests`, `appetite`, `estimatedGrams`, `quantity`, `pricePerKgCents`, `unitPriceCents`, `variantId`, `options[]`, `note`, `depositClass`, `leadTimeHours`, `estimatedTotalCents` | — | Persisté `ma-cart-v1` v2 (migration gérée) |
| `Order` | `id`, `reference`, `customerId`, `status`, `mode`, `storeId`, `slotId/date/start`, `lines[]`, `estimatedTotalCents`, `finalTotalCents`, `deposit`, `payments[]`, `paidCents`, `balanceDueCents`, `timeline[]`, `ruleVersionId`, `securityToken`, `qrPayload`, `riskFlags`, `channel` | n‑1 `Customer`, `Store` ; 1‑n `OrderLine`, `Payment`, `OrderEvent` | `reference` = `CMD-XXXX`, unique |
| `OrderLine` | `id`, `productId`, `saleMode`, `quantity`, `pricePerKgCents`, `estimatedGrams`, `realGrams`, `estimatedTotalCents`, `finalTotalCents`, `varianceCents`, `variancePercent` | n‑1 `Order` | `finalTotalCents` null avant pesée |
| `DepositRuleVersion` | `id`, `versionNumber`, `status` (`draft`/`published`/`archived`), `rules[]`, `parameters`, `authorName`, `publishedAt`, `effectiveFrom`, `changeReason`, `changes[]` | 1‑n `DepositRule` | Immuable une fois publiée |
| `DepositRule` | `id`, `code`, `name`, `enabled`, `priority`, `scope`, `conditions`, `action`, `calculationBase`, `floorCents`, `capCents`, `rounding`, `override`, `customerText`, `internalNote`, `crmModifier` | n‑1 version | Rédigée « Si … alors … » |
| `DepositDecision` | `dueNow`, `balanceDue`, `appliedRuleIds`, `versionId`, `customerText`, `counterAllowed`, `captureMode` | 1‑1 `Order` | Recalculable, auditable |
| `Customer` | `id`, `firstName`, `lastName`, `email`, `phone`, `reliabilityScore`, `tier`, `ordersCount`, `totalSpentCents`, `noShowCount`, `lateCancelCount`, `customerSince`, `preferredStoreId`, `preferredMode`, `preferredSlot`, `allergies[]`, `butcherNotes`, `marketingOptIn`, `smsOptIn`, `tierOverride`, `lastOrderId`, `tags[]`, `customerFacingBenefit` | 1‑n `Order` | Score interne, bénéfice client |
| `Store` | `id`, `slug`, `name`, `address`, `phone`, `hours[]`, `geo`, `services[]`, `pickupInstructions`, `parking`, `specialties[]`, `slotCapacity`, `localDeliveryPostcodes` | 1‑n `Slot` | 3 boutiques |
| `Slot` | `id`, `storeId`, `date`, `start`, `end`, `capacity`, `booked`, `status` (`available`/`almost-full`/`full`/`unavailable`), `reason` | n‑1 `Store` | Calculé à la volée |
| `Payment` | `id`, `orderId`, `kind` (`deposit`/`balance`/`refund`), `amountCents`, `status`, `method`, `providerRef`, `at` | n‑1 `Order` | Aucune donnée carte stockée |
| `OrderEvent` | `id`, `orderId`, `status`, `at`, `authorName`, `channel`, `message` | n‑1 `Order` | Journal immuable |
| `Role` | `key`, `label`, `description`, `permissions[]` | n‑n `StaffUser` | 5 rôles |
| `StaffUser` | `id`, `name`, `email`, `roleKey`, `storeId`, `active`, `lastSeenAt` | n‑1 `Role` | — |
| `WasteLog` | `id`, `storeId`, `productId`, `grams`, `reason`, `at`, `authorName` | — | Suivi des pertes atelier |
| `AuditLogEntry` | `id`, `at`, `actor`, `action`, `target`, `before`, `after` | — | Publication de règles, dérogations |
| `NotificationLog` | `id`, `orderId`, `customerId`, `templateKey`, `channel`, `recipient`, `sentAt`, `status`, `consentBasis` | n‑1 `Order` | Traçabilité RGPD |
| `Review` | `id`, `productSlug`, `productName`, `author`, `rating`, `title`, `body`, `createdAt`, `verified`, `source`, `photos[]`, `staffReply` | n‑1 `Product` | Publiés sans filtre |
| `Recipe` | `id`, `slug`, `title`, `subtitle`, `image`, `prepMinutes`, `cookMinutes`, `servings`, `ingredients[]`, `steps[]`, `recommendedCutSlugs[]` | n‑n `Product` | Ingrédients liés au catalogue |

Contraintes transverses : montants en **centimes entiers** ; dates ISO 8601 en UTC, affichage `fr-FR` ; `reference` unique et lisible ; suppression logique (`archived`) plutôt que physique pour tout ce qui touche à l'argent.

---

## 10. Matrices RBAC et notifications

### 10.1 Permissions

| Permission | Propriétaire | Gérant | Boucher | Vendeur comptoir | Livreur |
|---|:--:|:--:|:--:|:--:|:--:|
| `orders.read` | ✔ | ✔ | ✔ | ✔ | ✔ |
| `orders.write` | ✔ | ✔ | — | ✔ | — |
| `orders.weigh` | ✔ | ✔ | ✔ | — | — |
| `orders.cancel` | ✔ | ✔ | — | ✔ | — |
| `orders.noshow` | ✔ | ✔ | — | — | — |
| `customers.read` | ✔ | ✔ | — | ✔ | ✔ |
| `customers.write` | ✔ | ✔ | — | — | — |
| `rules.read` | ✔ | ✔ | — | — | — |
| `rules.write` (brouillon) | ✔ | ✔ | — | — | — |
| `rules.publish` | ✔ | — | — | — | — |
| `catalogue.read` | ✔ | ✔ | ✔ | ✔ | ✔ |
| `catalogue.write` | ✔ | ✔ | — | — | — |
| `users.manage` | ✔ | — | — | — | — |
| `analytics.read` | ✔ | ✔ | — | — | — |
| `waste.write` | ✔ | ✔ | ✔ | ✔ | — |
| `settings.manage` | ✔ | — | — | — | — |

Règles d'application : contrôle **côté serveur** sur chaque route d'API (jamais seulement l'UI) ; le rôle est lu dans le jeton de session ; toute action sensible (`orders.noshow`, `rules.publish`, `tierOverride`) écrit une ligne d'audit avec l'auteur.

### 10.2 Notifications

| Événement | Canal | Destinataire | Délai | Base légale | Modèle |
|---|---|---|---|---|---|
| Commande créée | E-mail | Client | Immédiat | Contractuelle | `order_confirmation` |
| Créneau bientôt en rupture | Interne | Gérant | Quotidien 18 h | Intérêt légitime | `capacity_alert` |
| Pesée effectuée | SMS + e-mail | Client | Immédiat | Contractuelle | `order_weighed` |
| Commande prête | SMS | Client | Immédiat | Contractuelle | `order_ready_pickup` |
| Rappel de retrait | SMS | Client | J-1 à 18 h | Contractuelle | `pickup_reminder` |
| Non-retrait | E-mail | Client | +30 min après créneau | Contractuelle | `order_no_show` |
| Méchoui : rappel de préparation | E-mail | Client | J-3 | Contractuelle | `event_reminder` |
| Avis demandé | E-mail | Client | J+1 | Consentement | `review_request` |
| Nouveauté saisonnière | E-mail | Opt-in | Mensuel | Consentement | `seasonal_offer` |
| Rupture de chaîne du froid | E-mail + téléphone | Client | < 2 h | Contractuelle | `cold_chain_incident` |
| Règle publiée | Interne | Gérants + propriétaire | Immédiat | Intérêt légitime | `rules_published` |
| Pesée hors tolérance | Interne | Boucher + gérant | Immédiat | Intérêt légitime | `weighing_out_of_tolerance` |

Chaque envoi est journalisé (`NotificationLog`) avec la base légale, le canal et l'horodatage ; désinscription possible pour tout ce qui relève du consentement.

---

## 11. Indicateurs de performance

| KPI | Définition | Cible | Source |
|---|---|---|---|
| Taux d'ajout au panier (fiche produit) | Sessions avec ajout / sessions fiche | ≥ 22 % | Analytics |
| Taux de complétion du tunnel | Commandes / paniers entrés en checkout | ≥ 62 % | Événements |
| Abandon à l'étape 2 (créneau) | Sorties à l'étape 2 | ≤ 18 % | Événements |
| Écart de pesée moyen | Moyenne |écart %| par ligne | ≤ 2,5 % | Atelier |
| Litiges de pesée | Réclamations / commandes pesées | ≤ 0,8 % | CRM |
| Taux de no-show | Non retraits / créneaux honorés | ≤ 3 % | Back-office |
| Temps de pesée et remise | Médiane par commande | ≤ 90 s | Back-office |
| Ré-commande en 1 clic | Part des commandes issues d'une recommandation | ≥ 15 % | Événements |
| Arrhes encaissées / panier | Moyenne | 28–38 % | Paiement |
| Remboursements Chronofresh | Litiges / livraisons | ≤ 1,2 % | Support |
| Accessibilité | Score axe DevTools (critique) | 0 erreur | CI |
| Performance | LCP mobile p75 | ≤ 2,5 s | RUM |

---

## 12. Périmètre MVP / V2 et recommandations techniques

### 12.1 MoSCoW

| Priorité | Périmètre |
|---|---|
| **Must (MVP)** | Catalogue 8 rayons + fiche produit avec sélecteur de poids 3 modes · panier éditable + arrhes calculées côté serveur · tunnel 3 étapes avec calendrier de créneaux · paiement arrhes (Stripe 3-D Secure) · confirmation + QR + e-mail · compte minimal (commandes, référence) · moteur d'arrhes serveur versionné · back-office : Kanban, pesée, comptoir, règles (lecture + brouillon), clients (lecture) · accessibilité AA sur le parcours d'achat |
| **Should** | Simulateur de règles avec publication · CRM scoring + tiers + bénéfices clients · méchoui/événementiel complet · livraison Chronofresh + remboursement · espace client enrichi (favoris, préférences de découpe) · notifications SMS · rapports de pertes atelier |
| **Could** | Conseiller repas conversationnel · recommandation « panier habituel » automatique · fidélité par points · click & collect en 2 h pour volailles · paiement en boutique par lien envoyé par SMS · multi-langue (EN) |
| **Won't (cette version)** | Application mobile native · marketplace multi-vendeurs · abonnement viande récurrent · livraison le dimanche · compte fidélité avec cagnotte cagnottable · IA de prédiction de la demande (V3) |

### 12.2 Recommandations techniques

| Sujet | Recommandation | Justification |
|---|---|---|
| Storefront | **Next.js 15 (App Router) + React 19 + TypeScript strict** | Rendu serveur des fiches produit (SEO local), streaming, `searchParams` asynchrones, image optimisée |
| État global | **Zustand** avec persistance versionnée (`ma-cart-v1` v2, migrations explicites) | Panier, session, préférences UI, état temporaire de checkout ; aucun état métier dupliqué en contexte |
| Formulaires | **React Hook Form + Zod**, un schéma par étape | Validation synchrone, erreurs inline, blocage de double-soumission, pas de schéma fourre-tout |
| Styles | **Tailwind 4** + CSS custom properties (`@theme`), couche `components` pour les motifs | Tokens uniques partagés avec Angular, pas de surcharge de l'échelle d'espacement |
| Découpage | `core/` (domaine, règles pures, config) · `services/` (mock ↔ API) · `features/` (écrans) · `shared/` (UI, libs) | Fusion de la modularité React et de l'organisation Angular attendue ; testabilité du domaine |
| Données de démonstration | Jeu mock derrière les services, commuté par `NEXT_PUBLIC_DATA_SOURCE` | Parcours complet démontrable sans backend ; bascule API sans toucher un composant |
| Persistance de démo | `localStorage` pour les mutations (commande créée, pesée, statut), lecture unifiée par les services | La confirmation et le suivi restent cohérents après rechargement |
| Back-office | **Angular 19** (standalone components, signals, formulaires typés) | Exigence du cahier des charges ; séparation nette des deux UI ; tokens partagés en CSS |
| API partagée | REST versionnée `/v1` + OpenAPI, autorité serveur sur arrhes, pesée, permissions | Le client ne fait qu'afficher un aperçu ; aucune règle ne peut être contournée côté navigateur |
| Authentification | Sessions httpOnly + rôles ; MFA obligatoire pour `owner`/`manager` | Données personnelles et enjeu financier |
| Paiement | Stripe Payment Intents (capture vs empreinte 7 jours pilotée par la règle) | Conforme 3-D Secure, gestion native des remboursements partiels |
| Observabilité | Sentry (erreurs), RUM Web Vitals, journal d'audit produit | Détecter une chute de conversion ou une erreur de pesée avant le client |
| Tests | Vitest sur `core/rules/*` (arrhes, créneaux, états, score), Playwright sur les 7 parcours clés | Les règles sont pures : elles doivent être testées avant l'UI |
| Déploiement | Vercel (storefront) + hébergement UE pour l'API et le back-office ; images sur CDN | Latence, conformité RGPD, séparation des secrets |

---

## 13. Questions ouvertes

| # | Question | Impact | Statut |
|---|---|---|---|
| 1 | Le choix « tout régler au retrait » doit-il rester possible au-delà de 50 € pour les clients `trusted` (aucune arrhes) ? | Règle R3 / `counterAllowed` | **[À valider par le client]** |
| 2 | Les arrhes de livraison (paiement intégral) autorisent-elles un remboursement partiel automatique après pesée, ou une validation manuelle sous 48 h ? | R-DEL, support | **[À valider par le client]** |
| 3 | Capacité par créneau : faut-il compter en commandes, en kilos, ou les deux (contrainte double) ? | Calendrier | **Résolu le 19 nov. 2026** — retrait : nombre de commandes seulement; livraison : nombre de commandes + kg. Les plafonds numériques restent à confirmer par boutique. |
| 4 | Le méchoui inclut-il la broche et le charbon dans le prix, ou en options payantes ? | Catalogue, panier | **[À valider par le client]** |
| 5 | Jours fériés travaillés en boutique (ex. 15 août) ? | Créneaux | **[À valider par le client]** |
| 6 | Faut-il un compte obligatoire pour les commandes événementielles (> 200 €) ? | Tunnel, RGPD | **[À valider par le client]** |
| 7 | Politique de remboursement des arrhes en cas de force majeure (décès, hospitalisation) : geste commercial codifié ? | CGV, CRM | **[À valider par le client]** |
| 8 | Les notes « boucher » (goûts, cuisson, allergies) sont-elles conservées entre les commandes, et pour combien de temps ? | RGPD, profil client | **[À valider par le client]** |
| 9 | Souhaite-t-on un mode « commande téléphonique assistée » où le vendeur crée la commande dans le back-office ? | Back-office, RBAC | **[À valider par le client]** |
| 10 | Le score de fiabilité doit-il être visible par le client sous une forme positive (badge « Client de confiance ») ? | CRM, CRM marketing | **[À valider par le client]** |

### Hypothèses de travail

| Hypothèse | Valeur retenue | À confirmer |
|---|---|---|
| Tolérance de pesée | ±5 % | Oui |
| Empreinte bancaire | 7 jours | Oui |
| Jours de fermeture | dimanche + lundi | Oui |
| Cut-off de commande | 2 h avant le créneau | Oui |
| Seuil de livraison offerte | 99 € | Oui |
| Frais de livraison | 12,90 € | Oui |
| Plafond de règlement au retrait | 50 € | Oui |
| Durée de conservation d'une commande non retirée | jusqu'à la fermeture du jour | Oui |

---

## Annexe A — Vérification 11.2

### A.1 Parcours vérifiés dans le navigateur (Chromium, 1440 px et 390 px)

| Parcours | Résultat | Preuve |
|---|---|---|
| Accueil → rayon → fiche produit | OK, aucun débordement horizontal | `docW = innerW` sur `/`, `/boutique`, `/boutique/boeuf`, `/boutique/mechoui` |
| Fiche produit : sélecteur de poids (convives / poids / pièce) | OK, prix et fourchette recalculés, annonces `aria-live` | `/boutique/boeuf/cote-de-boeuf-maturee-28-jours` |
| Ajout au panier → tiroir | OK, tiroir ouvert, sous-total estimé | capture `drawer.png` |
| Panier : édition inline du poids, jauge livraison, bloc arrhes | OK | `cart.png`, `cart-slot.png` |
| Tunnel étape 1 (coordonnées, adresse si livraison) | OK, validation zod, erreurs inline | `co1.png` |
| Tunnel étape 2 (calendrier par onglets jour) | OK, premier jour disponible présélectionné, `Complet` explicite | `co2.png` |
| Tunnel étape 3 (arrhes vs total, CGV, bouton montant) | OK, bouton `Payer 45,00 € et confirmer`, double-soumission bloquée | `co3.png` |
| Redirection confirmation + QR | OK, `CMD-2510`, QR généré, timeline, aucun message « introuvable » | `confirmation.png` |
| Confirmation mobile 390 px | OK, aucune donnée personnelle dans le QR | `m-conf.png` |
| Compte / mes commandes | OK, statuts en clair, montants payé/solde | `compte-d.png`, `compte-m.png` |
| Pages éditoriales et légales (10 routes) | OK, HTTP 200, `h1` unique, aucun débordement | `/notre-maison`, `/boutiques`, `/faq`, `/avis`, `/cgv`, `/mentions-legales`, `/confidentialite`, `/cookies`, `/livraison-retrait`, `/allergenes-origines` |
| Recettes et détail recette | OK, ingrédients liés au catalogue | `/recettes`, `/avis` |
| 404 | OK, réponse HTTP 404, recherche + 4 portes de sortie + téléphone | `/page-qui-nexiste-pas` |
| Frontière d'erreur | OK, panier conservé, reprise possible | `error.tsx` |

### A.2 Contrôles techniques

| Contrôle | Résultat |
|---|---|
| `npx tsc --noEmit` | Aucune erreur |
| `npx next build` | 21 routes générées, aucune erreur |
| Aucune URL d'API dans les composants | Vérifié : tout passe par `core/config/env.ts` |
| Aucune donnée métier dans les composants de présentation | Vérifié : `src/mocks/**` n'est importé que par `src/services/**` |
| Microcopie | 100 % en français, vouvoiement, formats `fr-FR` (`,` décimal, espace avant `€`), aucun lorem ipsum |
| Devise | Montants en centimes, conversion uniquement dans `core/utils/format.ts` |
| Accessibilité | Cibles ≥ 44 px sur les actions, `aria-live` sur prix/poids, statuts doublés d'un texte, mode grand texte et contraste élevé |
| Débordement horizontal | 0 px sur les 21 routes testées, 1440 / 1024 / 768 / 390 px |

### A.3 Écarts connus et décisions assumées

| Écart | Décision |
|---|---|
| Le back-office Angular n'est pas livré dans cette itération | Phase **[LATER]** explicitement demandée ; les écrans sont spécifiés (§6.10–6.18) et les API sont décrites |
| Paiement Stripe en mode démonstration | Bloc `Payment Element` simulé, montants et montants d'arrhes réels ; la clé publique vient de l'environnement |
| Images générées pour 8 produits + 1 visuel d'atelier | Les visuels manquants (abattoir, agneau entier, colis barbecue) sont référencés dans la dette de contenu |
| Non-régression visuelle | Captures Playwright conservées pour chaque écran clé, hors dépôt (dossier `.shots`) |
