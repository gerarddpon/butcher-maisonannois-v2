"use client";

import * as React from "react";
import { Check } from "lucide-react";
import { deleteReviewAction, submitReviewAction, updateReviewAction } from "@/portal/actions/reviews";
import type { PublishedReviewView, ReviewableItem } from "@/portal/services/reviews";
import { ProductRow, Stars, Tabs } from "@/portal/ui/pieces";
import { REVIEW_POINTS, REVIEW_TAGS, type ReviewTag } from "@/portal/services/reviews-tags";
import { StatusPill, shortDate } from "@/portal/ui/kit";
import { Button } from "@/shared/ui/button";
import { Dialog } from "@/shared/ui/dialog";
import { FieldShell, Input, Textarea } from "@/shared/ui/field";

/* Les libellés de note vivent côté service ; un composant client ne peut pas
 * importer un module qui ouvre `node:crypto`. Ce sont des chaînes d'affichage,
 * pas une règle : les recopier ici est sans risque, et le test de parité plus
 * bas vérifie qu'elles ne divergent pas. */
const RATING_LABELS: Record<number, string> = {
  1: "Très décevant",
  2: "Décevant",
  3: "Correct",
  4: "Très bien",
  5: "Excellent",
};

/* ══════════════════════════════════════════════════════════════════════════
 * « MES AVIS » — LA PAGE TELLE QUE LA RÉFÉRENCE LA COMPOSE
 * ════════════════════════════════════════════════════════════════════════
 * Avant : un formulaire de quatre listes déroulantes posé en haut de page,
 * puis une liste. Le client devait choisir son produit dans un `<select>`
 * où les noms de produits et les numéros de commande étaient concaténés —
 * c'est-à-dire choisir à l'aveugle parmi des chaînes qui se ressemblent.
 *
 * Maintenant, l'écran suit la référence :
 *
 *   1. **Les articles à évaluer sont des CARTES**, une par produit, avec la
 *      photo, la commande, la date de remise et cinq étoiles cliquables.
 *      On ne choisit plus un produit dans une liste : on clique sur celui
 *      qu'on veut noter, et le formulaire s'ouvre dans un tiroir latéral.
 *   2. **Deux onglets** — « À évaluer » et « Avis publiés » — parce que ce
 *      sont deux états d'une même chose, pas deux pages.
 *   3. **Le formulaire reste**, mais il n'apparaît que lorsqu'on en a un
 *      besoin, et il est déjà rempli du produit choisi. Le numéro de
 *      commande n'est plus une question posée au client : il est porté par
 *      la carte, puisque le service l'a déjà résolu.
 *
 * Ce qui n'a pas changé : la validation, les règles, les chaînes produit,
 * et le fait qu'un avis exige un achat remis. On a changé la prise, pas la
 * prise de décision.
 * ──────────────────────────────────────────────────────────────────────── */

