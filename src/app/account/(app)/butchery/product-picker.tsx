"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { FieldShell } from "@/shared/ui/field";
import { Select } from "@/shared/ui/field";

/**
 * Le sélecteur de produit du formulaire.
 *
 * Un `<Select defaultValue>` ne suivait pas le choix : le formulaire est un
 * composant serveur, et changer une valeur dans un champ non contrôlé ne
 * redemande rien au serveur. Les champs gardaient donc les réglages de la
 * pièce précédente, et « Enregistrer » écrivait ces réglages sur la nouvelle
 * pièce — une préférence écrasée par celle d'à côté.
 *
 * Ici le choix pousse `?produit=` : la page se re-rend, `current` change, et
 * le formulaire remonte avec les valeurs de la pièce choisie. Il reste un
 * `<select>` natif dans un `<form>` : sans JavaScript, la touche Entrée
 * n'enregistre rien de faux — le formulaire part avec le produit affiché.
 */
export function ProductPicker({ products, value }: { products: { slug: string; name: string }[]; value: string }) {
  const router = useRouter();
  return (
    <FieldShell id="slug" label="Produit" required>
      <Select
        id="slug"
        name="slug"
        defaultValue={value}
        required
        onChange={(event) => {
          router.push(`/account/butchery?produit=${encodeURIComponent(event.target.value)}`, { scroll: false });
        }}
      >
        {products.map((product) => (
          <option key={product.slug} value={product.slug}>
            {product.name}
          </option>
        ))}
      </Select>
    </FieldShell>
  );
}
