# REGLES.md — contradictions relevées entre la règle et le code

**Date** : 28 novembre 2026 · **Base** : `REGLES.md` (19 937 o) confrontée au code des
`src/` · **Méthode** : chaque règle chiffrée a été re-mesurée, chaque affirmation
structurelle vérifiée par recherche exhaustive.

> **Ce document ne tranche rien.** Il expose la règle, puis l'implémentation, avec
> la mesure qui les sépare. La décision — amender la règle, ou corriger le code —
> vous revient. Chaque entrée porte une **recommandation motivée**, pas une
> décision appliquée.

---

## C-1 — Cibles tactiles : « 44 px minimum » contre 20 cibles plus petites

| | Contenu |
|---|---|
| **Règle** | § 3.1 : « **Cibles tactiles 44 px minimum** (`min-h-11` dans `src/portal/ui/kit.tsx`, `min-height: 44px` dans `src/app/globals.css`). » |
| **Code** | 144 déclarations `min-h-11` / `min-h-12` (≥ 44 px), mais **20 déclarations `min-h-5` à `min-h-10`** (20 à 40 px). Exemple documenté dans le code lui-même : `src/app/account/(app)/support/page.tsx:142` — « 17 px de haut pour un lien dans une cellule : sous le plancher de **24 px (WCAG 2.5.8 AA)** que la suite mesure. On ne l'agrandit pas en police — on lui donne une cible en ligne de 24 px ». |
| **Nature du conflit** | La règle impose 44 px ; le code s'autorise explicitement 24 px, et le justifie par la norme. WCAG 2.2 AA (2.5.8) exige **24 px**, pas 44. Le seuil de 44 px est celui du niveau **AAA** (2.5.5). La règle de la Maison est donc **plus stricte que la norme qu'elle cite**, et le code ne la suit pas partout. |
| **Recommandation** | Amender § 3.1 pour distinguer les deux cas : **44 px pour toute cible autonome** (bouton, lien de navigation, contrôle de formulaire), **24 px pour une cible en ligne de texte** (lien dans une cellule de tableau, dans une phrase), ce qui est exactement ce que fait le code et ce qu'exige AA. Formulation proposée : « Cibles tactiles 44 px minimum ; 24 px admis pour un lien en ligne de texte (WCAG 2.5.8). » |

## C-2 — `aria-live` : « 35 occurrences » contre 42 mesurées

| | Contenu |
|---|---|
| **Règle** | § 3.1 : « `aria-live` sur les prix et les poids qui changent — **35 occurrences** dans `src/`. » |
| **Code** | `grep -ro "aria-live" src/ \| wc -l` → **42**. |
| **Nature du conflit** | Chiffre périmé : la règle a été écrite à 35, le code en porte 42. Ce n'est pas une faute de conception, c'est une mesure qui n'a pas été refaite. |
| **Recommandation** | Remplacer le chiffre par la mesure, ou — mieux — **retirer le chiffre** : une règle ne devrait pas dépendre d'un comptage qui vieillit. Écrire « `aria-live` sur les prix et les poids qui changent » suffit et restera vrai. |

## C-3 — URL d'API : « aucune hors de `env.ts` » contre un port en dur

| | Contenu |
|---|---|
| **Règle** | § 2.1 : « **Aucune URL d'API dans un composant.** Elles vivent dans `src/core/config/env.ts` et nulle part ailleurs. » |
| **Code** | `src/portal/services/oauth.ts:111` : `return "http://localhost:3200";` — une URL complète, en dur, hors de `env.ts`. Le fichier reconnaît pourtant le problème quelques lignes plus haut : « Coder `localhost:3200` en dur marchait ici et cassait partout ailleurs » (`oauth.ts:89`). |
| **Nature du conflit** | Contradiction directe. C'est un repli de dernier recours (après `NEXT_PUBLIC_SITE_URL`, l'en-tête `host`, puis `VERCEL_URL`), donc rarement atteint — mais c'est bien une URL en dur, et elle décide silencieusement du domaine de rappel OAuth quand rien d'autre n'est configuré. |
| **Recommandation** | **Corriger le code**, pas la règle : le repli devrait lire `env.apiBaseUrl` ou lever une erreur explicite plutôt que d'inventer `localhost:3200`. La règle est la bonne. *(Non appliqué : cela change le comportement d'une route d'authentification, donc hors du périmètre « sans introduire de nouveau problème ».)* |

## C-4 — « Aucune valeur commerciale en dur » : les arrhes sont conformes, la tolérance ne l'est pas

