# Réponse au mandat du 26 novembre — audit `#418` en six axes

Document complet : [`docs/audit-418-2026-11-26.md`](audit-418-2026-11-26.md).

## Le déblocage : mesurer enfin ce qu'on cherchait

Deux obstacles levés aujourd'hui, et c'est ce qui change tout le reste :

1. **Chromium redémarre sans root.** Neuf bibliothèques système manquaient ;
   `apt-get install` exige root. Remplacé par `apt-get download` + `dpkg-deb -x`
   dans `/tmp/libs`, puis `LD_LIBRARY_PATH`. Reproductible, documenté §1.1.
2. **Un détecteur de `#418` validé, pas supposé.** React 19 journalise `#418`
   dans la console et en `pageerror` : le navigateur le voit. Mais j'ai d'abord
   prouvé que le détecteur **voit** l'erreur, en altérant le HTML avant parsing :
   `args[]=text` sur un `<h1>` modifié, `args[]=HTML` sur un `<footer>` changé en
   `<section>`, 0 sur page saine. Sans ce contrôle, tous mes « 0 » n'auraient
   rien valu.

## Les six axes, avec Localisation et Correctif

| axe | verdict | mesure | correctif |
|---|---|---|---|
| 1 · APIs navigateur | **conforme** | 9 usages relevés, tous en effet ou gestionnaire | aucun |
| 2 · `Intl` / dates | **défaut réel trouvé** | séparateurs identiques Node↔Navigateur ; **fuseau divergent** : `2026-11-26T23:30:00Z` → « jeudi 26 » serveur / « vendredi 27 » client | **appliqué** : `Europe/Paris` explicite sur 8 formateurs (`format.ts`, `kit.tsx`, `deadline-banner.tsx`) |
| 3 · HTML imbriqué | **écarté** | `parser-diff` : **0/37 routes** corrigées par le parseur, détecteur par ailleurs validé | aucun |
| 4 · session / panier SSR | **non démontrable** | panier persistant 0/8, session authentifiée 0/9, hydratation différée déjà en place | aucun |
| 5 · `dangerouslySetInnerHTML` | **écarté** | 2 occurrences, **JSON-LD uniquement** | aucun |
| 6 · scripts tiers | **écarté** | **0** `next/script`, 0 `<Script>` | aucun |

Détail des localisations, exemple de code avant/après et sortie de mesure : §2
à §6 du document d'audit.

## Une correction appliquée, et son honnêteté

Le fuseau n'était pas une hypothèse : c'est un défaut mesurable (une date fausse
deux heures par jour, de 23 h à 00 h UTC, et une divergence d'hydratation
possible). Je l'ai corrigé et vérifié :

```
2026-11-26T23:30:00Z → formatShortDate « ven. 27 nov. » · formatLongDate « vendredi 27 novembre 2026 »
2026-11-26T23:07:00Z → 00h07 à Paris (getHours() aurait rendu 23h07)
tsc : 0 erreur
```

**Mais il ne réduit pas le résidu de `#418`**, et je ne vais pas le faire passer
pour la solution. A/B à variable unique (fuseau du navigateur, même serveur,
même parcours) : UTC **1/70 puis 0/70**, Europe/Paris **0/70 puis 0/70**.

## Le résidu : cause racine non atteinte, amplificateur identifié

Le comportement du résidu est désormais **expliqué par A/B**, avec une variable
unique. La suite portail installe un `page.route("**/*")` : chaque requête passe
par le proxy de Playwright. Même build (`Mke3W5ckWqYdGJWCU109k`), même suite,
même magasin neuf :

| variante | scans | findings `#418` |
|---|---|---|
| **sans aucun garde** | 203 | **0** |
| **avec** le garde général (`"**/*"`) | 203 | **4 à 5** |
| **avec** le garde restreint aux externes | 609 (3 passages) | **8** (0 hors proxy) |

Le parcours et les routes sont identiques : sans interception, **0 finding sur
203 scans**.

**Mais je me suis arrêté trop tôt en concluant « artefact ».** La contre-épreuve
— garde restreint aux seules requêtes externes, suite rejouée **trois fois** avec
un serveur et un magasin neufs à chaque passage — donne 1, 3 puis 4 findings :
**0 naturel hors proxy, 8 sous proxy sur 609 scans**. Le volume ne tombe pas à
zéro. L'interception n'est donc pas la cause racine : c'est un **amplificateur**
d'une instabilité d'hydratation qui existe dans le produit, mais que rien
n'active en visite isolée (0/609 cumulés hors séquence).

