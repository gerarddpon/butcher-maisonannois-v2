import type { Metadata } from "next";
import { CheckoutFlow } from "@/features/checkout/checkout-flow";

export const metadata: Metadata = {
  title: "Commande — coordonnées, créneau, paiement",
  description: "Finalisez votre commande en trois étapes : coordonnées, créneau de retrait ou livraison, paiement sécurisé.",
  robots: { index: false, follow: false },
};

export default function CheckoutPage() {
  return <CheckoutFlow />;
}
