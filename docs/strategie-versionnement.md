# Stratégie de versionnement et de publication sur GitHub

> Document de décision. Il ne suppose rien d'acquis : chaque recommandation est
> accompagnée de la raison, de son coût et de ce qu'elle empêche.
>
> **État opérationnel — après P13-F05 pass-18.** Cette stratégie reste une
> proposition, non une publication exécutée. Le préflight read-only du
> `2026-11-21T23:16:42Z` trouve 0 remote, aucune identité `user.name`/`user.email`,
> aucun fichier staged et 188 chemins modifiés dans le worktree (sans attribuer
> ce total à une passe). Pass-18 est plus récent que le point de départ proposé
> `v0.17.0`; ne pas appliquer les commandes ou tags de ce document tels quels.
> Aucun `git init`, `add`, commit, tag, création de remote ou push n’a été fait.
> Le remote, l’identité et le scope exact de publication sont requis avant de
> versionner/publier; les changements locaux et historiques restent hors commit.

---

## 1. Pourquoi maintenant, et pourquoi Git plus tôt aurait évité du travail

Ce projet a été mené **sans versionnement**. Les conséquences, observées
pendant les passes récentes :

- le seul retour arrière disponible était un **tarball de 5,1 Mo** posé à la
  main (`_sauvegardes/`) ;
- pour vérifier qu'une modification était une régression, il fallait
  **extraire le tarball et diffuser les fichiers à la main** — ce que j'ai fait
  trois fois, et qui a été **la source d'une régression réelle** : le test
  d'avant avait écrasé `globals.css` et `accessibility-menu.tsx`, jamais
  restaurés (`globals.css` en portait encore la trace en début de passe 17) ;
- aucun moyen de savoir *qui* a changé *quoi* et *pourquoi* ;
- les branches sont impossibles : deux chantiers en parallèle se marchent
  dessus. La passe 17 l'a montré à petite échelle — une correction d'en-tête
  découverte en passant par la fiche produit.

**Git ne coûte rien à mettre en place ici** (le `.gitignore` est déjà écrit et
vérifié) et supprime ces quatre problèmes d'un coup.

---

## 2. La première décision : un dépôt propre, pas un dépôt d'historique

**Recommandation : `git init` avec un premier commit unique, et NON un import
rétroactif de l'historique.** Il n'y a pas d'historique à importer — il n'y a
que des fichiers, et un tarball. Reconstituer un passé à partir des documents
`docs/passe-*` produirait un faux historique, ce qui est pire que pas
d'historique.

**Le premier commit est exceptionnellement gros. Il doit être expliqué.**

```
v0.17.0 — état initial publié

Point de départ du versionnement, à l'issue de la passe 17.
Ce commit n'est pas une modification : c'est l'état du projet, jusqu'ici
suivi hors Git (documents de passe et sauvegardes .tar.gz). Le détail de ce
qu'il contient est dans docs/journal-passes.md et docs/audit-integrite-passe17.md.

Vérifications de cet état :
- tsc : 0 erreur · build : propre
- 382 assertions vertes (6 suites)
- axe-core : 0 violation · 108 pages
```

Puis **un second commit, immédiatement, réservé au nettoyage** (§6). Séparer
les deux est ce qui rendra le premier commit relisible.

### Étiquettes (tags)

Poser une étiquette sur l'état initial, et une à chaque passe livrée :

```
v0.17.0   état initial publié (passe 17)
v0.18.0   prochaine passe
```

**Format : `v0.<passe>.<correctif>`.** Simple, et lisible face aux documents
qui parlent déjà de « passe 17 ». Les étiquettes annotées (`git tag -a`) et non
simples : on doit pouvoir écrire *pourquoi* une version a été figée.

> Le préfixe `v0.` est **honnête** : le produit n'est pas en production. Passer
> en `1.0.0` est une annonce, pas une formalité.

---

## 3. Convention de messages de commit

**Recommandation : Conventional Commits, mais seulement pour le préfixe et la
portée ; le corps en français, libre.**

