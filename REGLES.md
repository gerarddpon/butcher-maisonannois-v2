# Maison Annois — règles du projet

> **Contradictions règle ↔ code — ALIGNÉES le 28/11/2026.**
> Cinq entrées recensées dans
> [`docs/regles-contradictions-2026-11-28.md`](docs/regles-contradictions-2026-11-28.md).
> Chacune porte sa résolution : `C-1`, `C-2` et `C-5` ont amendé la **règle** ;
> `C-3` et `C-4` ont corrigé le **code**. Les annotations ci-dessous disent
> laquelle des deux a bougé, et pourquoi.

**Ce document est la référence courte.** Chaque règle cite le fichier qui
l'implémente. Une règle sans fichier n'est pas une règle : c'est une intention.

Dernière vérification contre le code : **24 novembre 2026**, commit `11f019a`.

| Si vous cherchez… | Allez à |
|---|---|
| Combien d'arrhes, quel délai, quel seuil | §1 Règles métier |
| Ce qu'on ne fait jamais dans ce dépôt | §2 Règles techniques |
| Ce que l'écran doit respecter | §3 Interface et accessibilité |
| Comment on nomme un commit, une branche | §4 Versionnement |
| Ce que « terminé » veut dire | §5 Définition de terminé |

Trois documents seulement vivent désormais dans ce dépôt : celui-ci, le
cahier des charges (`docs/cdc-maison-annois.md`, le long : parcours et
écrans) et la stratégie de versionnement (`docs/strategie-versionnement.md`).
En cas de contradiction sur une **valeur**, ce document fait foi.

---

## 1. Règles métier

### 1.1 Arrhes — le moteur

Le calcul est pur, sans effet de bord, exécuté côté serveur (autorité) et côté
client (aperçu). **Aucune valeur commerciale n'est écrite en dur** : tout vient
d'une `DepositRuleVersion` publiée.

> `src/core/rules/deposit-engine.ts` · données : `src/mocks/data/rules.ts`

**Ordre de décision.** On retient les règles activées dont le mode est dans la
portée, triées par priorité croissante (1 = la plus prioritaire), puis :

1. une règle `override` l'emporte sur toutes les autres (la plus prioritaire) ;
2. sinon, **la plus stricte gagne** — le montant le plus élevé ;
3. aucune règle ne correspond → `dueNow = 0`, filet commercial.

Puis : base de calcul (`concerned-lines` = lignes de la classe visée, sinon
panier entier) → action (`percent`, `fixed`, `higher-of`, `full`,
`customer-choice`) → plancher → plafond → arrondi → modificateur CRM →
**plafond absolu au montant du panier**.

**Règles publiées (version 4) :**

| Code | Déclencheur | Effet | Plancher / plafond | Priorité |
|---|---|---|---|---|
| `R-DEL` | livraison réfrigérée | `full` — tout en ligne, **override** | — | 1 |
| `R1b` | événementiel, délai > 72 h | 50 % | 50 € / 600 € | 5 |
| `R1` | pièce d'exception ou sur-mesure | 50 % des lignes concernées | 10 € / 300 € | 10 |
| `R2` | panier ≥ 120 € | `higher-of` 30 % ou 40 € | 40 € / 300 € | 20 |
| `R2b` | panier 50–119,99 €, au retrait | 20 % | 10 € / — | 30 |
| `R3` | panier ≤ 49,99 €, standard, au retrait | `customer-choice` | — | 40 |

**Modificateurs CRM** — jamais montrés au client sous leur forme technique :
`trusted` plafonne R1 à 30 € ; `watch` force le paiement intégral sur R3.

**Paramètres (version 4) :**

| Paramètre | Valeur | Sens |
|---|---|---|
| `tolerancePercent` | 5 % | écart de poids toléré |
| `heavyRoastGrams` | 1 500 g | seuil « pièce lourde » |
| `freeDeliveryThresholdCents` | 9 900 (99 €) | livraison offerte |
| `deliveryFeeCents` | 1 290 (12,90 €) | frais de livraison |
| `standardCounterMaxCents` | 5 000 (50 €) | plafond du choix « payer au retrait » |

