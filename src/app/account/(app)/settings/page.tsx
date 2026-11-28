import type { Metadata } from "next";
import Link from "next/link";
import { requireCustomer } from "@/portal/auth/guard";
import { activeSessions, currentSession } from "@/portal/auth/session";
import { isLocalAccount } from "@/portal/services/account";
import {
  cancelTotpEnrolmentAction,
  changePasswordAction,
  confirmTotpEnrolmentAction,
  revokeOneSessionAction,
  revokeOtherSessionsAction,
  startTotpEnrolmentAction,
  totpEnrolmentView,
} from "@/portal/actions/account";
import QRCode from "qrcode";
import { ShieldCheck, Smartphone } from "lucide-react";
import { signOutAction } from "@/portal/actions/auth";
import { generateRecoveryCodesAction, pauseAccountAction } from "@/portal/actions/account";
import { recoveryStatus } from "@/portal/auth/totp";
import { confirmEmailChangeAction, requestEmailChangeAction } from "@/portal/actions/auth";
import { MIN_LENGTH } from "@/portal/auth/password";
import { ActionNote, Block, Callout, DataList, DataRow, LegalNote, PortalLink, PortalPage, shortDate, shortDateTime, longDateTime } from "@/portal/ui/kit";
import { Feedback } from "@/portal/ui/feedback";
import { PortalStatus } from "@/portal/ui/portal-status";
import { Button } from "@/shared/ui/button";
import { FieldShell, Input } from "@/shared/ui/field";

export const metadata: Metadata = { title: "Compte et sécurité" };
export const dynamic = "force-dynamic";

