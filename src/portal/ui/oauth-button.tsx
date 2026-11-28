import { oauthMode } from "@/portal/services/oauth";

/**
 * « Continuer avec Google » — le bouton des écrans de connexion et
 * d'inscription.
 *
 * Il est rendu par le SERVEUR : le mode (Google réel ou fournisseur local) est
 * décidé par les variables d'environnement, pas par le navigateur. Un composant
 * client aurait laissé le mode visible dans le bundle et modifiable côté
 * client.
 *
 * C'est une balise `<a>` ORDINAIRE, et c'est délibéré. Un `<Link>` de Next
 * précharge sa cible : le lien vers `/account/oauth/google` aurait donc déclenché
 * le parcours OAuth dès l'AFFICHAGE de la page de connexion — un visiteur se
 * serait retrouvé connecté sans avoir cliqué, et la démonstration aurait
 * silencieusement ouvert une session à chaque préchargement. Mesuré, reproduit :
 * le cookie de session apparaissait sur un contexte vierge, sans aucune action.
 * Un parcours d'authentification ne se précharge jamais.
 *
 * La mention sous le bouton n'est pas décorative : en démonstration, la
 * connexion Google ne joint pas Google. Le dire évite deux mensonges d'un coup
 * — celui de l'interface qui prétend appeler un tiers, et celui du compte de
 * démonstration qui laisse croire qu'un compte a été créé.
 */
export function OauthButton({ next = "/account" }: { next?: string }) {
  const mode = oauthMode();
  return (
    <div>
      <div className="flex items-center gap-3" aria-hidden="true">
        <span className="h-px flex-1 bg-lin-300" />
        <span className="text-caption uppercase tracking-[0.14em] text-ardoise-500">Ou</span>
        <span className="h-px flex-1 bg-lin-300" />
      </div>
      <a
        href={`/account/oauth/google?next=${encodeURIComponent(next)}`}
        className="mt-4 inline-flex min-h-11 w-full items-center justify-center gap-2.5 rounded-control border border-lin-400 bg-white px-5 text-small font-semibold text-ardoise-900 transition-colors hover:border-ardoise-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bordeaux-700"
      >
        {/* Le « G » officiel : quatre chemins, quatre couleurs, tel quel. */}
        <svg aria-hidden="true" viewBox="0 0 18 18" className="size-[18px]" focusable="false">
          <path
            fill="#4285F4"
            d="M17.64 9.2c0-.637-.057-1.251-.164-1.84H9v3.481h4.844a4.14 4.14 0 0 1-1.796 2.717v2.258h2.908c1.702-1.567 2.684-3.874 2.684-6.615Z"
          />
          <path
            fill="#34A853"
            d="M9 18c2.43 0 4.467-.806 5.956-2.18l-2.908-2.259c-.806.54-1.837.86-3.048.86-2.344 0-4.328-1.584-5.036-3.711H.957v2.332A8.997 8.997 0 0 0 9 18Z"
          />
          <path
            fill="#FBBC05"
            d="M3.964 10.71A5.41 5.41 0 0 1 3.682 9c0-.593.102-1.17.282-1.71V4.958H.957A8.996 8.996 0 0 0 0 9c0 1.452.348 2.827.957 4.042l3.007-2.332Z"
          />
          <path
            fill="#EA4335"
            d="M9 3.58c1.321 0 2.508.454 3.44 1.346l2.581-2.581C13.463.891 11.426 0 9 0A8.997 8.997 0 0 0 .957 4.958L3.964 7.29C4.672 5.163 6.656 3.58 9 3.58Z"
          />
        </svg>
        Continuer avec Google
      </a>
      {mode === "demo" ? (
        <p className="mt-2 text-center text-caption leading-snug text-ardoise-600">
          Fournisseur local de démonstration : ce bouton rejoue le parcours OAuth et reconnecte le compte d&apos;essai.
          Renseignez <code className="text-ardoise-800">GOOGLE_CLIENT_ID</code> et{" "}
          <code className="text-ardoise-800">GOOGLE_CLIENT_SECRET</code> pour joindre Google.
        </p>
      ) : null}
    </div>
  );
}