> Les deux seuils de livraison sont dupliqués en constante provisoire dans
> `src/features/cart/delivery-thresholds.ts` (`PROVISIONAL_DELIVERY_FEE_CENTS`,
> `PROVISIONAL_FREE_ABOVE_CENTS`). **Divergence connue** : la règle dit
> « jamais en dur », le panier a besoin d'une valeur avant d'avoir la règle.
> À faire converger.

**Garde-fous non négociables :** montant jamais supérieur au panier ; arrhes
jamais négatives ; toute décision enregistre `versionId` et `appliedRuleIds` ;
une version publiée est **immuable**.

### 1.2 Pesée et ajustement

> `src/core/rules/portioning.ts` · `tolerancePercent` ci-dessus

À la pesée, l'écart `(réel − estimé) / estimé` est comparé à la tolérance.
Au-delà : **l'enregistrement est bloqué**, on propose d'ajuster la pièce ou
d'appeler le client ; une acceptation client se motive et se signe.
La facturation est plafonnée à `estimé × (1 + tolérance)`. Le trop-perçu est
remboursé sous 3 jours ouvrés.

### 1.3 Créneaux et délais

> `src/core/rules/slots.ts`

| Règle | Valeur |
|---|---|
| Granularité | 30 min |
| Cut-off avant le début du créneau | 2 h — au-delà, `unavailable` |
| Horizon d'affichage | 14 jours |
| Jours fériés | calculés par année, France |
| Capacité pleine | `full` ; ≤ 25 % restant → `almost-full` |
| Jours de fermeture | dimanche et lundi, **par boutique** |
| Limite de poids en livraison | 30 kg par défaut, par zone |

**Délais produit** (heures avant le créneau) : `0` volaille et merguez, `24`
côte, rôti, gigot, colis, `48` Wagyu et presa, `72` méchoui. Le délai du panier
est le **maximum** des lignes.

L'échéance affichée est toujours **dérivée** de `cutoffAt` posé par
`computeSlots` — jamais recalculée ailleurs, jamais écrite en dur.
> `src/core/rules/deadline.ts`

### 1.4 Machine à états de commande

> `src/core/rules/order-state.ts` (`ORDER_TRANSITIONS`, `canTransition`)

```
draft → pending_payment → paid_deposit → confirmed
                                     → in_preparation → weighed → ready
ready → collected → closed
ready → no_show → closed
shipped (livraison) → delivered → closed
* → cancelled (permission orders.cancel, motif obligatoire)
```

Toute transition écrit un `OrderEvent` (auteur, canal, horodatage, message).
**Aucun historique n'est écrasé.**

### 1.5 Fiabilité client et tiers

> `src/core/rules/reliability.ts`

```
score = 100
      − 25 × no-shows (365 j)
      − 10 × annulations tardives (< 24 h)
      −  5 × retards de retrait (> 30 min)
      +  3 × commandes honorées (plafond 15)
borné 0..100
```

| Tier | Condition |
|---|---|
| `trusted` | score ≥ 85 **et** ≥ 10 commandes **et** 0 no-show |
| `reliable` | score ≥ 70 **et** ≥ 3 commandes **et** 0 no-show |
| `prepay` | ≥ 2 no-shows **ou** score < 25 |
| `watch` | ≥ 1 no-show **ou** score < 45 |
| `new` | sinon |

Décroissance : un événement perd 50 % de son poids à 12 mois, 100 % à 24 mois.
Une dérogation manuelle (`tierOverride`) prime sur le calcul.

**Ce que le client voit** (`customerFacingBenefit`) : `reliable` → arrhes
réduites de moitié et règlement au retrait jusqu'à 60 € ; `trusted` → aucun
arrhes sur les commandes courantes. Les autres tiers n'ont pas de bénéfice
affiché.

### 1.6 Cagnotte de fidélité

> `src/portal/services/wallet.ts`

| Règle | Valeur |
|---|---|
| Points par euro dépensé | 1 |
| Points de bienvenue | 320, **à l'inscription, une seule fois**, idempotent |
| Validité des points | 730 jours |
| Validité d'un bon | 365 jours |
| Valeur d'un point | 1 centime |

Un bon **ne peut pas exister sans fondement enregistré** (`basis` en clair).
C'est le garde-fou qui empêche un geste commercial de devenir un trou.