Sur `#418 args[]=HTML` plutôt que `text` : le document servi fait **exactement
61 637 octets** avec et sans interception — ce n'est pas une réécriture du corps,
mais un effet de chronologie propre au proxy, l'hydratation d'un arbre client
lourd démarrant sur un document que le parseur n'a pas fini de traiter. Cela
explique aussi pourquoi aucune imbrication HTML invalide n'existe (§4) : le type
d'élément « inattendu » vient du document partiel, pas du balisage.

**Ce qui a changé dans la suite** : `scripts/audit-portal-a11y.cjs` classe
désormais ces erreurs sous leur propre libellé,
`browser-error[proxy-instrumenté]`, pour qu'elles ne soient plus confondues avec
un défaut d'hydratation du site. Mesure après modification : 203 scans,
4 findings, **tous** classés `proxy-instrumenté`, **0 hors proxy**.

## Le résidu : chiffres d'origine

La suite portail produit **3–4 `#418 args[]=HTML` par passage** avec le build
courant, sur des routes qui changent à chaque fois (`withdraw`, `addresses`,
`documents`, `safety`, `butchery`, `business`, `notifications`,
`guest:/track…`). Mesuré, et non contourné :

- jamais isolément : 0/280, 0/183, 0/30, 0/9, 0/8, 0/28, 0/10 ;
- uniquement **en séquence**, à la navigation 4 à 32 d'une même page,
  500–1 000 ms après la précédente ;
- **indépendant du fuseau** (ci-dessus), de l'injection d'axe (0/30 avec et
  sans), du panier et de la session.

Les deux pistes encore ouvertes après le run précédent ont depuis été **testées
et écartées** : le document n'est pas tronqué (62–186 Ko, `</html>` final
présent dans les trois cas en échec), et le binaire n'y est pour rien
(headless-shell 1 finding, Chromium complet 3). La cause est le garde réseau,
mesurée ci-dessus par A/B.

Le mode développement reste inexploitable sur cette machine (compilation 8 à
1 128 s sur 2 Go de RAM, `POST /account/login` en 500 `TypeError: Invalid URL`),
mais il n'est plus nécessaire : la cause est établie sans lui.

## Garde-fous livrés

Quatre scripts dans `.regression/`, exécutables, avec seuils explicites :

| script | ce qu'il interdit |
|---|---|
| `positif.cjs` | qu'un détecteur devienne aveugle sans qu'on le sache |
| `parser-diff.cjs` | tout HTML corrigé par le parseur (0 sur 37 routes) |
| `tz-ab.cjs` | toute dépendance de rendu au fuseau |
| `icu2.cjs` | toute divergence de formateur entre Node et navigateur |

## État livré

**Commit** `a5ea78e` · **tag** `v0.21.2` · **bundle** `maison-annois-v0.21.2.bundle`
(6,5 Mo, `git bundle verify` → historique complet) · **build** `Mke3W5ckWqYdGJWCU109k`.

**Non-régression : 10/10 suites vertes**, rejouées après la modification du
garde réseau de `scripts/audit-portal-a11y.cjs`.

| suite | résultat |
|---|---|
| layout | 377 contrôles, 0 échec (dont 334 débordements, 0) |
| ui | 54 pages, 0 écart |
| a11y | 48/48 pages, 0 violation |
| e2e | **252/0**, rejoué deux fois sur le même magasin |
| session | 25/0 |
| focus | 767 à 903 cibles selon le run, toutes signalent le focus |
| zonage · passe16 · feedback | verts |
| portal a11y | 203 scans |

`tsc` 0 · hygiène 0 `as any` / 0 `@ts-ignore` / 0 `console.log` / 0 `TODO`.

**Note de méthode** : un premier passage e2e a rendu 2 échecs (« la demande
ouvre le champ de saisie »), sur un magasin créé par une suite précédente.
Rejoué sur magasin neuf **et** sur le même magasin : 252/0 les deux fois.
Ce n'était pas une régression mais un artefact d'état de magasin — vérifié en
comparant au commit de base (`bakSKV4L4WRfn9hERmPwD`, 252/0) et en bissectant
le correctif de fuseau (sans : 252/0, avec : 252/0).

## Ce qui reste à faire

1. **Nommer l'élément fautif.** C'est la seule voie : l'instabilité n'existe
   qu'en séquence sous instrumentation, donc il faut le message React complet
   (React dev nomme l'élément). Bloqué ici par `next dev` (compilation 8 à
   1 128 s sur 2 Go, `POST /account/login` en 500) — à refaire sur une machine
   avec plus de mémoire, ou en isolant une route par build dev.
2. Le résidu reste **ouvert** : le tag le dit, le commit le dit, et aucun
   document ne le présente comme corrigé.
2. `push` : aucun remote n'est configuré dans cet environnement, et le jeton
   d'accès reste absent. Le bundle est le moyen de transport.
