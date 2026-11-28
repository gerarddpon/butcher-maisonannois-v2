import { redirect } from "next/navigation";

/**
 * `/account/track/[no]` — adresse prévue par la spécification pour un membre.
 * Un membre n'a pas besoin de code : on le renvoie vers le détail de sa commande,
 * qui est la même information dans une coque de compte.
 */
export default async function AccountTrackRedirect({ params }: { params: Promise<{ no: string }> }) {
  const { no } = await params;
  redirect(`/account/orders/${encodeURIComponent(no.toUpperCase())}`);
}