### 1.7 Abonnements (commandes récurrentes)

> `src/portal/services/subscriptions.ts`

Cadences : hebdomadaire (7 j) et bimensuelle (14 j), à 9 h 00 UTC.
**Préavis obligatoire : 3 jours** (`NOTICE_DAYS`) avant chaque échéance —
passé ce délai, la modification ne s'applique pas à la prochaine occurrence.

### 1.8 Réclamations et garanties

> `src/portal/services/claims.ts` · `src/portal/core/entitlements.ts`

**Motifs** : qualité, article erroné, écart de poids, article manquant, avarie
de transport, rappel produit.
**Remèdes** : remplacement, remboursement, remboursement partiel, avoir
(valable un an).

| Règle | Valeur |
|---|---|
| Photo obligatoire | uniquement pour le motif **qualité** (`PHOTO_REQUIRED_REASONS`) |
| Photos par réclamation | 5 maximum, 5 Mo au total |
| Fenêtre qualité | par catégorie, **7 jours par défaut** depuis la remise |
| Garantie de conformité | **2 ans** depuis la remise |
| Commande annulée | **aucune réclamation possible** — le motif le dit, sans proposer de lien |

### 1.9 Atelier — préférences de découpe

> `src/portal/services/butchery.ts` · `src/portal/config/butchery-presets.ts`

| Règle | Valeur |
|---|---|
| Note libre | 280 caractères |
| Épaisseurs proposées | selon `CUT_PRESETS` |
| Bacs isothermes | prêtés, **5,00 € d'avance remboursée au retour**, 4 bacs max |
| Pièces suggérées | liste fixe `SUGGESTED_SLUGS` |

Le bac n'est **pas vendu**. Un montant affiché sans le calcul de restitution
serait un prix déguisé.

### 1.10 Avis clients

> `src/portal/services/reviews-tags.ts` · `src/services/review-service.ts`

**15 points par avis** (`REVIEW_POINTS`) — la valeur est celle affichée au
client, pas une autre. Pagination 6 par défaut, 20 maximum. Les avis sont
publiés sans filtre préalable.

### 1.11 Devis professionnels

> `src/portal/services/quotes.ts` · `src/portal/services/business.ts`

Un devis se demande **à partir de demain** : aujourd'hui est déjà trop court
(`QUOTE_MIN_LEAD_DAYS = 1`). États : `requested → quoted → accepted` ou
`declined`. SIREN et TVA intracommunautaire sont validés par expression
régulière.

### 1.12 Livraison et preuve de remise

> `src/portal/services/delivery.ts`

Étapes : préparée (−3 h) → chargée (−35 min) → en route (−25 min) → arrive
dans votre rue (−5 min) → livrée. **Preuve de remise conservée 30 jours**
(`POD_RETENTION_DAYS`).

### 1.13 Compte, consentement et effacement

> `src/portal/services/account.ts` · `src/portal/auth/`

| Règle | Valeur |
|---|---|
| Version légale opposable | `PORTAL_LEGAL_VERSION = 2026-11-01` |
| Délai avant anonymisation | **30 jours** (`ERASURE_DELAY_DAYS`) |
| Consentements communication | essentiel, e-mail marketing, SMS marketing, invitations |
| Consentements traceurs | audience, personnalisation produit |

Changement d'adresse e-mail : le jeton part vers la **nouvelle** adresse,
l'ancienne reçoit un avis sans action requise. Double opt-in marketing :
7 jours de validité — au-delà, l'accord n'est plus « libre et éclairé ».

### 1.14 Sécurité des accès

> `src/portal/auth/password.ts` · `tokens.ts` · `session.ts` · `visitor.ts`

| Règle | Valeur |
|---|---|
| Hachage des mots de passe | `scrypt` (N/r/p en tête du hachage, salt de 16 octets) |
| Longueur du mot de passe | **12 à 200 caractères** |
| Session — inactivité | 2 h |
| Session — durée absolue | 30 jours |
| Vérification d'e-mail | 24 h |
| Réinitialisation de mot de passe | 1 h |
| Code OTP de retrait | 10 min |
| Accès commande sans compte | 30 min |
| Double opt-in marketing | 7 jours |

