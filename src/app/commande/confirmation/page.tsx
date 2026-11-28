import type { Metadata } from "next";
import { fulfilmentService } from "@/services/fulfilment-service";
import { ConfirmationShell } from "@/features/checkout/confirmation-shell";

export const metadata: Metadata = {
  title: "Commande confirmée",
  description: "Votre commande est confirmée : QR code de retrait, récapitulatif et prochaines étapes.",
  robots: { index: false, follow: false },
};

/* La commande est créée côté client (paiement), puis relue via le service :
 * la coquille est un composant client qui interroge orderService — en mode
 * démonstration avec persistance locale, en production via l'API. */
export default async function ConfirmationPage({
  searchParams,
}: {
  searchParams: Promise<{ ref?: string }>;
}) {
  const { ref } = await searchParams;
  const stores = await fulfilmentService.getStores();
  return <ConfirmationShell reference={ref} stores={stores} />;
}
