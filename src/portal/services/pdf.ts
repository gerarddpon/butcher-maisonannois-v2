/**
 * Un PDF minimal, sans dépendance.
 *
 * L'attestation de consentement est un document qu'on imprime ou qu'on
 * transmet : elle doit être un vrai PDF, pas une page HTML renommée. La
 * librairie de rendu coûterait plusieurs mégaoctets pour deux pages de texte ;
 * un PDF écrit à la main tient en une centaine de lignes et ne bouge pas
 * quand une dépendance change.
 *
 * Ce qu'on sait faire : des pages A4, du texte en Helvetica, des filets. Ce
 * qu'on ne sait pas faire : images, tableaux, césure. L'attestation n'en a pas
 * besoin.
 */

const PAGE_WIDTH = 595.28; // A4, en points PostScript
const PAGE_HEIGHT = 841.89;
const MARGIN = 56;

/** Les accents du latin-1 passent tels quels en WinAnsiEncoding. */
const escapeText = (value: string): string =>
  value
    .replace(/\\/g, "\\\\")
    .replace(/\(/g, "\\(")
    .replace(/\)/g, "\\)")
    /* Les caractères hors latin-1 (tirets cadratins, guillemets français)
     * sortent en approximation ASCII : mieux vaut un texte lisible qu'un
     * octet invalide qui casse l'affichage du document. */
    /* WinAnsi place le tiret cadratin en 0x97 : on l'écrit en octet,
     * sinon le titre perd son tiret et devient une phrase bancale. */
    .replace(/\u2014/g, "\x97")
    .replace(/\u2018\u2019/g, "'")
    .replace(/\u201C\u201D/g, '"')
    .replace(/\u2013/g, "-")
    .replace(/\u2026/g, "...")
    // WinAnsiEncoding place le signe euro en 0x80, et non au point Unicode
    // U+20AC tronqué en latin-1. Les espaces fines insécables Intl deviennent
    // des espaces ordinaires compatibles avec la police PDF standard.
    .replace(/\u20AC/g, "\x80")
    .replace(/[\u00A0\u202F]/g, " ");

/** Découpe une ligne trop longue, sur les espaces, sans couper un mot. */
function wrap(text: string, maxChars: number): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    if (current.length === 0) current = word;
    else if (current.length + 1 + word.length <= maxChars) current += ` ${word}`;
    else {
      lines.push(current);
      current = word;
    }
  }
  if (current.length > 0) lines.push(current);
  return lines.length > 0 ? lines : [""];
}

export type PdfBlock =
  | { kind: "title"; text: string }
  | { kind: "heading"; text: string }
  | { kind: "text"; text: string }
  | { kind: "small"; text: string }
  | { kind: "rule" }
  | { kind: "space"; height?: number };

/**
 * Rend les blocs en un PDF d'une ou plusieurs pages. Le contenu est ainsi
 * décrit en données : la page qui l'appelle décide du texte, pas de la mise
 * en page.
 */
