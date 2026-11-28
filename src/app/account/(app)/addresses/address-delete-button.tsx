"use client";

import * as React from "react";
import { Dialog } from "@/shared/ui/dialog";
import { Button } from "@/shared/ui/button";
import { deleteAddressAction } from "@/portal/actions/account";

/**
 * Bouton de suppression d'adresse avec confirmation (C-4).
 *
 * La suppression est une action destructive : elle nécessite une confirmation
 * explicite avant exécution, contrairement à l'implémentation initiale qui
 * soumettait le formulaire directement au clic.
 */
export function AddressDeleteButton({ addressId }: { addressId: string }) {
  const [open, setOpen] = React.useState(false);

  return (
    <>
      <Button type="button" variant="ghost" size="sm" onClick={() => setOpen(true)}>
        Supprimer
      </Button>

      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title="Supprimer cette adresse"
      >
        <form action={deleteAddressAction} className="space-y-4">
          <input type="hidden" name="id" value={addressId} />
          <p className="text-small leading-relaxed text-ardoise-800">
            Cette adresse sera définitivement supprimée. Cette action est irréversible.
          </p>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button type="button" variant="secondary" onClick={() => setOpen(false)}>
              Annuler
            </Button>
            <Button type="submit" variant="destructive">
              Confirmer la suppression
            </Button>
          </div>
        </form>
      </Dialog>
    </>
  );
}