Le préfixe machine-lisible sert aux outils (génération du journal, filtre de
l'historique) ; le corps sert aux humains. Mélanger les deux langages dans une
même phrase serait le pire des deux.

```
<type>(<portée>): <résumé à l'impératif, ≤ 72 caractères>

Corps libre en français : ce qui change, et surtout POURQUOI.
Ce qui a été mesuré, et avec quel outil.
```

**Types retenus — et rien d'autre :**

| Type | Usage | Exemple |
|---|---|---|
| `feat` | un identifiant du plan livré | `feat(prd-01): la fiche du boucher en accordéon natif` |
| `fix` | une régression corrigée | `fix(header): le logo retombait à 15 px sous 640 px` |
| `refactor` | structure, sans changement visible | `refactor(portal-nav): une seule navigation, deux mises en forme` |
| `docs` | documentation seule | `docs(readme): corriger quatre affirmations datées` |
| `test` | suites de mesure | `test(session): recibler l'assertion des commandes` |
| `chore` | outillage, dépendances, ménage | `chore: premier .gitignore` |

**Portées** — celles du projet, pas celles de GitHub :

`header` · `catalogue` · `product` · `cart` · `checkout` · `account` ·
`a11y` · `ds` (design system) · `perf` · `deploy`

**Deux règles qui valent plus que la convention elle-même :**

1. **Un commit = une raison de changer.** Pas « travail du mardi ». Si le
   message a besoin d'un « et », c'est deux commits. La passe 17 en donne
   l'exemple inverse : la régression du logo a été trouvée *en vérifiant
   PRD-01* — elle mérite son propre `fix(header)`, pas d'être noyée dans
   `feat(prd-01)`.
2. **Ce qui a été mesuré va dans le corps.** « audit-ui : 27 → 0 écart sur
   54 pages » vaut mieux que « corrige le logo ».

### Où consigner ce qui n'est *pas* fait

Un identifiant **non reproduit** (`TRK-01`) ou un **écart assumé**
(XDS-01, `.sep-dot` non appliqué) ne doit pas disparaître du dossier. La règle :

> Si un commit ferme un identifiant du plan, le corps du commit dit lequel.
> Si un identifiant est **écarté ou non reproduit**, il est consigné dans
> `docs/journal-passes.md` **dans le même commit** que la passe qui l'a traité.

C'est ainsi qu'un relecteur dans six mois saura que l'absence de `.sep-dot`
est une décision, pas un oubli.

---

## 4. Branches, revues et CI

### Modèle de branches

**Recommandation : `main` protégée + branches courtes par identifiant.**

```
main                          toujours verte, toujours déployable
└── feat/prd-01-fiche-boucher
└── fix/header-logo-15px
└── docs/readme-passe17
```

- Une branche = **un identifiant du plan**, ou une régression. Jamais un lot.
- Durée de vie : quelques jours. Au-delà, elle se désynchronise et le conflit
  coûte plus cher que le chantier.
- **Pas de branche `develop`.** Ce projet livre par passes, pas en continu ;
  une branche d'intégration intermédiaire n'ajouterait qu'un endroit de plus où
  se tromper.
- **Fusion en `--no-ff`** pour garder la trace du chantier, sauf pour un
  correctif d'une ligne.

### Protection de `main`

| Règle | Pourquoi |
|---|---|
| Interdire le push direct | Une régression sur `main` est une régression livrée |
| Exiger la CI verte pour fusionner | Voir ci-dessous : les audits sont reproductibles, autant s'en servir |
| Exiger **une** relecture | Même seul : relire sa propre branche à froid attrape le `</details>` mal fermé |
| Exiger que la branche soit à jour | Le palier de largeur à 1 360 px ne se teste pas sur une base ancienne |

### Intégration continue

Les sept suites existent et passent. Le seul obstacle est l'environnement
(§5 de l'audit). GitHub Actions le règle en une fois.

```yaml
# .github/workflows/verifier.yml — proposition, non installée
name: vérifier
on: [push, pull_request]

jobs:
  qualite:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: 22, cache: npm }
      - run: npm ci
      - run: npx tsc --noEmit
      - run: npm run build

  mesures:
    runs-on: ubuntu-latest
    needs: qualite
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: 22, cache: npm }
      - run: npm ci
      - run: npx playwright install --with-deps chromium
      - run: npm run build
      - run: rm -f .data/portal.json          # suite non idempotente (audit §5)
      - run: npx next start -p 3100 &
      - run: npx wait-on http://127.0.0.1:3100
      - run: BASE_URL=http://127.0.0.1:3100 node scripts/audit-a11y.cjs
      - run: BASE_URL=http://127.0.0.1:3100 node scripts/audit-layout.cjs
      - run: BASE_URL=http://127.0.0.1:3100 node scripts/audit-ui.cjs
      - run: BASE_URL=http://127.0.0.1:3100 node scripts/audit-session-vitrine.cjs
      - run: PORT=3100 node scripts/portal-e2e.cjs
      - run: node scripts/regression-passe16.cjs
```

> `--with-deps` installe les bibliothèques système qui m'ont manqué deux fois
> aujourd'hui. C'est **la** raison d'être de la CI sur ce projet : elle rend
> l'environnement de mesure reproductible, ce que cette machine ne fait pas.

**Ce que la CI ne fera pas** : juger le design, ni décider qu'un écart est
acceptable. Le verdict esthétique reste humain — c'est exactement ce que la
passe 17 a montré avec XDS-01, où la mesure disait « sous le seuil » et la
lecture disait « décoratif, donc hors sujet ».

---

## 5. Fichiers à ne jamais versionner — le `.gitignore` est écrit

Créé et **vérifié par `git check-ignore`** :

| Exclu | Pourquoi |
|---|---|
| `.env.local` | contient des clés (`sk_test…` aujourd'hui, mais la règle ne doit pas dépendre du préfixe `test`) |
| `.data/` | état mutable de la démonstration ; a bloqué `portal-e2e` deux fois |
| `_sauvegardes/` | 5,1 Mo de tarballs ; **Git les remplace** |
| `.next/`, `*.tsbuildinfo`, `node_modules/` | artefacts |
| `scripts/*.log` | sorties de mesure |

Conservé : `.env.example` (le gabarit), `docs/*.log` (rapports datés assumés).

**Ce qui serait indexé au premier commit : 334 fichiers, 8,6 Mo.** Plus gros
fichier : 225 Ko (une photo produit). C'est sain — aucune image ne justifie
Git LFS à ce stade.

---

## 6. Les cinq étapes concrètes

À exécuter **dans cet ordre**, chacune vérifiable.

**1 — Nettoyage, séparé du dépôt initial**
```bash
git rm --cached -r . && rm -f check6.cjs check7.cjs check11.cjs
```
Retirer les trois brouillons orphelins (0 référence) et déplacer
`docs/audit-ui-dernier-passage.log` vers le stockage d'artefacts de la CI.

**2 — Dépôt distant**
```bash
gh repo create maison-annois --private --source=. --remote=origin
```
**Privé par défaut** : `docs/` contient un cahier des charges commercial et des
critiques clientes (6 730 lignes). Publier est une décision, pas un défaut.

**3 — Deux commits, pas un**
```bash
git add -A && git commit          # état initial (message §2)
# puis, nettoyage des fichiers retirés :
git commit -am "chore: retirer trois sondes orphelines et une sortie de mesure datée"
git tag -a v0.17.0 -m "État publié à l'issue de la passe 17 — 382 assertions vertes"
git push -u origin main && git push --tags
```

**4 — Protection et CI**
Activer la protection de `main` (§4) et poser le workflow dès le deuxième
commit. Sans protection, la CI est un ornement.

**5 — Retirer `_sauvegardes/` de l'usage courant**
Une fois `v0.17.0` poussé et **vérifié par un clone neuf**, le tarball n'a plus
de rôle. Le supprimer du disque de travail (il reste dans l'archive de la
machine si besoin) pour qu'il n'y ait plus deux sources de vérité.

> **Le test de sortie** : `git clone` dans un dossier vide, `npm ci`,
> `npm run build`, une suite de mesure. Si ce clone ne reproduit pas les
> résultats, le dépôt n'est pas encore prêt — et il vaut mieux le découvrir
> maintenant.

---

## 7. Travailler avec moi, ensuite

Une fois ce dépôt en place, la façon de travailler change pour le mieux :

- **avant** une passe, je lis `git log --oneline -20` et le tag courant : je
  sais d'où je pars sans qu'on me le raconte ;
- **pendant**, chaque identifiant traité est **une branche**, donc une
  vérification isolée ; une régression trouvée en chemin devient un `fix`
  séparé, et non une note de bas de page ;
- **avant de pousser**, je rejoue les suites et je vous donne le tableau de
  mesures — comme en fin de passe 17 ;
- **en cas de doute**, `git revert` remplace l'extraction de tarball. C'est ce
  qui a coûté le plus cher jusqu'ici.

**Ce que je ne ferai pas sans votre accord** : pousser sur `origin`, changer la
visibilité du dépôt, ou créer une étiquette. Ce sont des actes visibles de
l'extérieur.

---

*Rédigé le 31 octobre 2026, à la suite de `docs/audit-integrite-passe17.md`.*
