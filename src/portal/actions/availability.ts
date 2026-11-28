"use server";

/** Lecture publique et groupée des états par boutique pour les vues catalogue. */
import { availabilityForProducts } from "@/portal/services/availability";

const MAX_BATCH = 120;
const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export async function productAvailabilityAction(input: unknown) {
  if (!Array.isArray(input)) return {};
  const slugs = [...new Set(
    input
      .filter((value): value is string => typeof value === "string")
      .map((slug) => slug.trim())
      .filter((slug) => slug.length <= 120 && SLUG_PATTERN.test(slug)),
  )];
  if (slugs.length === 0 || slugs.length > MAX_BATCH) return {};
  return availabilityForProducts(slugs);
}
