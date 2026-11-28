import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { fulfilmentService } from "@/services/fulfilment-service";
import { StoresPage } from "@/features/content/stores-page";

export const metadata: Metadata = {
  title: "Nos boutiques",
  description: "Sannois, Franconville, Ermont : adresses, horaires, services et accès des trois boutiques Maison Annois.",
};

export default async function Page() {
  const stores = await fulfilmentService.getStores();
  return <StoresPage stores={stores} />;
}