Le cookie de session est `httpOnly` et `secure` en production ; le cookie
visiteur est `ma_visitor`, le cookie de commande `ma_portal_order`.

---

## 2. Règles techniques

### 2.1 Ce qui n'a pas le droit d'exister dans le code

- **Aucune URL d'API dans un composant.** Elles vivent dans
  `src/core/config/env.ts` et nulle part ailleurs.
  > **C-3 — code corrigé le 28/11.** Le repli de `oauth.ts` inventait
  > `http://localhost:3200` ; il lit désormais `env.apiBaseUrl`. La règle est
  > inchangée — c'est le code qui s'y est rangé.
- **Aucune valeur commerciale en dur** — arrhes, tolérance, seuils, capacités.
  Exception connue et assumée : `src/features/cart/delivery-thresholds.ts`
  (voir §1.1).
  > **C-4 — code corrigé le 28/11.** La **tolérance de pesée** était une
  > constante de module dans `product-card.tsx` et `product-detail.tsx` ; elle
  > vit désormais dans `env.product.weightTolerancePercent`
  > (`NEXT_PUBLIC_WEIGHT_TOLERANCE_PERCENT`, défaut 5, borné 0–20). Valeur
  > inchangée : aucun prix affiché ne bouge.
- **Aucune donnée carte stockée.** Le prestataire garde la référence, nous
  gardons le statut.
- **Aucun secret dans le dépôt.** `.env.local` est ignoré ; `.env.example`
  porte des valeurs factices et l'URL `https://api.invalid/v1`, qui échoue
  volontairement.
- **Aucun `console.log` laissé en production.**

### 2.2 Montants, dates, unités

- Montants en **centimes entiers**, TTC. Jamais de flottant sur de l'argent.
- Prix **au kilo toujours affiché**, y compris sur les prix fermes.
- Dates ISO 8601 en UTC ; affichage `fr-FR` (virgule décimale, espace avant €).
- Suppression **logique** (`archived`) pour tout ce qui touche à l'argent.

### 2.3 Mode de données et frontière serveur

> `src/core/config/env.ts` · `src/portal/data/store.ts` · `src/portal/repositories/`

`NEXT_PUBLIC_DATA_SOURCE` vaut `mock` ou `api`. Le magasin JSON local
**refuse** de s'ouvrir en mode `api` : il lève avant toute lecture
(`assertMockStoreMode`) plutôt que de servir un repli silencieux.

Le magasin de démonstration vit dans `.data/portal.json` — **ignoré par Git**,
régénérable, et il **ne doit jamais** servir de référence à une mesure : les
audits exigent un répertoire temporaire vide passé en `PORTAL_DATA_DIR`
(`scripts/audit-portal-a11y.cjs`, `validateEnvironment`).

Les drapeaux d'environnement se lisent par **littéraux** uniquement :
`process.env[key]` n'est pas remplacé par Next dans le bundle navigateur, ce
qui produit des écarts d'hydratation invisibles côté serveur.

### 2.4 Ce qui est versionné et ce qui ne l'est pas

> `.gitignore`

Versionnés : le code, les suites de mesure, la documentation de référence.
Ignorés : `.env*`, `.data/`, `node_modules/`, `.next/`, `*.log`, les sorties de
mesure (`coverage/`, `playwright-report/`, `test-results/`).

Les captures d'écran et les journaux d'audit ne sont **plus conservés** dans le
dépôt (décision du 24 novembre 2026). Une mesure se relit en la relançant.

---

## 3. Interface et accessibilité

### 3.1 Règles non négociables

- **WCAG 2.2 AA.**
- **Corps à 16 px** (`--text-body: 1rem`), **plancher à 12 px**
  (`--text-floor: 0.75rem`), légende à 12,5 px (`--text-caption`).
  Mesuré par `scripts/audit-floor.cjs` : 0 texte sous 12 px.
  > **C-5 — aligné le 28/11.** La règle annonçait « 94 pages » ; le projet
  > compte 59 `page.tsx` et la suite `mesure:ui` en mesure 54. Le nombre est
  > retiré : l'obligation (« 0 texte sous 12 px ») est ce qui doit rester vrai.
  Toute taille intermédiaire est un choix, pas un accident.