export function ReviewComposer({
  items,
  preselected,
  published,
  firstName,
  lastName,
}: {
  items: ReviewableItem[];
  preselected?: string;
  published: PublishedReviewView[];
  /** Prénom et nom servent à composer le nom d'emprunt d'un avis anonyme. */
  firstName: string;
  lastName: string;
}) {
  const deepLinkedItem = preselected ? items.find((item) => item.slug === preselected) ?? null : null;
  const [tab, setTab] = React.useState<"todo" | "done">(items.length > 0 ? "todo" : "done");
  /* Aucune carte ne s'ouvre d'office. La référence montre les cinq articles
   * d'un coup — c'est en les voyant qu'on choisit lequel noter. Ouvrir le
   * premier formulaire repoussait les quatre autres sous la ligne de flottaison,
   * c'est-à-dire rétablissait le problème qu'on venait de corriger.
   *
   * Seule exception : un lien profond `?produit=slug` venu d'une fiche produit
   * — là, le client a déjà choisi. */
  const [openKey, setOpenKey] = React.useState<string | null>(
    deepLinkedItem ? `${deepLinkedItem.orderRef}:${deepLinkedItem.slug}` : null,
  );
  const [rating, setRating] = React.useState(0);
  /* Critères et anonymat : remis à zéro à chaque ouverture, comme la note.
   * Un formulaire rouvert doit repartir vide — sinon les cases cochées pour
   * un produit s'appliqueraient silencieusement au suivant. */
  const [tags, setTags] = React.useState<ReviewTag[]>([]);
  const [anonymous, setAnonymous] = React.useState(false);

  /* « Marie D. » — prénom entier, initiale du nom. C'est la forme de la
   * capture 6.3 : assez pour se reconnaître dans son propre avis, trop peu
   * pour identifier quelqu'un d'autre. */
  const anonymousName = `${firstName} ${lastName.charAt(0).toUpperCase()}.`;

  const openItem = items.find((i) => `${i.orderRef}:${i.slug}` === openKey) ?? null;

  /* ── Les deux gestes sur un avis publié ────────────────────────────────
   * Un état chacun, et un seul dialogue monté à la fois : `editing` porte
   * l'avis en cours de modification, `deleting` celui qu'on s'apprête à
   * retirer. Le formulaire de modification réutilise les mêmes champs que la
   * création — note, titre, texte, critères, anonymat — et les préremplit,
   * parce qu'une modification part de ce qui a été écrit, pas d'une page
   * blanche. */
  const [editing, setEditing] = React.useState<PublishedReviewView | null>(null);
  const [deleting, setDeleting] = React.useState<PublishedReviewView | null>(null);
  const [editRating, setEditRating] = React.useState(0);
  const [editTags, setEditTags] = React.useState<ReviewTag[]>([]);
  const [editAnonymous, setEditAnonymous] = React.useState(false);

  const openEdit = (review: PublishedReviewView) => {
    setEditing(review);
    setEditRating(review.rating);
    setEditTags(review.tags ?? []);
    setEditAnonymous(review.anonymous === true);
  };

  return (
    <div className="space-y-4">
      <Tabs
        label="État des avis"
        value={tab}
        onChange={(id) => setTab(id as "todo" | "done")}
        tabs={[
          { id: "todo", label: "À évaluer", count: items.length },
          { id: "done", label: "Avis publiés", count: published.length },
        ]}
      />

      {tab === "todo" ? (
        <div id="panel-todo" role="tabpanel" aria-labelledby="tab-todo" className="space-y-3">
          {items.length === 0 ? (
            <p className="text-small leading-relaxed text-ardoise-700">
              Aucun produit en attente d&apos;avis. Les articles apparaissent ici après le retrait ou la livraison — c&apos;est la
              condition pour qu&apos;un avis soit vérifié.
            </p>
          ) : (
            items.map((item) => {
              const key = `${item.orderRef}:${item.slug}`;
              const isOpen = key === openKey;
              return (
                <div
                  key={key}
                  /* Crochets de test stables : les suites n'ont pas à deviner
                   * une carte par son texte. */
                  data-review-card=""
                  data-review-slug={item.slug}
                  data-review-order={item.orderRef}
                  className="rounded-lg border border-lin-200 bg-white p-4 sm:p-5"
                >
                  <ProductRow
                    image={item.image}
                    title={item.productName}
                    reference={
                      <>
                        {item.orderRef}
                        {item.collectedAt ? ` · Retirée le ${shortDate(item.collectedAt)}` : null}
                        {item.weightLabel ? ` · ${item.weightLabel}` : null}
                      </>
                    }
                    note={<Stars value={0} label={`Note pour ${item.productName}`} />}
                  />
                  <div className="mt-3 sm:pl-[80px]">
                    <Button
                      type="button"
                      variant="primary"
                      size="sm"
                      data-review-open=""
                      aria-haspopup="dialog"
                      aria-expanded={isOpen}
                      onClick={() => {
                        setOpenKey(key);
                        setRating(0);
                        setTags([]);
                        setAnonymous(false);
                      }}
                    >
                      Évaluer ce produit
                    </Button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      ) : (
        <div id="panel-done" role="tabpanel" aria-labelledby="tab-done" className="space-y-3">
          {published.length === 0 ? (
            <p className="text-small leading-relaxed text-ardoise-700">
              Aucun avis n&apos;est publié pour le moment. Un avis en attente ou non publié reste visible dans « Vos avis déposés ».
            </p>
          ) : (
            published.map((review) => (
              <div
                key={review.id}
                data-published-review=""
                data-review-slug={review.slug}
                data-review-order={review.orderRef}
                className="rounded-lg border border-lin-200 bg-white p-4 sm:p-5"
              >
                <ProductRow
                  image={review.image}
                  title={review.productName}
                  reference={
                    <>
                      {review.orderRef}
                      {review.collectedAt ? ` · Retirée le ${shortDate(review.collectedAt)}` : null}
                      {review.anonymous ? " · Publié sous anonymat" : null}
                    </>
                  }
                  note={
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <Stars value={review.rating} size={16} />
                      {review.title ? (
                        <strong className="text-small font-semibold text-ardoise-900">« {review.title} »</strong>
                      ) : null}
                    </div>
                  }
                  aside={
                    <StatusPill
                      label={review.status === "published" ? "Publié" : review.status === "pending" ? "En relecture" : "Non publié"}
                      tone={review.status === "published" ? "success" : review.status === "pending" ? "info" : "slate"}
                    />
                  }
                />
                <p className="mt-2 text-small leading-relaxed text-ardoise-700 sm:pl-[80px]">{review.body}</p>
                {/* Ce que le client a coché se relit : c'est la partie qui dit
                  * *pourquoi*, et qui rend l'avis actionnable côté atelier. */}
                {review.tags && review.tags.length > 0 ? (
                  <ul className="mt-2 flex flex-wrap gap-1.5 sm:pl-[80px]">
                    {review.tags.map((id) => (
                      <li
                        key={id}
                        className="rounded-full border border-lin-300 bg-lin-50 px-2 py-0.5 text-tiny text-ardoise-800"
                      >
                        {REVIEW_TAGS.find((tag) => tag.id === id)?.label ?? id}
                      </li>
                    ))}
                  </ul>
                ) : null}
                {review.anonymous ? (
                  <p className="mt-1 text-tiny text-ardoise-700 sm:pl-[80px]">Publié sous anonymat.</p>
                ) : null}
                {review.rejectionReason ? (
                  <p className="mt-1 text-small text-ardoise-700 sm:pl-[80px]">Motif du refus : {review.rejectionReason}</p>
                ) : null}

                {/* La réponse de l'atelier, quand elle existe. Elle est datée et
                  * attribuée : un client doit pouvoir dire de quand et de qui
                  * elle vient, comme dans la référence 6.2. */}
                {review.staffReply ? (
                  <div className="mt-3 rounded-md border-l-2 border-bordeaux-700 bg-lin-50 px-3 py-2 sm:ml-[80px]" data-staff-reply="">
                    <p className="text-small font-semibold text-ardoise-900">
                      Réponse de l&apos;Atelier · {shortDate(review.staffReply.at)}
                    </p>
                    <p className="mt-0.5 text-small leading-relaxed text-ardoise-800">« {review.staffReply.body} »</p>
                  </div>
                ) : null}

                {/* Modifier / supprimer : les deux gestes que la référence
                  * montre en clair sous chaque avis publié. Ils ouvrent des
                  * dialogues, jamais une suppression au premier clic. */}
                <div className="mt-3 flex flex-wrap items-center gap-2 sm:pl-[80px]">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    data-review-edit=""
                    aria-haspopup="dialog"
                    onClick={() => openEdit(review)}
                  >
                    Modifier mon avis
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    data-review-delete=""
                    aria-haspopup="dialog"
                    onClick={() => setDeleting(review)}
                  >
                    Supprimer
                  </Button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      <Dialog
        open={Boolean(openItem)}
        onClose={() => setOpenKey(null)}
        title={openItem ? `Votre avis sur ${openItem.productName}` : "Votre avis"}
        side="right"
      >
        {openItem ? (
          <form action={submitReviewAction} className="space-y-4">
            <input type="hidden" name="slug" value={openItem.slug} />
            <input type="hidden" name="orderRef" value={openItem.orderRef} />
            <p className="text-small text-ardoise-700">
              {openItem.orderRef}
              {openItem.collectedAt ? ` · Retirée le ${shortDate(openItem.collectedAt)}` : null}
              {openItem.weightLabel ? ` · ${openItem.weightLabel}` : null}
            </p>

            <div className="rounded-md border border-lin-200 bg-white p-3">
              <Stars
                value={rating}
                onChange={setRating}
                label={`Note pour ${openItem.productName}`}
                name="rating"
              />
              {rating === 0 ? (
                <p className="mt-2 text-small text-ardoise-700">
                  Choisissez une note : c&apos;est elle qui compte pour les autres clients.
                </p>
              ) : (
                <p className="mt-2 text-small text-ardoise-700">
                  Vous avez mis <strong className="font-semibold text-ardoise-900">{rating}/5</strong> — {RATING_LABELS[rating]}
                </p>
              )}
            </div>

            <fieldset>
              <legend className="text-small font-medium text-ardoise-900">
                Qu&apos;est-ce qui a compté pour vous ? <span className="font-normal text-ardoise-700">(facultatif)</span>
              </legend>
              <div className="mt-2 flex flex-wrap gap-2">
                {REVIEW_TAGS.map((tag) => {
                  const on = tags.includes(tag.id);
                  return (
                    <label
                      key={tag.id}
                      className={[
                        "inline-flex cursor-pointer items-center gap-2 rounded-full border px-3 py-1.5 text-small transition-colors",
                        on
                          ? "border-bordeaux-700 bg-bordeaux-50 text-bordeaux-800"
                          : "border-lin-300 bg-white text-ardoise-800 hover:border-lin-400",
                      ].join(" ")}
                    >
                      <input
                        type="checkbox"
                        name="tags"
                        value={tag.id}
                        checked={on}
                        onChange={() => setTags((prev) => toggleTag(prev, tag.id))}
                        className="h-3.5 w-3.5 accent-bordeaux-700"
                      />
                      {tag.label}
                    </label>
                  );
                })}
              </div>
            </fieldset>

            <FieldShell id={`title-${openItem.orderRef}-${openItem.slug}`} label="Titre (facultatif)" hint="90 caractères au maximum.">
              <Input id={`title-${openItem.orderRef}-${openItem.slug}`} name="title" maxLength={90} />
            </FieldShell>
            <FieldShell
              id={`body-${openItem.orderRef}-${openItem.slug}`}
              label="Votre avis"
              required
              hint="20 caractères minimum, 1500 maximum. Ce que vous avez cuisiné, la cuisson, la texture : c&apos;est ce qui aide."
            >
              <Textarea
                id={`body-${openItem.orderRef}-${openItem.slug}`}
                name="body"
                rows={5}
                minLength={20}
                maxLength={1500}
                required
              />
            </FieldShell>

            <label className="flex items-start gap-3 rounded-md border border-lin-200 bg-lin-50/60 p-3">
              <input
                type="checkbox"
                name="anonymous"
                value="true"
                checked={anonymous}
                onChange={(event) => setAnonymous(event.target.checked)}
                className="mt-0.5 h-4 w-4 accent-bordeaux-700"
              />
              <span className="text-small leading-relaxed text-ardoise-800">
                <strong className="font-semibold text-ardoise-900">Garder l&apos;anonymat</strong>
                <span className="block text-ardoise-700">
                  Votre avis sera publié sous « {anonymousName} » au lieu de votre nom complet. La commande reste vérifiée,
                  l&apos;atelier voit toujours de quelle découpe il s&apos;agit.
                </span>
              </span>
            </label>

            <div className="flex flex-wrap items-center gap-3">
              <Button type="submit" variant="primary" disabled={rating === 0}>
                Envoyer pour relecture
              </Button>
              <Button type="button" variant="ghost" size="sm" onClick={() => setOpenKey(null)}>
                Annuler
              </Button>
              <span className="text-small text-ardoise-700">
                {REVIEW_POINTS} points si l&apos;avis vérifié est publié; la note ne change pas le montant.
              </span>
            </div>
          </form>
        ) : null}
      </Dialog>

      {/* ── Modifier un avis publié ────────────────────────────────────────
        * Même formulaire que la création, prérempli. Le texte d'avertissement
        * est explicite : une modification repasse l'avis en relecture et
        * retire le crédit. Le client doit le lire AVANT d'envoyer, pas le
        * découvrir sur sa cagnotte. */}
      <Dialog
        open={Boolean(editing)}
        onClose={() => setEditing(null)}
        title={editing ? `Modifier votre avis sur ${editing.productName}` : "Modifier votre avis"}
        side="right"
      >
        {editing ? (
          <form action={updateReviewAction} className="space-y-4">
            <input type="hidden" name="reviewId" value={editing.id} />
            <input type="hidden" name="anonymous" value={editAnonymous ? "true" : "false"} />
            <p className="text-small text-ardoise-700">
              {editing.orderRef}
              {editing.collectedAt ? ` · Retirée le ${shortDate(editing.collectedAt)}` : null}
            </p>

            <div className="rounded-md border border-lin-200 bg-white p-3">
              <Stars
                value={editRating}
                onChange={setEditRating}
                label={`Note pour ${editing.productName}`}
                name="rating"
              />
              <p className="mt-2 text-small text-ardoise-700">
                {editRating === 0
                  ? "Choisissez une note : c'est elle qui compte pour les autres clients."
                  : `Vous avez mis ${editRating}/5 — ${RATING_LABELS[editRating]}`}
              </p>
            </div>

            <FieldShell id="edit-title" label="Titre (facultatif)">
              <Input id="edit-title" name="title" defaultValue={editing.title} maxLength={90} />
            </FieldShell>

            <FieldShell id="edit-body" label="Votre avis" required>
              <Textarea
                id="edit-body"
                name="body"
                rows={5}
                minLength={20}
                maxLength={1500}
                defaultValue={editing.body}
                className="portal-conversation"
              />
            </FieldShell>

            <fieldset>
              <legend className="text-small font-medium text-ardoise-900">
                Qu&apos;est-ce qui a compté pour vous ? <span className="font-normal text-ardoise-700">(facultatif)</span>
              </legend>
              <div className="mt-2 flex flex-wrap gap-2">
                {REVIEW_TAGS.map((tag) => {
                  const on = editTags.includes(tag.id);
                  return (
                    <label
                      key={tag.id}
                      className={`inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-full border px-3 text-small transition-colors focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-bordeaux-700 ${
                        on ? "border-bordeaux-700 bg-bordeaux-50 text-bordeaux-900" : "border-lin-300 bg-white text-ardoise-800 hover:border-ardoise-400"
                      }`}
                    >
                      <input
                        type="checkbox"
                        name="tags"
                        value={tag.id}
                        checked={on}
                        onChange={() => setEditTags((prev) => toggleTag(prev, tag.id))}
                        className="sr-only"
                      />
                      {on ? <Check size={12} strokeWidth={3} aria-hidden="true" /> : null}
                      {tag.label}
                    </label>
                  );
                })}
              </div>
            </fieldset>

            <label className="flex cursor-pointer items-start gap-3 rounded-md border border-lin-200 bg-white p-3">
              <input
                type="checkbox"
                checked={editAnonymous}
                onChange={(event) => setEditAnonymous(event.target.checked)}
                className="mt-0.5 size-4 accent-bordeaux-700"
              />
              <span className="text-small text-ardoise-800">
                <strong className="font-semibold text-ardoise-900">Publier sous anonymat.</strong>{" "}
                Votre avis sera publié sous « {anonymousName} » au lieu de votre nom complet. La commande reste vérifiée.
              </span>
            </label>

            {/* L'avertissement n'est pas décoratif : il annonce les deux
              * conséquences que le client ne devinerait pas. */}
            <p className="rounded-md bg-lin-100 px-3 py-2 text-small leading-relaxed text-ardoise-800" data-edit-warning="">
              Une modification repasse votre avis en relecture. S&apos;il était publié, il est retiré de la fiche produit
              jusqu&apos;à la nouvelle décision de l&apos;atelier, et le crédit de {REVIEW_POINTS} points est annulé.
            </p>

            <div className="flex flex-wrap items-center gap-3">
              <Button type="submit" variant="primary" disabled={editRating === 0}>
                Enregistrer et renvoyer en relecture
              </Button>
              <Button type="button" variant="ghost" size="sm" onClick={() => setEditing(null)}>
                Annuler
              </Button>
            </div>
          </form>
        ) : null}
      </Dialog>

      {/* ── Supprimer un avis ──────────────────────────────────────────────
        * Un dialogue de confirmation, pas un second clic sur le bouton : la
        * suppression d'un avis publié emporte le crédit et la réponse
        * d'atelier. Le bouton destructeur reste désactivé tant que la case
        * n'est pas cochée, comme la suppression de compte. */}
      <Dialog
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        title="Supprimer votre avis"
        side="right"
      >
        {deleting ? (
          <form action={deleteReviewAction} className="space-y-4">
            <input type="hidden" name="reviewId" value={deleting.id} />
            <p className="text-small leading-relaxed text-ardoise-800">
              L&apos;avis sur <strong className="font-semibold text-ardoise-900">{deleting.productName}</strong> (
              {deleting.orderRef}) sera supprimé définitivement. Il disparaîtra de la fiche produit et de votre historique.
            </p>
            <ul className="list-disc space-y-1 pl-4 text-small leading-relaxed text-ardoise-800">
              <li>Le crédit de {REVIEW_POINTS} points ouvert par sa publication est annulé.</li>
              <li>La réponse de l&apos;atelier, si elle existe, est perdue avec lui.</li>
              <li>Le dépôt reste possible : vous pourrez écrire un nouvel avis sur ce produit.</li>
            </ul>
            <DeleteConfirm />
          </form>
        ) : null}
      </Dialog>
    </div>
  );
}

/* Bascule un critère sans muter le tableau d'état : un `splice` sur l'état
 * ne déclencherait pas de rendu. */
function toggleTag(prev: ReviewTag[], id: ReviewTag): ReviewTag[] {
  return prev.includes(id) ? prev.filter((tag) => tag !== id) : [...prev, id];
}

/**
 * « J'ai compris » — le bouton destructeur ne s'active qu'après la case.
 *
 * La règle existait déjà pour la suppression de compte (`privacy/delete-account.tsx`) ;
 * la recopier ici, plutôt que de la réinventer, garde un seul comportement de
 * confirmation destructive dans tout le portail.
 */
function DeleteConfirm() {
  const [acknowledged, setAcknowledged] = React.useState(false);
  return (
    <>
      <label className="flex cursor-pointer items-start gap-3 rounded-md border border-lin-300 bg-lin-50 p-3">
        <input
          type="checkbox"
          checked={acknowledged}
          onChange={(event) => setAcknowledged(event.target.checked)}
          className="mt-0.5 size-4 accent-bordeaux-700"
        />
        <span className="text-small text-ardoise-800">
          J&apos;ai compris que cet avis et le crédit associé sont supprimés définitivement.
        </span>
      </label>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" variant="destructive" disabled={!acknowledged}>
          Supprimer définitivement
        </Button>
        <span className="text-small text-ardoise-700">Le bouton reste inactif tant que la case n&apos;est pas cochée.</span>
      </div>
    </>
  );
}
