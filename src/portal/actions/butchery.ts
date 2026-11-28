"use server";

/**
 * Server Actions — préférences d'atelier (F-16).
 * ────────────────────────────────────────────────────────────────────────────
 * Une préférence de découpe est une **instruction de préparation**, pas un
 * réglage cosmétique : elle part sur le bon de l'atelier. Elle est donc bornée
 * (5–60 mm, portions de 80 g à 2 kg) et accompagnée, à chaque endroit où une
 * note libre est acceptée, de l'avertissement de contamination croisée (R9) —
 * l'atelier est un lieu unique où l'on travaille aussi des allergènes.
 */

import { revalidatePath } from "next/cache";
import { requireCustomer } from "@/portal/auth/guard";
import { deletePreference, savePreference, type PreferenceInput } from "@/portal/services/butchery";
import { done, fail, str } from "./forms";

const PATH = "/account/butchery";

const optionalInt = (data: FormData, key: string): number | null => {
  const raw = str(data, key, 6).trim();
  if (!raw) return null;
  const value = Number.parseInt(raw, 10);
  return Number.isFinite(value) ? value : null;
};

export async function saveButcheryPreferenceAction(data: FormData): Promise<void> {
  const customer = await requireCustomer(PATH);
  const input: PreferenceInput = {
    slug: str(data, "slug", 120),
    thicknessMm: optionalInt(data, "thicknessMm"),
    trim: (str(data, "trim", 20) || "parée") as PreferenceInput["trim"],
    boneless: str(data, "boneless", 5) === "on",
    minceGrindMm: optionalInt(data, "minceGrindMm"),
    portionGrams: optionalInt(data, "portionGrams"),
    roastTying: (str(data, "roastTying", 20) || "ficelée") as PreferenceInput["roastTying"],
    packaging: (str(data, "packaging", 20) || "papier") as PreferenceInput["packaging"],
    isothermalCrates: Number.parseInt(str(data, "isothermalCrates", 2) || "0", 10),
    bonesForStock: str(data, "bonesForStock", 5) === "on",
    /* Une case décochée n'est pas envoyée : l'absence vaut `false`. */
    detailedLabel: str(data, "detailedLabel", 5) === "on",
    note: str(data, "note", 280),
    /* Plusieurs cases de même nom : `get` n'en ramènerait qu'une. */
    preparations: data.getAll("preparations").map(String).slice(0, 8),
  };

  const result = await savePreference(customer.id, input);
  if (!result.ok) fail(PATH, /Épaisseur/.test(result.error) ? "epaisseur-invalide" : /portion/.test(result.error) ? "portion-invalide" : "champ-requis");
  revalidatePath(PATH);
  done(PATH, "preference-enregistree", { produit: input.slug });
}

export async function deleteButcheryPreferenceAction(data: FormData): Promise<void> {
  const customer = await requireCustomer(PATH);
  await deletePreference(customer.id, str(data, "slug", 120));
  revalidatePath(PATH);
  done(PATH, "preference-supprimee");
}
