import type { Metadata } from "next";
import { CartPage } from "@/features/cart/cart-page";

export const metadata: Metadata = {
  title: "Mon panier",
  description: "Vérifiez les poids estimés, choisissez votre créneau de retrait ou de livraison, puis réglez vos arrhes.",
  robots: { index: false, follow: false },
};

export default function Page() {
  return <CartPage />;
}
