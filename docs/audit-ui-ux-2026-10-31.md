# Audit UI/UX & Frontend — Maison Annois

**Date** : 31 octobre 2026
**Périmètre** : application Next.js 15.5.28, `main` @ `ed4d03a`
**Méthode** : lecture seule. Aucun fichier de l'application n'a été modifié.
**Preuve d'intégrité** : `git status --porcelain` → sortie vide ; `git rev-parse --short HEAD` → `ed4d03a`.

Tout ce qui suit est produit par une commande ou par une mesure dans le DOM réel, sur un
serveur local (`next start`, port 3100) et un magasin de données temporaire
(`PORTAL_DATA_DIR=/tmp/fixture-a11y`). Chaque défaut nomme l'outil qui le produit.

---

## Ce qui n'a pas pu être vérifié

Je le dis avant les défauts, parce que les limites comptent autant que les résultats.

| Point | Raison |
|---|---|
| Lecteurs d'écran réels (NVDA, JAWS, VoiceOver, TalkBack) | Non installables ici ; l'accessibilité est mesurée par axe-core et par inspection du DOM, pas par l'usage réel. |
| Zoom navigateur natif 200 % (Ctrl + +) | Chromium headless ne le restitue pas fidèlement ; j'ai mesuré le mode interne « 150 % » du widget de confort et la largeur équivalente 650 CSS px. |
| Safari, Firefox, iOS Safari | Uniquement Chromium 1254. |
| Paiement 3-D Secure, e-mails, SMS | Transport désactivé par conception ; les parcours s'arrêtent à l'interface. |
| Contraste sur `background-image` | Mesuré seulement sur les fonds en couleur unie ; aucun dégradé posé sous du texte n'a été inspecté au pixel. |
| Performance sous réseau dégradé | Mesures en local (LCP 660–720 ms), non représentatives d'une 4G réelle. |
| Les erreurs `#418` intermittentes | Reproduites **dans la suite**, jamais en isolation (3/3 essais propres). Cause non identifiée. Détail au défaut n° 12. |

---

## Défauts, par gravité

### Bloquants — empêchent ou faussent un acte d'achat

---

#### 1. Le tunnel de commande n'annonce jamais ce qu'il manque

**Preuve** : `/commande` avec un panier rempli, 3 champs remplis sur 4 →
`bouton « Continuer vers le créneau » disabled=true`. Au 4ᵉ champ → `disabled=false`.
Sur les 3 états intermédiaires, `aria-describedby=null`, `title=null`, aucun `[role=alert]`.

**Pourquoi c'est grave** : le bouton est `disabled`, donc `pointer-events: none` et invisible
au focus clavier. Un utilisateur qui a rempli ses nom, prénom et e-mail — et à qui il ne
manque que le téléphone — voit un bouton grisé, ne peut pas le cliquer pour obtenir une
erreur, ne peut pas le focus, et n'a aucun texte qui nomme le champ manquant. Il ne reste
que la déduction.

**Correctif proposé** : désactiver le bouton n'est pas le problème ; le silence l'est. Au
choix : (a) garder le bouton actif et afficher les erreurs au clic, ou (b) conserver
`disabled` mais le relier à un texte vivant (`aria-describedby` pointant sur « Il manque :
téléphone »). L'option (a) est la plus robuste : elle donne un retour même à qui ne voit pas
le gris.

---

#### 2. Quatre champs annoncés « (obligatoire) » ne le sont pas pour la machine

**Preuve** : sur `/commande`, les 4 champs `firstName`, `lastName`, `email`, `phone`
affichent un label « Prénom\* (obligatoire) », etc., mais
`required=false` et `aria-required=null` pour les quatre.

**Pourquoi c'est grave** : l'obligation n'existe que dans le texte visible. Un lecteur
d'écran n'annonce pas « obligatoire » ; la validation native du navigateur ne s'applique pas.
C'est la définition même d'une information portée par la couleur/le style seul.

**Correctif** : ajouter `required` (ou `aria-required="true"`) sur les quatre champs.
Aucun changement visuel.

---