| | Contenu |
|---|---|
| **Règle** | § 2.1 : « **Aucune valeur commerciale en dur** — arrhes, tolérance, seuils, capacités. Exception connue et assumée : `src/features/cart/delivery-thresholds.ts`. » |
| **Code** | Les **arrhes** sont bien conformes : version 4 publiée (`src/mocks/data/rules.ts:115`), calcul par `deposit-engine.ts`, aucune constante. En revanche la **tolérance de pesée** est une constante de module : `src/shared/components/product-card.tsx:16` → `const TOLERANCE = 5;`, également présente en littéral dans `product-detail.tsx`. |
| **Nature du conflit** | Partiel. La règle nomme la tolérance parmi les valeurs qui ne doivent pas être en dur ; le code la code en dur dans deux composants. La valeur (5 %) est correcte et cohérente ; c'est sa **localisation** qui contredit la règle. |
| **Recommandation** | **Corriger le code** : déplacer la tolérance dans `env.ts` (ou une règle publiée, comme les arrhes) et la lire depuis les deux composants. Aucun changement de comportement attendu — la valeur par défaut restant 5. *(Candidat naturel pour une passe dédiée : c'est une modification transverse à deux fichiers, sans effet visible, donc sans risque de régression visuelle.)* |

## C-5 — `REGLES.md` § 3.1 cite `scripts/audit-floor.cjs` : conforme

| | Contenu |
|---|---|
| **Règle** | § 3.1 : « Mesuré par `scripts/audit-floor.cjs` : 94 pages, 0 texte sous 12 px. » |
| **Code** | Le script **existe** (`scripts/audit-floor.cjs`) et `--text-floor: 0.75rem` est bien déclaré (`globals.css:142`). |
| **Nature du conflit** | Aucun sur l'existence. Seul le **chiffre** (« 94 pages ») est à revérifier : le projet compte aujourd'hui **59 `page.tsx`** et la suite `mesure:ui` mesure 54 pages. |
| **Recommandation** | Re-mesurer avant de publier le chiffre, ou retirer le nombre de pages. La règle (« aucun texte sous 12 px ») tient ; c'est l'illustration qui doit être à jour. |

---

## Ce qui est parfaitement cohérent (vérifié, rien à signaler)

Ces points ont été contrôlés et **ne présentent aucune contradiction** — les
mentionner évite de rouvrir un doute qui n'a pas lieu d'être.

| Règle | Vérification |
|---|---|
| § 2.1 « aucun `console.log` en production » | **0 occurrence** dans `src/`. |
| § 3.1 « `prefers-reduced-motion` : 4 blocs » | **Exactement 4** occurrences dans `globals.css`. |
| § 3.1 « corps 16 px, plancher 12 px » | `--text-body: 1rem` (l. 123), `--text-floor: 0.75rem` (l. 142) — conformes. |
| § 1.1 « règles publiées version 4 » | `versionNumber: 4` dans `src/mocks/data/rules.ts:115` — conforme. |
| § 2.2 « prix au kilo toujours affiché » | `product-card.tsx:324` et `:340` — le prix/kg est rendu dans les deux branches (au poids / à la pièce). Le retrait de la disponibilité par boutique (28/11) ne l'a pas touché. |
| § 3.4 « packshots, jamais `object-cover` » | Aucune occurrence d'`object-cover` sur un visuel produit. |
| § 3.6 « aucun débordement de 390 à 1440 px » | Mesuré par `mesure:layout` : **377 contrôles, 0 échec**. |

---

## Synthèse — trois décisions à prendre

| # | Règle à amender | ou Code à corriger | Recommandation |
|---|---|---|---|
| **C-1** | 44 px partout | — | **Amender la règle** : 44 px pour une cible autonome, 24 px en ligne de texte. Le code a raison, la règle est trop absolue. |
| **C-2** | « 35 occurrences » | — | **Amender la règle** : retirer le chiffre (il vieillit). |
| **C-3** | — | `oauth.ts:111` | **Corriger le code** : pas d'URL en dur, même en repli. |
| **C-4** | — | tolérance de pesée | **Corriger le code** : sortir `TOLERANCE` des composants. |
| **C-5** | « 94 pages » | — | **Amender la règle** : re-mesurer ou retirer le nombre. |

Aucune de ces corrections n'a été appliquée dans cette passe, à l'exception de
celles qui étaient **nécessaires aux dix points demandés** — voir le message de
commit pour le détail. Ce document est une **pièce à décider**, pas un constat de
travail achevé.