- **Cibles tactiles : 44 px pour une cible autonome**
  (`min-h-11` dans `src/portal/ui/kit.tsx`, `min-height: 44px` dans
  `src/app/globals.css`), **24 px pour un lien en ligne de texte**
  (WCAG 2.2 · 2.5.8, niveau AA).
  > **C-1 — aligné le 28/11.** La règle exigeait 44 px partout ; le code
  > s'autorisait 24 px pour un lien dans une cellule de tableau. C'était le
  > code qui avait raison : 44 px relève du niveau **AAA** (2.5.5), la norme
  > citée par la règle (§3.1 : « WCAG 2.2 AA ») n'exige que 24 px. La règle
  > distingue désormais les deux cas, ce que le code pratique déjà
  > (144 déclarations ≥ 44 px, 19 déclarations à 24 px pour du texte en
  > ligne).
- **`aria-live`** sur les prix et les poids qui changent.
  > **C-2 — aligné le 28/11.** La règle annonçait « 35 occurrences », le code
  > en portait **42**. Le comptage est retiré : une règle ne doit pas dépendre
  > d'une mesure qui vieillit. La règle porte l'obligation, pas le chiffre.
- `prefers-reduced-motion` respecté : 4 blocs dédiés dans `globals.css`.
- Microcopie **100 % française, vouvoiement**, aucun lorem ipsum.

### 3.2 Typographie — le rôle décide, pas le goût

> `src/app/fonts.css` · `src/app/globals.css`

| Police | Rôle |
|---|---|
| **Fraunces** | le récit — titres, noms de produits |
| **Inter** | l'interface — libellés, prix, unités, aides |
| **Plus Jakarta Sans** | espace client — titres et interface du portail |
| **DejaVu Sans** | repli mesuré, chiffres et codes |

**Une police ne sert pas deux rôles.** Toute licence de police est déposée
dans `public/fonts/` avec les fichiers OFL correspondants.

### 3.3 Couleur et hiérarchie

- Un bloc se délimite par un **palier de fond**, une ombre basse ou de l'air.
  La bordure fine est réservée aux listes de chiffres.
- **Un seul accent par écran** : bordeaux pour l'action et le prix, ardoise
  pour la structure, laiton pour ponctuer, sauge pour confirmer.
- **Aucune teinte n'est détournée de son usage** — c'est ce que vérifie
  `scripts/audit-zonage.cjs`.

### 3.4 Images produit

Packshots en `packshot` + `object-contain` + `mix-blend-multiply`
(`packshot-flat` sous 80 px). **Jamais** `object-cover`, jamais de voile sombre.

### 3.5 Structures longues

Rayons, jours et filtres longs passent en **rail horizontal masqué**, jamais en
menu déroulant. Le rail ne colle pas : il défile avec la page.

### 3.6 Responsive

Aucun débordement horizontal toléré, à 390 px comme à 1440 px. Le zoom texte à
200 % doit rester utilisable sans perte de contenu.

---

## 4. Versionnement et publication

> `docs/strategie-versionnement.md` — le détail et le pourquoi.

### 4.1 Messages de commit

```
<type>(<portée>): <résumé à l'impératif, ≤ 72 caractères>

Corps libre en français : ce qui change, et surtout POURQUOI.
Ce qui a été mesuré, et avec quel outil.
```

Types autorisés, **et rien d'autre** : `feat`, `fix`, `refactor`, `docs`,
`test`, `chore`.
Portées du projet : `header`, `catalogue`, `product`, `cart`, `checkout`,
`account`, `a11y`, `ds`, `perf`, `deploy`.

**Deux règles qui valent plus que la convention :**

1. **Un commit = une raison de changer.** Si le message a besoin d'un « et »,
   c'est deux commits.
2. **Ce qui a été mesuré va dans le corps.** « audit-ui : 27 → 0 écart sur
   54 pages » vaut mieux que « corrige le logo ».

### 4.2 Branches

- Une branche porte **un identifiant du plan** ou une régression — jamais « un
  lot de travail ».