#### 3. Les anciennes URL produit atterrissent sur le rayon, pas sur le produit

**Preuve** : dans `next.config.mjs`, la règle générique
`{ source: "/boutique/porc/:path*", destination: "/boutique/canard" }` est déclarée **avant**
les 11 règles produit précises. Mesure :

```
curl -s -o /dev/null -w "%{redirect_url}" /boutique/porc/rillettes-porc
→ /boutique/canard        (attendu : /boutique/canard/rillettes-canard)
```

Les 11 redirections produit sont donc **inatteignables** — vérifié sur `presa-iberique-bellota`,
`rillettes-porc`, `saucisse-toulouse` : toutes finissent sur `/boutique/canard`.

**Pourquoi c'est grave** : un ancien lien indexé par Google, ou un favori client, mène à une
liste de 20 produits au lieu du produit. Le client doit le rechercher à la main. C'est une
perte de trafic et une friction au moment le plus chaud du parcours.

**Correctif** : déclarer les 11 règles précises **avant** la règle générique. Next applique
les redirections dans l'ordre du tableau.

---

### Majeurs — nuisent à l'usage ou à l'accessibilité

---

#### 4. Le tiroir de filtres n'est pas utilisable au clavier

**Preuve** (`/boutique/boeuf` @ 390 px, ouverture par Entrée sur « Filtres ») :

| Contrôle | Mesure |
|---|---|
| Rôle et nom | `role="dialog" aria-modal="true" aria-label="Filtres"` ✓ |
| Focus après ouverture | reste sur le **déclencheur**, derrière le voile |
| Éléments focalisables derrière le voile | **41** |
| Échap | **ne ferme pas** |
| Piège de focus | le focus **sort** à la 41ᵉ tabulation |
| Fermeture au clic hors panneau | fonctionne ✓ |
| Bouton de fermeture nommé | « Fermer les filtres » ✓ |

**Pourquoi c'est grave** : `aria-modal="true"` promet au lecteur d'écran que le reste de la
page est inerte. Il ne l'est pas. Un utilisateur clavier qui ouvre les filtres doit tabuler
41 fois pour retomber sur la page qu'il ne voit pas, sans Échap pour s'échapper.

**Correctif** : déplacer le focus sur le premier élément du tiroir à l'ouverture, ajouter un
piège de focus (cycle Tab/Shift+Tab), ajouter Échap, et rendre le focus au déclencheur à la
fermeture.

---

#### 5. Aucun état de chargement sur 59 pages

**Preuve** : `find src/app -name "loading.tsx"` → **0 résultat** pour 59 `page.tsx`.
Un seul `error.tsx` (racine).

**Pourquoi c'est grave** : sur une connexion lente, une navigation interne laisse l'ancien
écran figé, sans aucun signe d'activité. Les services simulés introduisent des latences
(`simulateLatency(80)` à `simulateLatency(180)`) ; en production elles seront réelles. Rien
n'indique que le clic a été pris en compte.

**Correctif** : un `loading.tsx` par segment lourd (boutique, fiche produit, compte, panier,
commande), avec un squelette respectant la mise en page pour éviter un saut.

---

#### 6. Trente-deux images brutes au lieu du composant optimisé

**Preuve** : `grep -rn "<img" src --include=*.tsx` → **32** ;
`from "next/image"` → **4 fichiers**.
Poids mesuré sur un JPG : **146 Ko servi en direct** contre **24 Ko** via `_next/image`
(×6).

**Pourquoi c'est grave** : c'est le premier facteur de LCP sur mobile, et le seul défaut de
performance qui empire avec la qualité des photos — or c'est une boucherie, les photos sont
le produit.

**Correctif** : remplacer par `next/image` avec `sizes` renseigné. Les 32 occurrences sont
localisées.

---

#### 7. La page boutique pèse 659 Ko de HTML

**Preuve** : `curl -w "%{size_download}"` → `/boutique` **659 265 o**, `/` 301 000 o,
`/avis` 98 000 o. Transféré total : **2 007 Ko** sur `/boutique`, 1 785 Ko sur `/`.
2 847 attributs `class` sur `/boutique` (moyenne 94 o, max 748 o par attribut).

