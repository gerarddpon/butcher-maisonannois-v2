# Scripts de vérification

Tous se lancent depuis la racine du projet. Ordre habituel : `tsc` → `build` → serveurs → suites.

```bash
# 1. Types, build, serveurs (le magasin de démonstration est stateful)
./node_modules/.bin/tsc --noEmit
pkill -f "next-serve[r]"; rm -rf .data; npm run build
npx next start -p 3200 &     # portail   (espace client /account)
npx next start -p 3100 &     # vitrine   (/)

# 2. Bibliothèques du navigateur headless (si Chromium ne démarre pas)
export LD_LIBRARY_PATH=/tmp/syslibs/usr/lib/x86_64-linux-gnu
npx playwright-core install chromium   # une fois par session
```

## Les six suites

| Script | Ce qu'elle vérifie | Résultat attendu | État |
|---|---|---|---|
| `audit-a11y.cjs` | `axe-core` sur 25 routes de la vitrine × 2 largeurs | 0 violation | — |
| `audit-portal-a11y.cjs` | `axe-core` sur 32 pages du portail | 0 violation | — |
| `audit-ui.cjs` | contraste, tailles de texte, cibles tactiles, débordement horizontal | 0 écart | — |
| **`audit-session-vitrine.cjs`** | **la vitrine en membre** : en-tête, `/compte`, commandes, favoris, confirmation, rappel produit, console | 24 assertions | ajoutée le 7 nov. |
| **`audit-layout.cjs`** | **la mise en page interne** : pile d'en-tête, tuiles, titres de cartes, rails défilants, pied de page | 40 contrôles | ajoutée le 7 nov. |
| `portal-e2e.cjs` | le parcours portail de bout en bout | 111 assertions | **stateful : `rm -rf .data` d'abord** |

```bash
node scripts/portal-e2e.cjs                                      # 111/111
node scripts/audit-session-vitrine.cjs                           # 24/24
node scripts/audit-layout.cjs                                    # 40/40
node scripts/audit-portal-a11y.cjs                               # 64 pages
BASE_URL=http://127.0.0.1:3100 node scripts/audit-a11y.cjs chromium
BASE_URL=http://127.0.0.1:3100 node scripts/audit-ui.cjs
```

## Pourquoi les deux dernières existent

Elles ne doublonnent pas les quatre autres : elles couvrent **deux angles morts** mesurés le 7 novembre.

1. **Aucune suite n'ouvrait `/compte` avec une session ouverte.** `portal-e2e` couvre `/account/**` ; les trois audits automatisés ouvrent la vitrine **en visiteur**. C'est par cet interstice qu'est passée une régression où une cliente voyait deux squelettes figés et « aucune commande ».
2. **Aucune suite ne mesurait la mise en page à l'intérieur des pages.** `audit-ui` regarde les tailles de texte et les cibles, pas la largeur d'une tuile ni la hauteur d'un titre de carte. D'où des tuiles à 110 px et deux hauteurs de titres (47 / 51 px) sans qu'aucun voyant ne passe au rouge.

## Règle de la maison pour ces scripts

Un contrôle qu'on n'a jamais vu échouer n'est pas un contrôle. Les deux nouvelles suites ont été **éprouvées par mutation** avant d'être adoptées :

- réintroduire `customer.id` à la place de `storefrontId` → 2 assertions tombent ;
- retirer `scroll-pl-[var(--gutter)]` et remettre huit colonnes → 7 contrôles tombent.

Si vous modifiez une de ces suites, refaites le test de mutation. Si un contrôle ne peut plus échouer, il doit disparaître : un faux voyant rouge use la confiance aussi sûrement qu'un faux voyant vert.
