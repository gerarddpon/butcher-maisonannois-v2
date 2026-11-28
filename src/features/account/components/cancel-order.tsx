"use client";

import * as React from "react";
import { Button } from "@/shared/ui/button";
import { Dialog } from "@/shared/ui/dialog";

/* ──────────────────────────────────────────────────────────────────────────
 * Annulation d'une commande — dans une FENÊTRE DE DIALOGUE.
 *
 * ── Historique de la correction, en deux temps ──────────────────────────
 * 1. Le bouton d'origine annulait au premier clic, sans confirmation ni
 *    motif. Mesuré : un clic, `cancelledAt` écrit.
 * 2. Une première correction a déplié le formulaire EN LIGNE, dans la page.
 *    Elle tenait la promesse fonctionnelle (deux temps, motif, focus rendu)
 *    mais pas la promesse d'interface : un formulaire d'annulation déplié au
 *    milieu d'une page de commande pousse tout ce qui suit et fait perdre le
 *    fil. C'est une décision destructive — elle mérite une surface à elle.
 *
 * ── Ce que fait cette version ───────────────────────────────────────────
 * Le formulaire vit dans le composant `Dialog` partagé, qui choisit déjà sa
 * forme selon l'écran :
 *
 *   · **≥ 768 px** (tablette, portable, bureau) → `side="center"`, modale
 *     centrée de 34 rem ;
 *   · **< 768 px** (téléphone) → `side="bottom"`, feuille qui monte du bas,
 *     pleine largeur, poignée de préhension.
 *
 * On ne réinvente pas le dialogue : `Dialog` porte déjà le piège de focus,
 * la touche Échap, la restauration du focus à la fermeture, `aria-modal` et
 * le clic sur le fond. C'était le seul choix raisonnable — un second
 * mécanisme de modale aurait donné deux contrats clavier à maintenir.
 *
 * Le seuil de 768 px est celui de `useIsWide` ci-dessous, aligné sur le
 * point de rupture `md` de Tailwind utilisé partout dans le portail.
 *
 * ── Ce qui est préservé ─────────────────────────────────────────────────
 *   · la soumission reste un VRAI formulaire relié à l'action serveur ;
 *   · le motif reste FACULTATIF (4 choix + précisions libres) ;
 *   · il est enregistré dans `cancellationReason` et borné à 280 caractères ;
 *   · « Garder la commande » ferme sans rien écrire.
 * ──────────────────────────────────────────────────────────────────────── */

const MOTIFS = [
  { code: "changement-d-avis", label: "J'ai changé d'avis" },
  { code: "erreur-de-commande", label: "Erreur dans ma commande" },
  { code: "date-indisponible", label: "Je ne suis plus disponible à cette date" },
  { code: "autre", label: "Autre raison" },
] as const;

/** 768 px = le point de rupture `md`. Recalculé au redimensionnement. */
function useIsWide() {
  const [large, setLarge] = React.useState(false);
  React.useEffect(() => {
    const media = window.matchMedia("(min-width: 768px)");
    const lire = () => setLarge(media.matches);
    lire();
    media.addEventListener("change", lire);
    return () => media.removeEventListener("change", lire);
  }, []);
  return large;
}

export function CancelOrder({
  reference,
  depositLabel,
  action,
}: {
  reference: string;
  /** Le montant des arrhes, déjà formaté — la conséquence à annoncer. */
  depositLabel: string;
  /** L'action serveur de la page (`cancelOrderAction`), passée en prop. */
  action: (formData: FormData) => void | Promise<void>;
}) {
  const [ouvert, setOuvert] = React.useState(false);
  const large = useIsWide();

  return (
    <>
      <Button
        type="button"
        variant="secondary"
        size="sm"
        aria-haspopup="dialog"
        aria-expanded={ouvert}
        onClick={() => setOuvert(true)}
      >
        Annuler la commande
      </Button>

      <Dialog
        open={ouvert}
        onClose={() => setOuvert(false)}
        /* `side` : la même modale, deux formes. Centrée dès 768 px, feuille
         * basse en dessous. */
        side={large ? "center" : "bottom"}
        title="Annuler cette commande ?"
        description={`Commande ${reference}. Les arrhes de ${depositLabel} restent acquises à la boutique (art. L. 214-1) : c'est la contrepartie du droit de dédit. Cette action est définitive.`}
        panelClassName={large ? undefined : "max-h-[85vh] overflow-y-auto"}
      >
        <form action={action} className="space-y-4 px-5 pb-5">
          <input type="hidden" name="reference" value={reference} />

          <fieldset>
            <legend className="text-caption font-semibold uppercase tracking-[0.1em] text-ardoise-500">
              Motif <span className="font-normal normal-case tracking-normal">(facultatif)</span>
            </legend>
            <div className="mt-2 space-y-1">
              {MOTIFS.map((motif) => (
                <label
                  key={motif.code}
                  className="flex min-h-11 cursor-pointer items-center gap-2.5 text-small text-ardoise-700"
                >
                  <input
                    type="radio"
                    name="reasonCode"
                    value={motif.code}
                    className="size-4 accent-bordeaux-700"
                  />
                  {motif.label}
                </label>
              ))}
            </div>
          </fieldset>

          <div>
            <label
              htmlFor={`motif-libre-${reference}`}
              className="text-caption font-semibold uppercase tracking-[0.1em] text-ardoise-500"
            >
              Précisions <span className="font-normal normal-case tracking-normal">(facultatif)</span>
            </label>
            <textarea
              id={`motif-libre-${reference}`}
              name="reason"
              rows={2}
              maxLength={280}
              placeholder="Ce que nous devons savoir, si vous le souhaitez."
              className="mt-1.5 w-full rounded-md border border-lin-300 bg-white px-3 py-2 text-small text-ardoise-900 placeholder:text-ardoise-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bordeaux-700"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <Button type="submit" variant="destructive" size="sm">
              Confirmer l&apos;annulation
            </Button>
            <Button type="button" variant="ghost" size="sm" onClick={() => setOuvert(false)}>
              Garder la commande
            </Button>
          </div>
        </form>
      </Dialog>
    </>
  );
}