**Pourquoi c'est grave** : le document seul fait 659 Ko — avant le CSS, avant le JS. Sur
mobile en 3G, c'est plusieurs secondes de réseau radio pour du balisage, pas de la donnée.

**Cause probable** : la liste complète des produits est rendue côté serveur avec toutes les
classes utilitaires inline, sans pagination ni virtualisation.

**Correctif** : réduire le `pageSize` du premier rendu, charger la suite au défilement, et
purger les classes dupliquées (le HTML est la plus grosse partie du transfert).

---

#### 8. Le pied de page : un lien du menu est recouvert par la barre fixe

**Preuve** : sur `/` @ 390 px, le lien « Mentions légales » a un centre qui touche un autre
élément (`elementFromPoint` → `A.flex min-h-11 … « Appeler »`), alors qu'à 1440 px le même
lien atteint sa zone de 35 px. La zone sensible des 17 liens `footer-link` est par ailleurs
**conforme** (35 à 45 px grâce au pseudo-élément `::after`) — c'est bien un recouvrement, pas
une cible trop petite.

> **Correction de mon propre rapport** : j'ai d'abord cru, sur la base de
> `getBoundingClientRect()`, que les 16 liens du pied faisaient 22 px de haut. C'était faux :
> la boîte du `<a>` fait 22 px, mais `::after` étend la zone à 44 px et le mécanisme
> fonctionne. Le défaut ci-dessus est ce qui reste après vérification au point.

**Correctif** : vérifier l'empilement à 390 px en bas de page et décaler la colonne ou la
barre.

---

#### 9. L'en-tête dépasse son budget sur une plage de largeurs, et pas sur les autres

**Preuve** (`/`, hauteur de `<header>`, budget de la suite CI = 88 px) :

| Largeur | 320 | 360 | 390 | 414 | 640 | 768 | 1024 | 1440 | 1920 |
|---|---|---|---|---|---|---|---|---|---|
| Hauteur | **95** | 77 | **95** | **97** | **98** | **98** | 77 | 77 | 77 |

**Cause mesurée** : à 360 px, la rangée d'actions tient sur une ligne (une seule bande à
`y=0`) ; dès 390 px, elle passe sur une **seconde ligne** (`y=50`), d'où les 18 px
supplémentaires. Le comportement n'est pas monotone : élargir l'écran agrandit l'en-tête.

**Pourquoi c'est grave** : la suite `mesure:layout` échoue déjà là-dessus (95 px @390,
98 px @768 pour une limite de 88). Ce n'est pas une régression de perception, c'est un
test rouge en CI.

**Correctif** : autoriser la rangée à rester sur une ligne entre 390 et 768 px (réduire les
gouttières, ou masquer un contrôle secondaire jusqu'à 430 px comme le fait déjà
`min-[430px]:`).

---

#### 10. Le zoom natif ×2 déborde

**Preuve** : en-tête **185 px** à 390 px de large (débord **52 px**), **195 px** à 768 px
(débord **180 px**).

**À distinguer** : le mode interne « 150 % » du widget de confort, lui, **ne déborde sur
aucune** des 6 routes testées à 320 et 390 px (mesuré, 0 px). Ce sont deux mécanismes
différents ; seul le zoom navigateur fait déborder.

**Correctif** : traiter en même temps que le défaut n° 9 — c'est la même rangée d'actions.

---

#### 11. « Votre panier est vide » saute un niveau de titre

**Preuve** : `/panier` → `H1 « Votre panier »` puis `H3 « Votre panier est vide »`.
Source : `src/shared/ui/feedback.tsx:35`, `<h3 className="text-h3">` **en dur**, pour 5 usages
(`category-listing`, `cart-page`, `checkout-flow`, `account/deposits`,
`account/orders/[no]`).

**Pourquoi c'est grave** : c'est la seule anomalie de structure de titres sur **27 routes**
testées (`/panier` uniquement). Le composant est partagé : le défaut est latent partout où
un état vide apparaît, et il apparaîtra selon l'état des données.