export function renderPdf(blocks: PdfBlock[], footer?: string): Uint8Array<ArrayBuffer> {
  type Line = { text: string; size: number; bold: boolean; gap: number };
  const pages: Line[][] = [];
  let current: Line[] = [];
  let y = PAGE_HEIGHT - MARGIN;

  const push = (line: Line) => {
    const height = line.size * 1.45 + line.gap;
    /* On réserve la place du pied de page : une attestation qui finit par une
     * ligne seule en haut de page ne se lit pas. */
    if (y - height < MARGIN + 30) {
      pages.push(current);
      current = [];
      y = PAGE_HEIGHT - MARGIN;
    }
    current.push(line);
    y -= height;
  };

  for (const block of blocks) {
    if (block.kind === "rule") {
      push({ text: "__RULE__", size: 8, bold: false, gap: 6 });
      continue;
    }
    if (block.kind === "space") {
      push({ text: "", size: block.height ?? 10, bold: false, gap: 0 });
      continue;
    }
    const size = block.kind === "title" ? 20 : block.kind === "heading" ? 12 : block.kind === "small" ? 8.5 : 10;
    const bold = block.kind === "title" || block.kind === "heading";
    const chars = Math.floor((PAGE_WIDTH - MARGIN * 2) / (size * (bold ? 0.56 : 0.5)));
    for (const line of wrap(block.text, chars)) {
      push({ text: line, size, bold, gap: block.kind === "title" ? 6 : 3 });
    }
    if (block.kind === "title" || block.kind === "heading") push({ text: "", size: 2, bold: false, gap: 4 });
  }
  if (current.length > 0) pages.push(current);
  if (pages.length === 0) pages.push([]);

  /* ── Assemblage ────────────────────────────────────────────────────────────
   * Objets numérotés d'abord, table des renvois ensuite : le format exige que
   * `xref` donne l'octet exact de chaque objet, donc on construit le corps en
   * mémoire avant de connaître les décalages. */
  const objects: string[] = [];
  const pageCount = pages.length;
  const fontRegularId = 3 + pageCount * 2;
  const fontBoldId = fontRegularId + 1;

  pages.forEach((lines, index) => {
    const pageId = 3 + index * 2;
    const contentId = pageId + 1;
    const body: string[] = [];
    let cursor = PAGE_HEIGHT - MARGIN;
    for (const line of lines) {
      const height = line.size * 1.45 + line.gap;
      if (line.text === "__RULE__") {
        body.push(`0.75 w 0.72 0.68 0.62 RG ${MARGIN} ${cursor.toFixed(2)} m ${(PAGE_WIDTH - MARGIN).toFixed(2)} ${cursor.toFixed(2)} l S`);
      } else if (line.text.length > 0) {
        body.push(
          `BT /${line.bold ? "F2" : "F1"} ${line.size.toFixed(2)} Tf 0.10 0.09 0.08 rg ${MARGIN} ${(cursor - line.size).toFixed(2)} Td (${escapeText(line.text)}) Tj ET`,
        );
      }
      cursor -= height;
    }
    if (footer) {
      body.push(
        `BT /F1 7.5 Tf 0.42 0.40 0.38 rg ${MARGIN} ${MARGIN - 18} Td (${escapeText(footer)}) Tj ET`,
      );
      body.push(`BT /F1 7.5 Tf 0.42 0.40 0.38 rg ${(PAGE_WIDTH - MARGIN - 40).toFixed(2)} ${MARGIN - 18} Td (${index + 1}/${pageCount}) Tj ET`);
    }
    const stream = body.join("\n");
    objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_WIDTH} ${PAGE_HEIGHT}] /Resources << /Font << /F1 ${fontRegularId} 0 R /F2 ${fontBoldId} 0 R >> >> /Contents ${contentId} 0 R >>`);
    objects.push(`<< /Length ${Buffer.byteLength(stream, "latin1")} >>\nstream\n${stream}\nendstream`);
  });

  const kids = pages.map((_, index) => `${3 + index * 2} 0 R`).join(" ");
  const header = [
    `<< /Type /Catalog /Pages 2 0 R >>`,
    `<< /Type /Pages /Kids [${kids}] /Count ${pageCount} >>`,
  ];
  const fonts = [
    `<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>`,
    `<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>`,
  ];

  const all = [...header, ...objects, ...fonts];
  let pdf = "%PDF-1.4\n";
  const offsets: number[] = [];
  all.forEach((body, index) => {
    offsets.push(Buffer.byteLength(pdf, "latin1"));
    pdf += `${index + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xrefOffset = Buffer.byteLength(pdf, "latin1");
  pdf += `xref\n0 ${all.length + 1}\n0000000000 65535 f \n`;
  for (const offset of offsets) pdf += `${String(offset).padStart(10, "0")} 00000 n \n`;
  pdf += `trailer\n<< /Size ${all.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;

  /* Un `ArrayBuffer` neuf : `Buffer` alloue depuis un pool partagé, et un
   * `Uint8Array` qui en vient ne se transmet pas comme corps de réponse. */
  const out = new Uint8Array(pdf.length);
  for (let index = 0; index < pdf.length; index += 1) out[index] = pdf.charCodeAt(index) & 0xff;
  return out as Uint8Array<ArrayBuffer>;
}