export default async function SettingsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const params = await searchParams;
  const customer = await requireCustomer("/account/settings");
  const context = await currentSession();
  const sessions = activeSessions(customer.id);
  const totp = await totpEnrolmentView();
  /* Les codes en clair ne vivent QUE dans l'URL de la réponse qui les crée :
   * on les lit une fois, on les affiche, et le rechargement ne les rend plus. */
  const freshCodes = (params.codes ?? "").split(",").filter(Boolean).slice(0, 8);
  const recovery = recoveryStatus(customer.id);
  /* Le QR est rendu par le serveur, comme le laissez-passer de retrait : aucune
   * bibliothèque côté client, et l'URI `otpauth://` n'existe que dans le HTML
   * de cette réponse. */
  const totpQr = totp.uri
    ? await QRCode.toDataURL(totp.uri, { errorCorrectionLevel: "M", margin: 1, width: 320, color: { dark: "#121316", light: "#ffffff" } })
    : null;
  const local = isLocalAccount(customer);
  /* L'état du compte, en une ligne, comme la capture 9 : ce n'est pas un
   * slogan, c'est la conséquence des faits ci-dessous. Un compte sans double
   * facteur ni code de secours n'est pas « protégé », et l'entête ne doit pas
   * le prétendre. */
  const unprotected = !totp.enabledAt || recovery.remaining === 0;
  const lead = unprotected
    ? "Vos identifiants, votre double facteur et vos appareils. Un point reste ouvert ci-dessous — il est signalé, pas caché."
    : "Vos identifiants, votre double facteur et vos appareils. Les trois sont en place — et vous pouvez tout retirer d'ici.";

  return (
    <PortalPage
      /* Pas de surtitre « Compte et sécurité » : il surlignait une catégorie
       * juste au-dessus d'un titre qui la dit déjà mieux. Le premier jet
       * avait corrigé `safety/page.tsx` (« Avis de rappel ») au lieu d'ici —
       * c'est bien CETTE page que la consigne visait, et c'est ici que le
       * surtitre était encore rendu. */
      title="Sécurité et accès"
      lead={lead}
    >
      <div className="space-y-6">
        <Feedback erreur={params.erreur} ok={params.ok} />

        {/* L'état du compte en une bande (capture 9). Il se déduit des faits
          * plus bas : le double facteur est-il actif, reste-t-il des codes de
          * secours, l'adresse est-elle confirmée. Rien n'est écrit à la main. */}
        <ul className="flex flex-wrap gap-2" aria-label="État de la sécurité du compte">
          <li>
            <PortalStatus tone={unprotected ? "warning" : "success"}>
              {unprotected ? "Compte à compléter" : "Compte protégé"}
            </PortalStatus>
          </li>
          <li>
            <PortalStatus tone={customer.emailVerifiedAt ? "success" : "warning"}>
              {customer.emailVerifiedAt ? "Adresse vérifiée" : "Adresse non vérifiée"}
            </PortalStatus>
          </li>
          <li>
            <PortalStatus tone={totp.enabledAt ? "success" : "outline"}>
              {totp.enabledAt ? "Double facteur actif" : "Double facteur inactif"}
            </PortalStatus>
          </li>
          <li>
            <PortalStatus tone={recovery.remaining > 0 ? "success" : "warning"}>
              {recovery.remaining > 0 ? `${recovery.remaining} code(s) de secours` : "Aucun code de secours"}
            </PortalStatus>
          </li>
        </ul>

        {params.token ? (
          <form action={confirmEmailChangeAction}>
            <input type="hidden" name="token" value={params.token} />
            <Callout tone="info" title="Confirmer la nouvelle adresse" action={<Button type="submit" variant="primary" size="sm">Confirmer</Button>}>
              <p>Le changement ne s'applique qu'après cette confirmation, reçue sur la nouvelle adresse.</p>
            </Callout>
          </form>
        ) : null}

        <Block title="Identité" description="Ce que nous savons de vous, et depuis quand.">
          <DataList dense>
            <DataRow label="Nom" value={`${customer.firstName} ${customer.lastName}`} />
            <DataRow label="Adresse e-mail" value={customer.email} hint={customer.emailVerifiedAt ? `Confirmée le ${shortDate(customer.emailVerifiedAt)}` : "Non confirmée"} />
            <DataRow label="Téléphone" value={customer.phone} />
            <DataRow label="Compte créé le" value={shortDate(customer.createdAt)} />
            {/* « COMPTE LOCAL (MOT DE PASSE) » décrivait notre implémentation, pas
              * ce que la personne vit. Ce qu'elle vit : elle se connecte avec un
              * mot de passe, ou par un fournisseur externe. */}
            <DataRow
              label="Comment vous vous connectez"
              value={local ? <PortalStatus tone="outline">Mot de passe de votre compte</PortalStatus> : <PortalStatus tone="info">Fournisseur externe</PortalStatus>}
              hint={local ? "Vous pouvez changer ce mot de passe ci-dessous, sans perdre vos commandes." : undefined}
            />
          </DataList>
          <div className="mt-3">
            <PortalLink href="/account/preferences" variant="quiet">
              Modifier mes coordonnées et mes préférences
            </PortalLink>
          </div>
        </Block>

        <Block title="Mot de passe" description={local ? "Douze caractères au minimum. Aucune expiration ne vous sera imposée : un mot de passe long et unique vaut mieux qu'une rotation forcée." : undefined}>
          {local ? (
            <form action={changePasswordAction} className="space-y-4">
              <FieldShell id="current" label="Mot de passe actuel" required>
                <Input id="current" name="current" type="password" autoComplete="current-password" required />
              </FieldShell>
              <div className="grid gap-4 sm:grid-cols-2">
                <FieldShell id="next" label="Nouveau mot de passe" required hint={`${MIN_LENGTH} caractères minimum.`}>
                  <Input id="next" name="next" type="password" autoComplete="new-password" required minLength={MIN_LENGTH} />
                </FieldShell>
                <FieldShell id="confirm" label="Confirmer" required>
                  <Input id="confirm" name="confirm" type="password" autoComplete="new-password" required />
                </FieldShell>
              </div>
              <Button type="submit" variant="primary">
                Changer mon mot de passe
              </Button>
              <LegalNote spec="F-14">
                Un changement de mot de passe ne ferme pas les autres sessions : vous pouvez les fermer ci-dessous, et c'est
                recommandé si vous n'êtes pas à l'origine du changement.
              </LegalNote>
            </form>
          ) : (
            <ActionNote
              reason="Ce compte se connecte par un fournisseur externe : il n'a pas de mot de passe chez nous."
              nextStep="Le mot de passe se modifie chez ce fournisseur, qui en est responsable."
            />
          )}
        </Block>

        <Block
          title="Changer d'adresse e-mail"
          description="Le changement se confirme depuis la nouvelle adresse : c'est ce qui empêche un détournement silencieux du compte."
        >
          <div>
          <form action={requestEmailChangeAction} className="space-y-4">
            <FieldShell id="newEmail" label="Nouvelle adresse" required>
              <Input id="newEmail" name="newEmail" type="email" required autoComplete="email" />
            </FieldShell>
            <FieldShell id="passwordEmail" label="Mot de passe actuel" required hint="Réauthentification obligatoire pour cette opération.">
              <Input id="passwordEmail" name="password" type="password" autoComplete="current-password" required />
            </FieldShell>
            <Button type="submit" variant="secondary">
              Demander le changement
            </Button>
            <LegalNote>
              Un avis part vers l'ancienne adresse en même temps qu'un lien vers la nouvelle : si vous n'êtes pas à l'origine de la
              demande, vous êtes prévenu immédiatement.
            </LegalNote>
          </form>
          </div>
        </Block>

        {/* ══ DOUBLE FACTEUR ═══════════════════════════════════════════════
         * La référence place la double authentification entre le mot de passe
         * et les appareils connectés — à sa place logique : ce sont les trois
         * serrures du même compte, de la plus faible à la plus forte.
         *
         * L'enrôlement se fait en deux temps, et l'écran le dit : on montre le
         * QR, on attend un premier code, rien n'est actif avant. Afficher
         * « activé » sur la simple génération d'un secret laisserait un compte
         * se croire protégé sans l'être. */}
        <Block
          title="Double facteur"
          description="Un code à six chiffres, redemandé à chaque connexion : un mot de passe volé ne suffit plus à entrer."
        >
          {totp.enabledAt ? (
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="flex items-start gap-3">
                <span aria-hidden="true" className="grid size-11 shrink-0 place-items-center rounded-md bg-[var(--color-zone-100)] text-sauge-800">
                  <ShieldCheck size={20} strokeWidth={1.6} />
                </span>
                <div className="min-w-0">
                  <p className="text-body font-semibold text-ardoise-900">Activé</p>
                  <p className="mt-0.5 text-small text-ardoise-600">
                    Depuis le {shortDate(totp.enabledAt)}. Un code est demandé à chaque connexion depuis un appareil inconnu.
                  </p>
                </div>
              </div>
              <PortalStatus tone="success">Compte protégé</PortalStatus>
            </div>
          ) : totp.uri && totpQr ? (
            <div className="grid gap-5 sm:grid-cols-[minmax(0,1fr)_auto]">
              <div className="min-w-0">
                <p className="flex items-center gap-2 text-body font-semibold text-ardoise-900">
                  <Smartphone size={17} strokeWidth={1.7} aria-hidden="true" />
                  Enrôlement en cours
                </p>
                <ol className="mt-2 space-y-1.5 text-small leading-relaxed text-ardoise-700">
                  <li>1. Ouvrez votre application d&apos;authentification (ou scannez le QR ci-contre).</li>
                  <li>2. Saisissez le code à six chiffres qu&apos;elle affiche.</li>
                  <li>3. Le double facteur ne sera actif qu&apos;après cette confirmation.</li>
                </ol>
                <form action={confirmTotpEnrolmentAction} className="mt-4 max-w-xs">
                  <FieldShell id="totp-code" label="Code à six chiffres" required hint="Le secret expire au bout de 15 minutes.">
                    <Input
                      id="totp-code"
                      name="code"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      pattern="[0-9 ]{6,7}"
                      maxLength={7}
                      required
                    />
                  </FieldShell>
                  <div className="mt-3 flex flex-wrap items-center gap-3">
                    <Button type="submit" variant="primary" size="sm">
                      Activer le double facteur
                    </Button>
                  </div>
                </form>
                <form action={cancelTotpEnrolmentAction} className="mt-3">
                  <Button type="submit" variant="link" size="sm">
                    Annuler l&apos;enrôlement
                  </Button>
                </form>
                {/* La saisie manuelle existe pour qui ne peut pas scanner : le
                 * secret est groupé par quatre — une chaîne de 32 caractères
                 * sans repère se recopie en se trompant de ligne. */}
                <p className="mt-3 text-caption text-ardoise-600">
                  Saisie manuelle :{" "}
                  <code className="select-all break-all font-mono text-ardoise-800">
                    {(totp.uri.split("?secret=")[1]?.split("&")[0] ?? "").replace(/(.{4})(?=.)/g, "$1 ")}
                  </code>
                </p>
              </div>
              <div className="justify-self-start sm:justify-self-end">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={totpQr}
                  alt="QR code d'enrôlement du double facteur"
                  width={160}
                  height={160}
                  className="rounded-md border border-lin-200 bg-white p-2"
                />
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="flex items-start gap-3">
                <span aria-hidden="true" className="grid size-11 shrink-0 place-items-center rounded-md bg-[var(--color-zone-100)] text-ardoise-700">
                  <Smartphone size={20} strokeWidth={1.6} />
                </span>
                <div className="min-w-0">
                  <p className="text-body font-semibold text-ardoise-900">Désactivé</p>
                  <p className="mt-0.5 text-small leading-relaxed text-ardoise-600">
                    Une seule preuve suffit aujourd&apos;hui à entrer. Le double facteur ajoute la seconde — celle qui manque quand le
                    mot de passe a fuité ailleurs.
                  </p>
                </div>
              </div>
              <form action={startTotpEnrolmentAction}>
                <Button type="submit" variant="primary" size="sm">
                  Activer le double facteur
                </Button>
              </form>
            </div>
          )}
          <div className="mt-4">
            <LegalNote spec="F-14">Un code ne sert qu&apos;une fois. Les codes de secours se demandent au comptoir, sur présentation d&apos;une pièce.</LegalNote>
          </div>
        </Block>

        {/* ── Codes de récupération (capture 9) ────────────────────────────
          * Le double facteur a un défaut connu : téléphone perdu, compte fermé
          * à clé. Ces codes sont la sortie de secours, et ils ne s'affichent
          * qu'une fois — c'est ce qui en fait des secrets et non des rappels. */}
        <span id="codes-recuperation" />
        <Block
          title="Codes de récupération"
          description="Huit codes à usage unique, à conserver hors de votre téléphone. Ils remplacent le code à six chiffres le jour où vous n'avez plus l'application."
        >
          {freshCodes.length > 0 ? (
            <div className="rounded-md border border-sauge-600/40 bg-sauge-50 p-4">
              <p className="text-body font-semibold text-ardoise-900">Vos codes — ils ne seront plus affichés</p>
              <p className="mt-1 text-small leading-relaxed text-ardoise-700">
                Notez-les maintenant, ou imprimez cette page. Chaque code ne fonctionne qu&apos;une fois.
              </p>
              <ul className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                {freshCodes.map((code) => (
                  <li
                    key={code}
                    className="rounded-xs border border-lin-300 bg-white px-3 py-2 text-center font-semibold tabular-nums tracking-[0.06em] text-ardoise-900"
                  >
                    {code}
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-small leading-relaxed text-ardoise-700">
                {recovery.remaining > 0
                  ? `${recovery.remaining} code(s) encore utilisable(s) sur ${recovery.total}, générés le ${shortDate(recovery.createdAt!)}.`
                  : "Aucun code actif. Sans eux, un téléphone perdu vous laisse dehors : générez-les avant d'en avoir besoin."}
              </p>
              <form action={generateRecoveryCodesAction}>
                <Button type="submit" variant={recovery.remaining > 0 ? "secondary" : "primary"} size="sm">
                  {recovery.remaining > 0 ? "Régénérer les codes" : "Générer les codes de récupération"}
                </Button>
              </form>
            </div>
          )}
          <p className="mt-3 text-caption leading-relaxed text-ardoise-600">
            Générer de nouveaux codes annule les précédents : un code noté il y a six mois ne restera pas une clé oubliée.
          </p>
        </Block>

        <Block
          title="Appareils connectés"
          description="Les sessions actives de votre compte. Deux lignes « Ordinateur · Chrome » ne se distinguaient pas : voici quand chacune a été ouverte et quand elle a servi pour la dernière fois."
        >
          <ul className="space-y-2.5">
            {sessions.map((session) => {
              const isCurrent = context?.session.id === session.id;
              return (
                <li
                  key={session.id}
                  className="rounded-md border border-lin-200 p-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
                    <div className="min-w-0">
                      <p className="flex flex-wrap items-center gap-2 text-body font-semibold text-ardoise-900">
                        {session.device}
                        <PortalStatus tone={isCurrent ? "success" : "outline"}>{isCurrent ? "Cette session" : "Active"}</PortalStatus>
                      </p>
                      <p className="mt-1 text-small leading-relaxed text-ardoise-700">
                        Ouverte le {longDateTime(session.createdAt)}
                        <span className="px-1.5 text-ardoise-300" aria-hidden="true">
                          ·
                        </span>
                        Dernière activité {shortDateTime(session.lastSeenAt)}
                      </p>
                    </div>
                    {isCurrent ? (
                      <form action={signOutAction}>
                        <Button type="submit" variant="secondary" size="sm">
                          Me déconnecter
                        </Button>
                      </form>
                    ) : (
                      <form action={revokeOneSessionAction}>
                        <input type="hidden" name="sessionId" value={session.id} />
                        <Button type="submit" variant="destructive" size="sm">
                          Fermer cette session
                        </Button>
                      </form>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
          <form action={revokeOtherSessionsAction} className="mt-4">
            <Button type="submit" variant="destructive" size="sm">
              Fermer toutes les autres sessions
            </Button>
          </form>
          <div className="mt-3">
            <LegalNote spec="F-14">
              Une session expire après deux heures d'inactivité, et dans tous les cas trente jours après son ouverture.
            </LegalNote>
          </div>
        </Block>

        {/* ── Données personnelles et gestion du compte (capture 9) ───────
          * Les trois gestes qui touchent au compte lui-même, réunis parce
          * qu'ils se contredisent : télécharger (tout garder), mettre en
          * pause (se taire), supprimer (partir). Séparés sur trois écrans,
          * on ne voyait pas qu'il existe un entre-deux entre « tout » et
          * « rien ». */}
        <Block
          title="Données personnelles et gestion du compte"
          description="Emportez ce qui vous appartient, mettez le compte en pause, ou demandez sa suppression — avec ce que chacun laisse derrière."
        >
          <ul>
            <li className="flex flex-col items-start gap-3 border-b border-lin-200 py-3.5 first:pt-0 lg:flex-row lg:items-center lg:justify-between lg:gap-x-6">
              <div className="min-w-0 flex-1">
                <p className="text-body font-semibold text-ardoise-900">Télécharger mes données personnelles</p>
                <p className="mt-0.5 text-small leading-relaxed text-ardoise-600">
                  Un fichier JSON lisible par une machine et une synthèse en français. Il contient aussi ce qui est désagréable :
                  consentements retirés, réclamations, historique de connexions.
                </p>
              </div>
              <Link
                href="/account/privacy/export"
                className="inline-flex min-h-11 shrink-0 items-center rounded-pill border border-lin-300 px-4 text-small font-semibold text-ardoise-900 hover:border-lin-400"
                prefetch={false}
              >
                Télécharger mes données
              </Link>
            </li>
            <li className="flex flex-col items-start gap-3 border-b border-lin-200 py-3.5 lg:flex-row lg:items-center lg:justify-between lg:gap-x-6">
              <div className="min-w-0 flex-1">
                <p className="text-body font-semibold text-ardoise-900">Mettre le compte en pause</p>
                <p className="mt-0.5 text-small leading-relaxed text-ardoise-600">
                  Vous partez quelques mois ? Plus aucun message facultatif, la connexion se ferme. Rien n&apos;est supprimé, et la
                  pause se lève dès votre prochaine connexion.
                </p>
              </div>
              <form action={pauseAccountAction} className="shrink-0">
                <Button type="submit" variant="secondary" className="scroll-mb-2">
                  Mettre le compte en pause
                </Button>
              </form>
            </li>
            <li className="flex flex-col items-start gap-3 py-3.5 last:pb-0 lg:flex-row lg:items-center lg:justify-between lg:gap-x-6">
              <div className="min-w-0 flex-1">
                <p className="text-body font-semibold text-ardoise-900">Supprimer mon compte</p>
                <p className="mt-0.5 text-small leading-relaxed text-ardoise-600">
                  La suppression est un droit, pas une faveur. Elle se demande dans « Vie privée », avec son calendrier, ses limites
                  légales, et l&apos;inventaire de ce qui reste en suspens.
                </p>
              </div>
              <PortalLink href="/account/privacy" variant="quiet">
                Vie privée
              </PortalLink>
            </li>
          </ul>
        </Block>

        <div className="text-small text-ardoise-600">
          <Link href="/account" className="inline-flex min-h-11 items-center underline decoration-laiton-500 underline-offset-4">
            Retour à la vue d'ensemble
          </Link>
        </div>
      </div>
    </PortalPage>
  );
}