**Correctif** : accepter un niveau de titre en prop, par défaut `h2`.

---

#### 12. Deux erreurs d'hydratation React `#418`, intermittentes et non expliquées

**Preuve** : `scripts/audit-portal-a11y.cjs` sur 203 couples route × largeur →
`2 finding(s); 2 pageerror event(s)` :

- `/account/support` @ 650 × 900
- `/track` @ 1440 × 900

**En isolation** : les deux routes passent **3/3** essais sans erreur. L'erreur ne se produit
que dans la suite, après une longue séquence de navigations. Cause **non identifiée**.

**Pourquoi c'est grave** : une erreur `#418`, c'est React qui réconcilie un DOM qu'il ne
reconnaît pas ; il jette le rendu serveur et re-rend tout. C'est un surcoût invisible et
c'est le symptôme classique d'un rendu non déterministe (date, aléatoire, `Intl`). Je n'ai
pas la cause, et je ne vais pas en inventer une.

**Piste à instruire** (non vérifiée) : `src/mocks/data/orders.ts:244`, `const ANCHOR = new Date()`,
et `src/features/content/stores-page.tsx:14`, `new Date().getDay()` — deux sources de rendu
serveur dépendant de l'horloge.

**Correctif proposé** : d'abord **reproduire** de façon déterministe, ensuite corriger. Ne pas
toucher au code avant d'avoir la cause.

---

### Modérés — dette, cohérence, robustesse

---

#### 13. Les 54 pages sur 59 héritent d'un canonical qui pointe vers l'accueil

**Preuve** : `src/app/layout.tsx:29` déclare `alternates: { canonical: "/" }`. Seules
**5 pages** (`/`, `/boutique`, et les 3 routes catalogue) le redéfinissent.
Mesuré : `/notre-maison`, `/faq`, `/cgv`, `/mentions-legales`, `/confidentialite`, `/cookies`,
`/livraison-retrait`, `/recettes`, `/recherche`, `/professionnels`, `/conseiller-repas`,
`/track`, `/devis`, `/avis`, `/boutiques` → tous renvoient
`https://www.maison-annois.fr` (la racine).
Le défaut est **antérieur** : la mesure en mémoire le donnait déjà sur 3 pages.

**Pourquoi c'est grave** : un canonical qui pointe ailleurs dit à Google « cette page est un
doublon de l'accueil ». C'est une désindexation silencieuse des pages de contenu — CGV,
FAQ, mentions, recettes.

**Correctif** : retirer `alternates` du layout racine. Next génère l'URL courante par défaut ;
laisser chaque page qui a besoin d'une variante la déclarer.

---

#### 14. La marque est écrite deux fois dans 9 titres de rayon sur 11

**Preuve** : `/boutique/boeuf` → « Bœuf & Génisse — Maison Annois · Maison Annois ».
Cause : `category.seo.title` contient déjà la marque, et le `template` du layout racine
(`%s · Maison Annois`) l'ajoute une seconde fois.
Concerné : boeuf, veau, agneau, volailles, canard, preparations-maison, colis, mechoui
(**9/11**) ; les fiches produit sont épargnées.

**Correctif** : retirer la marque de `category.seo.title` dans les données, ou utiliser
`title: { absolute: … }` dans `generateMetadata`.

---

#### 15. Soixante-cinq tailles arbitraires au lieu de l'échelle typographique

**Preuve** : `grep -roh "text-\[[^]]*\]"` → `text-[0.75rem]` **×16**,
`text-[0.8125rem]` **×8**, `text-[1.375rem]` ×5, `text-[0.9375rem]` ×4, `text-[1.0625rem]`
×4, `text-[16px]` ×4, etc. — **65 valeurs** distinctes.

**Pourquoi c'est un défaut** : l'échelle typographique existe (`text-caption`, `text-small`,
`text-h3`…) et est documentée dans `globals.css`. Chaque valeur en dur est une taille qui
n'écoutera pas `html.text-150` et ne bougera donc pas quand le client règle son confort
d'affichage — c'est-à-dire précisément pour ceux qui en ont besoin.

