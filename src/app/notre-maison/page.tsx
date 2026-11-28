import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { MaisonContent } from "@/features/content/maison-content";

export const metadata: Metadata = {
  title: "Notre maison",
  description: "Quatre générations de bouchers à Sannois : maturation sur os, découpe à la commande, abattoir de volailles.",
};

export default function Page() {
  return <MaisonContent />;
}
