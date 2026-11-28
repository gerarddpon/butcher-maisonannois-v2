import Link from "next/link";
import { ChefHat, FileText, QrCode, Sparkles } from "lucide-react";

/* ══ « VOS AVANTAGES MEMBRES » — UN SEUL PANNEAU POUR LES TROIS ÉCRANS ════
 * Il vivait dans `/track/page.tsx`, donc il n'apparaissait que sur l'écran de
 * demande. Les captures 17, 17.2 et 17.3 le montrent **sur les trois** : la
 * demande, le statut et la saisie du code. Un panneau recopié trois fois
 * aurait fini par diverger — c'est exactement ce qui s'était produit.
 *
 * ── Ce qu'il promet, et ce qu'il tait ─────────────────────────────────────
 * Quatre bénéfices, tous vrais dans ce produit : les points, le laissez-passer,
 * les documents, les préférences d'atelier. Aucune promesse qui n'existe pas
 * derrière — un panneau d'avantages est l'endroit le plus tentant pour
 * inventer, et le plus coûteux quand le client vérifie.
 *
 * ── Pourquoi il reste secondaire ──────────────────────────────────────────
 * `aside` : il est hors du flux de lecture principal, et il passe SOUS le
 * contenu sous 1 024 px. Sur un téléphone, c'est le formulaire qu'on est venu
 * chercher, pas la réclame.
 * ─────────────────────────────────────────────────────────────────────── */
export function TrackAdvantages() {
  return (
    /* Le panneau est une zone teintée, pas une carte blanche : la référence 17
     * le mesure à #ede6d3 (soit `zone-100`) sur le fond crème, et son pied un
     * cran plus dense encore. Passé en `lin-50` au cours d'un refactor sans
     * rapport, il se lisait comme une boîte bordée de plus, sans le poids que
     * la référence lui donne — un écart de fond, pas de goût. */
    <aside className="overflow-hidden rounded-lg border border-[var(--color-zone-line)] bg-[var(--color-zone-100)]">
      <div className="p-5">
        <h2 className="text-[1.375rem] leading-tight text-ardoise-900">Vos avantages membres</h2>
        <ul className="mt-4 space-y-4">
          {[
            { icon: Sparkles, text: "1 commande = 10 pts fidélité" },
            { icon: QrCode, text: "Laissez-passer de retrait instantané, en QR code" },
            { icon: FileText, text: "Historique et factures PDF, conservés dix ans" },
            { icon: ChefHat, text: "Préférences d'atelier : découpe, parage, maturation" },
          ].map((item) => (
            <li key={item.text} className="flex items-start gap-3">
              <span aria-hidden="true" className="grid size-9 shrink-0 place-items-center rounded-md bg-white/70 text-ardoise-800">
                <item.icon size={18} strokeWidth={1.6} />
              </span>
              <span className="min-w-0 text-small leading-relaxed text-ardoise-800">{item.text}</span>
            </li>
          ))}
        </ul>
        <div className="mt-5">
          <Link
            href="/account/register"
            className="inline-flex min-h-11 w-full items-center justify-center rounded-control border border-ardoise-900 bg-transparent px-4 text-small font-semibold text-ardoise-900 transition-colors hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bordeaux-700"
          >
            Créer un compte gratuitement
          </Link>
        </div>
      </div>
      <p className="border-t border-[var(--color-zone-line)] bg-[var(--color-zone-200)] px-5 py-3.5 text-caption leading-relaxed text-ardoise-700">
        Aucune donnée personnelle ne circule dans l&apos;adresse des pages : un numéro de commande ne donne accès à rien sans
        preuve de son contrôle.
      </p>
    </aside>
  );
}