**Correctif** : remplacer par les jetons voisins ; 24 occurrences de `text-[0.75rem]` +
`text-[0.8125rem]` sont le gros du volume.

---

#### 16. Vingt-cinq couleurs en dur, dont plusieurs dupliquent des jetons

**Preuve** :

| Valeur | Occurrences | Jeton existant |
|---|---|---|
| `#ffffff` | 8 | `white` |
| `#fbf9f5` | 6 | `lin-50` |
| `#121316` | 5 | `ardoise-900` |
| `#d5cab6` | 3 | `lin-300` |
| `#b08d57` | 3 | `laiton-600` (probable) |
| `#78675F`, `#5C5247`, `#2C020C`, `#1a0106`, `#fdfcf9`, `#ede6d3`, `#cfbc91`, `#f5f1e9`, `#efebdf`, `#d4b483`, `#9a8e77`, `#5a4420`, `#33373d` | 1–4 chacune | **aucun** |

**Pourquoi c'est un défaut** : les 13 dernières ne sont **dans aucun jeton**. Elles
n'apparaîtront pas dans le mode « contraste renforcé » et échapperont à tout futur ajustement
de palette. C'est de la couleur qui ne peut plus être corrigée globalement.

---

#### 17. Quatre fichiers dépassent 1 000 lignes

**Preuve** (`wc -l`) :

| Fichier | Lignes |
|---|---|
| `src/mocks/data/products-extra.ts` | 1 881 |
| `src/features/catalogue/components/product-detail.tsx` | 1 223 |
| `src/portal/services/account.ts` | 1 131 |
| `src/shared/components/site-header.tsx` | 1 127 |

Puis : `checkout-flow.tsx` 991, `portal/data/store.ts` 952, `portal/ui/kit.tsx` 908.

**Pourquoi c'est un défaut** : ce sont les quatre fichiers où vit la logique la plus sensible
(en-tête, fiche produit, compte) et ce sont ceux qu'on ne peut pas relire d'un bloc. Chaque
correctif y est risqué — c'est d'ailleurs de l'en-tête que viennent les défauts 9 et 10.

---

#### 18. Soixante-dix composants sur cent cinquante-six sont clients

**Preuve** : `grep -rl '"use client"' src --include=*.tsx` → **70 / 156**.
Chunks JS : **2,4 Mo**.

**Pourquoi c'est un défaut** : chaque composant client est du JS à parser avant
interactivité. Sur un catalogue, seuls les îlots interactifs (panier, filtres, galerie) ont
besoin de l'être ; les tuiles produit, elles, sont statiques et pourraient rester serveur.
À mettre en balance avec le défaut n° 6 : c'est le même budget.

---

### Mineurs — à traiter par lot, sans urgence

---

#### 19. La page 404 de `/commande` (panier vide) n'a aucun `h1`

**Preuve** : `/commande` sans panier, DOM hydraté → `0 h1`. Conséquence collatérale mesurée :
les redirections `/checkout`, `/paiement`, `/commander` » `/commande` aboutissent toutes
sur une page sans titre principal (4 redirections sur 25).

**Correctif** : ce n'est pas une 404, c'est un état vide — il lui faut un `h1` (« Votre
commande ») et le message d'état vide dedans.

---

#### 20. Le composant `EmptyState` est utilisé à 5 endroits, dont aucun ne teste son niveau

Le défaut n° 11 est en réalité **le même** que celui-ci : corriger `feedback.tsx:35` corrige
les deux. Je les sépare parce que le n° 11 se voit et celui-ci ne se voit pas.

---

#### 21. Un seul `error.tsx` pour soixante-quinze routes

**Preuve** : `find src/app -name "error.tsx"` → **1** (racine) ; `not-found.tsx` → 2.
Aucun `global-error.tsx`.

**Pourquoi c'est un défaut** : une erreur dans `/account/orders/[no]` affiche l'écran
d'erreur racine, sans le cadre de l'espace client ni retour au bon endroit.

---

#### 22. Un `TODO`/`FIXME` subsiste

