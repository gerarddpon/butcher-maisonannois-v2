"use client";

import * as React from "react";
import { usePathname } from "next/navigation";
import { useSessionStore } from "./session-store";

/**
 * Recale l'identité affichée sur la session serveur.
 *
 * Monté une fois, dans la coquille de la vitrine. Trois déclencheurs, et pas
 * un seul : la première peinture, chaque changement de page (une connexion
 * faite dans un autre onglet, une déconnexion, un retour depuis
 * `/account/login`), et le retour de l'onglet au premier plan (une navigation
 * au clavier entre onglets ne déclenche aucun des deux précédents).
 *
 * Rien n'est écrit dans `localStorage` : si le serveur ne répond pas, l'état
 * précédent reste affiché tel quel et les pages protégées restent protégées,
 * parce que c'est le serveur qui les garde, pas ce composant.
 */
export function SessionSync() {
  const pathname = usePathname();

  React.useEffect(() => {
    void useSessionStore.getState().refreshIdentity();
  }, [pathname]);

  React.useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === "visible") void useSessionStore.getState().refreshIdentity();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, []);

  return null;
}
