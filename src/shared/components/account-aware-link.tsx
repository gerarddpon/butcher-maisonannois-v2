"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSessionStore } from "@/features/session/session-store";
import { useHydrated } from "@/shared/lib/use-hydrated";

/**
 * Un lien dont la destination dépend de la session — et qui reste un lien.
 *
 * Trois besoins identiques dans la vitrine (avis, favoris, compte) écrivaient
 * la même condition trois fois. Elle est ici, une fois : membre → l'espace
 * client, visiteur → la connexion avec retour (`suite`), et le libellé peut
 * changer sans que la sémantique change.
 *
 * Rendu serveur : `guestHref`, qui fonctionne pour tout le monde (le garde de
 * l'espace client renvoie vers la connexion). Le libellé n'est donc jamais
 * faux, seulement plus générique avant hydratation.
 */
export function AccountAwareLink({
  guestHref,
  memberHref,
  guestLabel,
  memberLabel,
  className,
  children,
}: {
  guestHref?: string;
  memberHref: string;
  guestLabel: string;
  memberLabel: string;
  className?: string;
  children?: React.ReactNode;
}) {
  const pathname = usePathname();
  const hydrated = useHydrated();
  const { status } = useSessionStore();
  const member = hydrated && status === "member";
  const href = member ? memberHref : (guestHref ?? `/account/login?suite=${encodeURIComponent(pathname)}`);

  return (
    <Link href={href} className={className}>
      {member ? memberLabel : guestLabel}
      {children}
    </Link>
  );
}