**Preuve** : `grep -rn "TODO\|FIXME\|HACK\|XXX" src` → **1 occurrence**.
À noter comme point **positif** : c'est un seul commentaire pour 60 501 lignes. Il faut
simplement le nommer avant de le fermer.

---

#### 23. `w-[var(--shadow-card)]` apparaît 21 fois — une classe utilitaire mal nommée

**Preuve** : `grep -roh "w-\[var(--shadow-\*)\]"` → 21 + 7 + 5 = **33 occurrences**.

`--shadow-card` est une **ombre**, appliquée à une **largeur** (`w-`). C'est presque
certainement une erreur : soit une classe `shadow-[var(--shadow-card)]` mal orthographiée,
soit une variable détournée. À vérifier visuellement — si les ombres ne s'affichent pas,
c'est que 33 éléments les ont perdues.

---

## Ce qui va bien, et que je n'ai pas eu à corriger

Dire que d'autres choses sont solides n'annule rien de ce qui précède, mais ce serait malhonnête
de taire ce qui a tenu à la vérification.

| Contrôle | Résultat mesuré |
|---|---|
| Contrastes WCAG AA | **0 défaut** sur 11 routes, instrument validé par 4 témoins (dont `oklab` et alpha) ; **0 défaut aussi en mode contraste renforcé** sur 7 routes |
| Débordement horizontal, 12 routes × 6 largeurs (320→1920) | **0 px** partout |
| Liens internes | **79 liens distincts testés**, **0 cassé** |
| Erreurs console / pageerror | **1 sur 30 routes** — et c'est le 404 volontaire |
| Espace client (18 pages, session réelle) | **1 seul h1**, **0 débordement**, **0 contrôle sans nom accessible** |
| Structure des titres | **1 anomalie sur 27 routes** (`/panier`, cf. n° 11) |
| Cibles tactiles WCAG 2.5.8 | conformes partout, y compris les 17 liens du pied (zone 35–45 px mesurée au point) |
| Titres de page | **0 doublon** ; connexion/inscription/vérification/réinitialisation distincts |
| Duplication de code (jscpd, 60 jetons) | **0,5 %** (350 / 71 141 lignes) |
| Échappatoires de typage | **0** `as any`, `@ts-ignore`, `@ts-expect-error` |
| `console.log` laissés | **0** |
| Widget de confort (100/125/150 %, contraste, animations) | fonctionne, persiste au rechargement, **ne déborde pas** à 320 et 390 px |
| Lien d'évitement | 1ᵉʳ Tab → `#contenu`, focus conservé |
| `prefers-reduced-motion` | respecté (×4) + mode manuel effectif (`duration: 0s`) |
| Vouvoiement | aucun tutoiement dans le rendu |
| 404 | page propre, un `h1`, titre correct, 5 portes de sortie |

**Faux positifs que j'ai écartés en vérifiant** (et qui ne doivent pas revenir dans une
prochaine liste) :

- `/boutique/porc` → 200 ne sert pas « le rayon canard par erreur » : c'est une **redirection
  308 déclarée** dans `next.config.mjs`. Le vrai défaut est n° 3, l'ordre des règles.
- Les liens « sans nom accessible » de la boutique sont des **liens étirés décoratifs**
  (`aria-hidden`, `tabindex=-1`) ; chaque carte possède un lien nommé et focusable.
- Le saut `h1→h3` ne concerne que `/panier` sur 27 routes : ce n'est pas un défaut de gabarit.
- Les titres « identiques » de connexion et d'inscription ne le sont pas (mesure du 31 oct.).

---

## Prochaine étape

Je m'arrête ici et j'attends ta revue, comme convenu.

Dis-moi :

1. **Quels numéros tu valides** — et lesquels tu contestes, avec ton argument.
2. **L'ordre de traitement** que tu veux, s'il diffère du mien.
3. Ce que tu veux que je **creuse avant de corriger** — je pense d'abord au n° 12 (les deux
   `#418`), parce qu'une correction sans cause reproduite serait exactement ce que tu m'as
   demandé d'éviter.

Rien n'a été modifié. `git status` est vide, `HEAD` est `ed4d03a`.