- Durée de vie : quelques jours. Au-delà, elle se désynchronise.
- **Pas de branche `develop`** : livraison par passes.
- Fusion en `--no-ff`, sauf fast-forward propre.

### 4.3 Publication

**Ne rien pousser avant que les dix suites soient vertes.** Le tableau de
mesure accompagne le push. En cas de doute, `git revert` remplace l'extraction
d'archive.

### 4.4 Ce qui n'est pas fait se consigne

Un identifiant non reproduit ou un écart assumé ne disparaît pas du dossier :
il est écrit, daté, avec sa raison. Ce qui n'est pas suivi est perdu.

---

## 5. Définition de « terminé »

Un travail n'est terminé que si **les cinq** sont vrais :

1. `npm run typecheck` → **0 erreur**.
2. `npm run build` → propre.
3. Les **dix suites** de `.github/workflows/verifier.yml` sont vertes.
4. Ce qui a été mesuré est **écrit dans le corps du commit**.
5. L'écart résiduel, s'il en reste, est **consigné avec sa raison** — pas tu.

Une capture d'écran n'est jamais une preuve de correction : elle montre un
état, pas une règle. Ce qui compte est la mesure chiffrée, rejouable.

---

## 6. Divergences connues entre ce document et le code

Ce document n'a de valeur que s'il dit aussi ce qui ne colle pas.

| Sujet | Constat | Où |
|---|---|---|
| Seuils de livraison | déclarés « jamais en dur », mais présents en constantes provisoires | `src/features/cart/delivery-thresholds.ts` |
| Capacités par créneau | valeur de référence 12 commandes / 90 kg, **non confirmée par boutique** | `src/core/rules/slots.ts` |
| Points d'avis | ont valu 20 dans le code et 15 dans la référence ; la valeur retenue est 15 | `src/portal/services/reviews-tags.ts` |
| Fenêtre qualité | 7 jours par défaut ; surchargée par catégorie dans `market.ts` | `src/portal/config/market.ts` |
| **La CI ne peut pas passer** | `mesure:a11y:portal` exige `PORTAL_DATA_DIR`, le workflow ne le fournit pas — cette étape n'a jamais pu réussir | `.github/workflows/verifier.yml` |
| **En-tête > 88 px** | 95 px à 390 px, 98 px à 768 px ; la suite garde la limite d'une hauteur fixe abandonnée le 24 nov. | `src/shared/components/site-header.tsx` |
| **Zoom 200 % déborde** | 52 px de débordement à 390 px, 180 px à 768 px quand les textes doublent | `src/shared/components/site-header.tsx` |
| Politique de police | Le plancher réel est 12 px, pas 16 px — corrigé dans ce document et le README le 25 nov. | `src/app/globals.css` (`--text-floor`) |

Toute nouvelle divergence doit être ajoutée à ce tableau le jour où elle
apparaît. Une divergence non écrite est un piège.

---

## 7. Méthode de travail

Écrite ici parce qu'elle doit contraindre, pas seulement se dire.

**1. Aucune affirmation sans la commande qui la produit.** Un chiffre sans
trace n'est pas une mesure. Un fichier sans son chemin n'est pas une preuve.

**2. Prouver la preuve.** Avant d'annoncer qu'une restauration fonctionne, on
restaure. Avant d'annoncer qu'un secret est effacé, on le cherche. Avant de
croire un test, on cherche ce qui le ferait mentir.

**3. Se méfier du résultat qui arrange.** Un « tout va bien » qui ne coûte
rien est suspect. Un historique réuni qui ne gagne aucun mégaoctet mérite un
deuxième test, pas une conclusion.

**4. Réversibilité d'abord.** `--force-with-lease` plutôt que `--force`. Une
sauvegarde vérifiée **avant** d'écraser. Le SHA attendu écrit avant l'action.

**5. Nommer ce qui n'a pas été vérifié.** Chaque rapport porte sa section
« ce qui n'a pas pu être mesuré ». Une limite tue devient un mensonge.

**6. Un demi-correctif est un défaut.** Un changement qui n'atteint pas son
objectif se retire, il ne se garde pas « en attendant ».

**7. Ne pas corriger ce qui relève d'une décision.** Un comportement qui change
l'apparence ou le parcours se signale et se laisse arbitrer.
