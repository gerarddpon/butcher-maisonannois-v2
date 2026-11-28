# État de santé mesuré — 25 novembre 2026

Ce document existe parce que le dépôt publié portait des rapports de passe et
plus aucune mesure rejouable. Voici les mesures.

**Rien n'a été corrigé dans le code.** Les deux corrections appliquées portent
sur de la documentation fausse, pas sur des défauts.

---

## 1. Le résultat des dix suites

| # | Suite | Résultat | Détail |
|---|---|---|---|
| 1 | `mesure:a11y` (vitrine) | **✓** | 0 violation axe-core · 48/48 pages |
| 2 | `mesure:a11y:portal` | **✗** | 2 erreurs React #418 · 203 scans |
| 3 | `mesure:ui` | **✓** | 54 pages · 0 écart |
| 4 | `mesure:layout` | **✗** | 2 échecs · 375 contrôles OK |
| 5 | `mesure:session` | **✗** | 3 échecs · 22 assertions OK |
| 6 | `mesure:e2e` | **✗** | crash · 139 assertions OK avant l'arrêt |
| 7 | `mesure:regression` | **✗** | 1 échec |
| 8 | `mesure:zonage` | **✓** | Zonage respecté, une couleur un sens |
| 9 | `mesure:feedback` | **✗** | `account.ts:137` — succès en `role="alert"` |
| 10 | `mesure:focus` | **✓** | 906 cibles au clavier, toutes signalent le focus |

**4 vertes, 6 rouges.** En complément, `audit-floor.cjs` (absent de la CI) est
vert : 94 pages, 0 texte sous le plancher de 12 px.

## 2. Les défauts, dans l'ordre de gravité

### Bloquant — la CI ne peut pas passer

Le workflow supprime `.data/portal.json`, puis lance
`mesure:a11y:portal` **sans `PORTAL_DATA_DIR`** — alors que le script lève :
`PORTAL_DATA_DIR is mandatory`. Cette étape n'a donc **jamais pu réussir**.
`mesure:feedback` échoue aussi, sur un défaut réel du code.

### Réel — l'en-tête dépasse sa limite

| Largeur | Hauteur | Limite de la suite |
|---|---|---|
| 390 px | **95 px** | 88 px |
| 768 px | **98 px** | 88 px |
| 1024 px | 77 px | 88 px |
| 1440 px | 77 px | 88 px |

**Origine identifiée.** Le 18 novembre, la rangée avait une hauteur fixe
(`h-[var(--header-height)]`, 76 px) : la limite de 88 px était mécaniquement
tenue. Le 24 novembre, elle est passée en `min-h-` + `flex-wrap` pour que les
contrôles puissent passer à la ligne au zoom navigateur. La suite, elle, n'a
pas bougé : **c'est la mesure qui est devenue fausse avant que le code ne le
devienne.**

### Réel — zoom à 200 % : débordement horizontal

À textes doublés (équivalent du zoom texte 200 %) :

| Largeur | En-tête | Débordement horizontal |
|---|---|---|
| 390 px | 185 px | **52 px** |
| 768 px | 195 px | **180 px** |

C'est le défaut le plus grave trouvé : du contenu sort de l'écran à 390 px
avec les textes doublés.

### Réel — autres échecs

- `/account/register` à 390 px et `/account/documents` à 1300 px : erreur
  React #418 (incohérence d'hydratation).
- Le lien « Compte » de l'en-tête n'a pas d'`href` détectable, en visiteur
  comme en membre (3 échecs).
- `mesure:e2e` s'arrête sur un devis sans numéro `DEV-…` puis un crash
  `Cannot set properties of undefined`.
- `mesure:regression` : le réglage de notifications n'est pas atteignable sans
  déplier les obligations.

## 3. Ce qui a été corrigé — et ce qui ne l'a pas été

### Corrigé : deux affirmations fausses dans la documentation

`README.md` et `REGLES.md` §3.1 affirmaient **« 16 px minimum partout »**.
C'est faux : le corps est à 16 px, mais le plancher est à **12 px**
(`--text-floor`) et la légende à 12,5 px — soit 2 657 nœuds rendus à 12,5 px
sur les 54 pages mesurées. La règle écrite est désormais celle que le code
applique et que `audit-floor.cjs` vérifie.

### Explicitement non corrigé

- **L'en-tête.** J'ai essayé de réduire un `gap` : 95 → 93 px. Objectif 88.
  Atteint : non. J'ai annulé ce changement plutôt que de laisser un
  demi-correctif. La vraie décision — hauteur variable assumée avec une limite
  revue, ou rail de service replié — change l'apparence à 390 px et vous
  revient.
- **Les cinq autres échecs.** Aucun n'a été touché.

## 4. Ce que la CI dira quand elle tournera

Sur GitHub, `mesure:zonage` échouera différemment (navigateurs installés par
`playwright install --with-deps`, donc pas de chemin manquant), mais
`mesure:a11y:portal` échouera sur `PORTAL_DATA_DIR` et `mesure:feedback` sur
`account.ts:137`. **Deux échecs garantis**, indépendamment du reste.

## 5. Comment rejouer ces mesures

```bash
rm -f .data/portal.json                     # magasin neuf
mkdir -p /tmp/magasin && rmdir /tmp/magasin && mkdir /tmp/magasin
PORTAL_DATA_DIR=/tmp/magasin npx next start -p 3100 -H 127.0.0.1 &
BASE_URL=http://127.0.0.1:3100 npm run mesure:a11y
BASE_URL=http://127.0.0.1:3100 PORTAL_DATA_DIR=/tmp/magasin npm run mesure:a11y:portal
BASE_URL=http://127.0.0.1:3100 npm run mesure:ui
BASE_URL=http://127.0.0.1:3100 npm run mesure:layout
BASE_URL=http://127.0.0.1:3100 npm run mesure:session
PORT=3100 npm run mesure:e2e
npm run mesure:regression
BASE_URL=http://127.0.0.1:3100 npm run mesure:zonage
npm run mesure:feedback
BASE_URL=http://127.0.0.1:3100 npm run mesure:focus
```

**Pièges rencontrés, à ne pas refaire :**

- `npx playwright install` installe la version **la plus récente**. Le projet
  attend celle de `playwright-core@1.65.0` : `npx playwright@1.65.0 install
  chromium`.
- `mesure:a11y:portal` exige un `PORTAL_DATA_DIR` **vide** au démarrage. Viser
  le serveur une seule fois avant l'audit le fait échouer.
- Un `next build` pendant qu'un serveur tourne détruit le `.next` de ce
  serveur. Arrêter les serveurs d'abord.
