#!/usr/bin/env python3
"""
PLANCHES ILLUSTRÉES — visuels de remplacement pour les fiches sans photo.

Pourquoi des planches et non des photos de stock
------------------------------------------------
Une photo doit montrer la pièce qu'on vend. Réutiliser la photo du poulet
entier pour des suprêmes marinés serait un mensonge visuel ; un visuel de
stock générique jurerait avec les packshots maison.

Ces planches sont donc **assumées comme des illustrations** — le texte
alternatif des fiches le dit noir sur blanc (« planche illustrée, photo à
venir »). Elles sont dessinées dans la palette de la maison : fond lin,
trait ardoise, filet et cartouche laiton.

**Quatorze visuels ne sont plus des planches.** La Maison a fourni de vraies
photos pour les fiches qu'elles illustraient (canard, agneau confit, pintade,
volaille découpée, panés, colis…). Elles ont remplacé les planches
correspondantes et sont listées dans `PHOTOGRAPHED` : sans cette liste, un
`build()` écraserait les photos par le dessin, silencieusement, et le texte
alternatif de la fiche ne correspondrait plus à l'image.

Rendu : 1408 × 768, suréchantillonné ×3 puis réduit (anti-aliasing propre),
converti en JPEG qualité 90.

Usage : python3 scripts/build-plates.py
"""

from __future__ import annotations

import math
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

OUT = Path(__file__).resolve().parent.parent / "public" / "images" / "produits"

# Même cadre que les packshots photographiés (1408 × 768). Une planche carrée
# placée dans une vignette 4/5 se faisait rogner de 30 % en haut et en bas : le
# dessin et sa légende n'avaient pas la même échelle que la photo voisine.
W, H = 1408, 768
SS = 3  # suréchantillonnage

ARDOISE = (18, 19, 22)
ARD_CONT = (61, 65, 72)
LIN = (245, 241, 233)
LIN_CLAIR = (251, 249, 245)
LIN_FONCE = (231, 224, 211)
LAITON = (176, 141, 87)
BORDEAUX = (155, 34, 38)

SERIF = "/usr/share/fonts/truetype/dejavu/DejaVuSerif.ttf"

STROKE = 3.2 * SS  # trait fin : la planche doit se lire comme une gravure, pas un coloriage
FILL = LIN_FONCE


def S(v: float) -> float:
    """Met une coordonnée du repère 400 × 400 à l'échelle du rendu."""
    return v * SS


# ── Primitives ───────────────────────────────────────────────────────────────

def _w(value: float) -> int:
    return max(1, round(value))


def blob(d: ImageDraw.ImageDraw, points: list[tuple[float, float]], fill=FILL, outline=ARDOISE, width=STROKE):
    d.polygon([(S(x), S(y)) for x, y in points], fill=fill, outline=outline, width=_w(width))


def line(d: ImageDraw.ImageDraw, pts: list[tuple[float, float]], color=ARDOISE, width=STROKE, caps=True):
    xy = [(S(x), S(y)) for x, y in pts]
    d.line(xy, fill=color, width=_w(width), joint="curve")
    if caps:
        for x, y in (xy[0], xy[-1]):
            r = width / 2
            d.ellipse([x - r, y - r, x + r, y + r], fill=color)


def dashed_line(d: ImageDraw.ImageDraw, pts, color=ARDOISE, width=5, dash=9, gap=11):
    """Trait pointillé le long d'une polyligne simple (2 points)."""
    (x1, y1), (x2, y2) = pts
    total = math.hypot(x2 - x1, y2 - y1)
    if total == 0:
        return
    ux, uy = (x2 - x1) / total, (y2 - y1) / total
    pos = 0.0
    while pos < total:
        end = min(pos + dash, total)
        d.line(
            [(S(x1 + ux * pos), S(y1 + uy * pos)), (S(x1 + ux * end), S(y1 + uy * end))],
            fill=color,
            width=_w(width),
        )
        pos += dash + gap


def dot(d: ImageDraw.ImageDraw, cx, cy, r, color=LAITON):
    d.ellipse([S(cx - r), S(cy - r), S(cx + r), S(cy + r)], fill=color)


def curve(d: ImageDraw.ImageDraw, box, start, end, color=ARDOISE, width=STROKE):
    x0, y0, x1, y1 = box
    d.arc([S(x0), S(y0), S(x1), S(y1)], start, end, fill=color, width=_w(width))


# ── Glyphes (repère 400 × 400) ───────────────────────────────────────────────

def glyph_cubes(d, c=ARDOISE):
    # trois cubes isométriques : la pièce à mijoter
    def cube(x, y, s, fill, shade):
        top = [(x, y - s * 0.5), (x + s, y), (x, y + s * 0.5), (x - s, y)]
        left = [(x - s, y), (x, y + s * 0.5), (x, y + s * 1.5), (x - s, y + s)]
        right = [(x + s, y), (x, y + s * 0.5), (x, y + s * 1.5), (x + s, y + s)]
        for poly, col in ((top, fill), (left, shade), (right, fill)):
            d.polygon([(S(px), S(py)) for px, py in poly], fill=col, outline=c, width=_w(STROKE))

    cube(155, 170, 62, LIN_CLAIR, LIN_FONCE)
    cube(245, 215, 55, LIN_CLAIR, LIN_FONCE)
    cube(160, 265, 52, LIN_FONCE, LIN_CLAIR)


def glyph_roti(d, c=ARDOISE):
    d.rounded_rectangle([S(80), S(160), S(325), S(300)], radius=S(70), fill=FILL, outline=c, width=_w(STROKE))
    for x in (150, 215, 280):
        dashed_line(d, [(x, 168), (x, 292)], color=c, width=5, dash=10, gap=12)
    curve(d, (110, 170, 300, 220), 200, 340, color=LAITON, width=6)


def glyph_cote(d, c=ARDOISE):
    blob(d, [(120, 300), (75, 250), (110, 200), (160, 145), (240, 138), (315, 150), (340, 205), (320, 265), (250, 300)])
    line(d, [(240, 288), (290, 330), (312, 372)], color=c, width=8 * SS)
    curve(d, (135, 190, 300, 240), 200, 330, color=ARD_CONT, width=5)
    curve(d, (130, 238, 310, 286), 200, 330, color=ARD_CONT, width=5)


def ellipse_pts(cx: float, cy: float, rx: float, ry: float, angle_deg: float, n: int = 96):
    """Points d'une ellipse pivotée — une côte n'est jamais vue bien à plat."""
    a = math.radians(angle_deg)
    ca, sa = math.cos(a), math.sin(a)
    pts = []
    for i in range(n):
        t = 2 * math.pi * i / n
        x, y = rx * math.cos(t), ry * math.sin(t)
        pts.append((cx + x * ca - y * sa, cy + x * sa + y * ca))
    return pts


def chop(d, cx, cy, rx, ry, angle, c=ARDOISE, bone=1.0):
    """Une côte vue de dessus : noix ovale, gras de couverture, os court.

    Trois pièges évités après relecture du rendu : un cercle + un long
    manche + un anneau se lisent comme une poêle ; un os d'épaisseur
    constante se lit comme un manche ; un gras qui fait le tour se lit comme
    un cerclage. D'où une noix ovale allongée, un os **court et fuselé**, et
    un gras qui n'occupe que le bord opposé à l'os.
    """
    d.polygon([(S(x), S(y)) for x, y in ellipse_pts(cx, cy, rx, ry, angle)], fill=FILL, outline=c, width=_w(STROKE))
    # Gras de couverture : un seul arc, côté opposé à l'os.
    d.arc(
        [S(cx - rx * 0.92), S(cy - ry * 0.94), S(cx + rx * 0.92), S(cy + ry * 0.94)],
        200,
        340,
        fill=LAITON,
        width=_w(7.5 * SS),
    )
    # Marbrures obliques, jamais deux arcs parallèles (ça fait un visage).
    for dx0, dy0, dx1, dy1 in ((-0.48, 0.55, -0.14, 0.31), (0.0, 0.76, 0.27, 0.55), (-0.3, -0.35, -0.02, -0.14)):
        line(
            d,
            [(cx + dx0 * rx, cy + dy0 * ry), (cx + dx1 * rx, cy + dy1 * ry)],
            color=ARD_CONT,
            width=_w(3 * SS),
            caps=False,
        )
    # Os : court, effilé vers l'extérieur, sans anneau.
    bx, by = cx + rx * 0.62, cy + ry * 0.52
    d.polygon(
        [
            (S(bx), S(by)),
            (S(bx + 34 * bone), S(by + 46 * bone)),
            (S(bx + 44 * bone), S(by + 42 * bone)),
            (S(bx + 16 * bone), S(by - 8 * bone)),
        ],
        fill=LIN_CLAIR,
        outline=c,
        width=_w(3.4 * SS),
    )
    # Parure : la manchette de gras laissée sur l'os.
    d.line([(S(bx + 18 * bone), S(by + 20 * bone)), (S(bx + 40 * bone), S(by + 12 * bone))], fill=LAITON, width=_w(5.5 * SS))


def glyph_cotelette(d, c=ARDOISE):
    """Une côte tranchée, seule."""
    chop(d, 200, 214, 104, 58, -12, c)


def glyph_cotelettes(d, c=ARDOISE):
    """Deux côtelettes parées, légèrement décalées — « côtelettes » est un pluriel."""
    chop(d, 168, 250, 86, 48, -16, c)          # celle du dessous
    chop(d, 232, 196, 86, 48, -8, c, bone=0.9)  # celle du dessus, posée en quinconce


def glyph_escalope(d, c=ARDOISE):
    blob(d, [(95, 265), (95, 205), (160, 195), (240, 183), (290, 212), (315, 250), (300, 288), (220, 305), (140, 306), (105, 292)])
    curve(d, (110, 205, 330, 300), 190, 350, color=c, width=STROKE)
    curve(d, (140, 175, 320, 265), 190, 350, color=c, width=STROKE)
    curve(d, (150, 250, 300, 285), 200, 340, color=ARD_CONT, width=5)


def glyph_saucisse(d, c=ARDOISE):
    d.rounded_rectangle([S(85), S(180), S(305), S(278)], radius=S(48), fill=FILL, outline=c, width=_w(STROKE))
    for x in (180, 232):
        dashed_line(d, [(x, 184), (x, 274)], color=c, width=5, dash=7, gap=9)
    line(d, [(300, 228), (345, 236), (356, 275)], color=c, width=7 * SS)


def glyph_terrine(d, c=ARDOISE):
    d.rounded_rectangle([S(82), S(210), S(318), S(314)], radius=S(12), fill=FILL, outline=c, width=_w(STROKE))
    line(d, [(82, 246), (318, 246)], color=c, width=6)
    curve(d, (110, 158, 290, 240), 180, 360, color=c, width=STROKE)
    for x, r in ((160, 5), (200, 7), (243, 5)):
        dot(d, x, 285, r)


def glyph_abat(d, c=ARDOISE):
    blob(d, [(110, 245), (105, 180), (175, 165), (250, 150), (300, 190), (335, 228), (318, 275), (250, 322), (175, 318), (128, 290)])
    curve(d, (150, 185, 240, 300), 250, 60, color=ARD_CONT, width=6)
    curve(d, (215, 180, 295, 300), 300, 100, color=ARD_CONT, width=6)


def glyph_volaille(d, c=ARDOISE):
    d.ellipse([S(95), S(130), S(330), S(320)], fill=FILL, outline=c, width=_w(STROKE))
    curve(d, (140, 88, 250, 190), 190, 350, color=c, width=STROKE)
    line(d, [(325, 232), (365, 245), (370, 280)], color=c, width=6.5 * SS)
    line(d, [(175, 300), (175, 352)], color=c, width=6.5 * SS)
    line(d, [(220, 306), (220, 352)], color=c, width=6.5 * SS)


def glyph_decoupe(d, c=ARDOISE):
    blob(d, [(130, 200), (185, 165), (240, 195), (285, 220), (262, 265), (180, 300), (122, 250)])
    line(d, [(258, 272), (295, 300), (290, 340)], color=c, width=7.5 * SS)
    d.ellipse([S(240), S(140), S(360), S(250)], fill=LIN_CLAIR, outline=c, width=_w(STROKE))


def glyph_brochette(d, c=ARDOISE):
    line(d, [(95, 300), (330, 118)], color=c, width=9)
    for cx, cy in ((168, 268), (232, 222), (296, 176)):
        d.ellipse([S(cx - 34), S(cy - 24), S(cx + 34), S(cy + 24)], fill=FILL, outline=c, width=_w(STROKE))


def glyph_pane(d, c=ARDOISE):
    d.rounded_rectangle([S(110), S(198), S(330), S(308)], radius=S(52), fill=FILL, outline=c, width=_w(STROKE))
    line(d, [(290, 232), (340, 244), (344, 270)], color=LAITON, width=7)
    for cx, cy in ((165, 238), (200, 264), (245, 232), (280, 270), (215, 218), (170, 282)):
        dot(d, cx, cy, 4, color=(212, 180, 131))


def glyph_plat(d, c=ARDOISE):
    d.rounded_rectangle([S(68), S(235), S(332), S(306)], radius=S(18), fill=FILL, outline=c, width=_w(STROKE))
    curve(d, (85, 180, 315, 250), 190, 350, color=c, width=STROKE)
    for x, h2 in ((140, 168), (205, 160), (270, 172)):
        curve(d, (x - 22, h2 - 30, x + 22, h2 + 20), 200, 340, color=LAITON, width=6)


def glyph_entier(d, c=ARDOISE):
    d.ellipse([S(80), S(185), S(332), S(305)], fill=FILL, outline=c, width=_w(STROKE))
    curve(d, (135, 138, 245, 210), 190, 350, color=c, width=STROKE)
    line(d, [(180, 300), (174, 350)], color=c, width=7 * SS)
    line(d, [(240, 302), (248, 350)], color=c, width=7 * SS)
    line(d, [(330, 250), (368, 262), (360, 300)], color=c, width=6 * SS)


def glyph_colis(d, c=ARDOISE):
    # boîte vue de trois quarts
    d.polygon([(S(110), S(195)), (S(290), S(195)), (S(290), S(320)), (S(110), S(320))], fill=FILL, outline=c, width=_w(STROKE))
    d.polygon([(S(110), S(195)), (S(145), S(160)), (S(325), S(160)), (S(290), S(195))], fill=LIN_CLAIR, outline=c, width=_w(STROKE))
    d.polygon([(S(290), S(195)), (S(325), S(160)), (S(325), S(285)), (S(290), S(320))], fill=LIN_FONCE, outline=c, width=_w(STROKE))
    line(d, [(110, 236), (290, 236)], color=LAITON, width=8)
    dashed_line(d, [(200, 162), (200, 194)], color=c, width=6, dash=8, gap=7)


def glyph_broche(d, c=ARDOISE):
    """Broche et charbon : la tige sur ses deux fourches, le tas de charbon."""
    # Tige de la broche, horizontale, avec sa poignée.
    line(d, [(96, 168), (312, 168)], color=c, width=_w(6 * SS))
    d.rectangle([S(70), S(160), S(96), S(176)], fill=LIN_CLAIR, outline=c, width=_w(3 * SS))
    # Fourches en V qui tiennent la tige.
    for x in (150, 262):
        line(d, [(x - 22, 300), (x, 172)], color=c, width=_w(5 * SS))
        line(d, [(x + 22, 300), (x, 172)], color=c, width=_w(5 * SS))
    # Charbon : tas de pavés irréguliers sous la broche.
    for cx, cy, r in ((170, 236, 13), (206, 228, 15), (244, 238, 12), (188, 252, 11), (226, 254, 12)):
        pts = ellipse_pts(cx, cy, r, r * 0.8, 0)
        d.polygon([(S(x), S(y)) for x, y in pts], fill=LIN_FONCE, outline=c, width=_w(3 * SS))
    # Braises : trois points laiton.
    for cx, cy in ((196, 242), (232, 234), (214, 258)):
        dot(d, cx, cy, 3.4, color=LAITON)


def glyph_farci(d, c=ARDOISE):
    blob(d, [(95, 255), (95, 190), (170, 178), (250, 165), (305, 200), (330, 232), (312, 270), (225, 306), (140, 302)])
    for x in (150, 215, 280):
        dashed_line(d, [(x, 176 + abs(215 - x) * 0.06), (x, 302)], color=c, width=5, dash=9, gap=11)
    curve(d, (110, 225, 310, 262), 200, 340, color=LAITON, width=6)


def glyph_sec(d, c=ARDOISE):
    """Saucisson sec : boyau noué à gauche, tranche de coupe à droite."""
    # Corps du boyau.
    d.rounded_rectangle([S(88), S(176), S(296), S(268)], radius=S(46), fill=FILL, outline=c, width=_w(STROKE))
    # Col resserré puis noué à gauche.
    d.polygon(
        [(S(88), S(192)), (S(70), S(206)), (S(70), S(238)), (S(88), S(252))],
        fill=FILL,
        outline=c,
        width=_w(STROKE),
    )
    line(d, [(70, 210), (70, 234)], color=c, width=_w(5 * SS))
    # Ficelle de cave nouée au bout.
    line(d, [(70, 214), (52, 190), (46, 158)], color=LAITON, width=_w(4.5 * SS))
    dot(d, 70, 222, 5.5, color=LAITON)
    # Tranche de coupe : le gras en couronne, la mêlée au centre.
    d.ellipse([S(282), S(178), S(312), S(266)], fill=LIN_CLAIR, outline=c, width=_w(STROKE))
    d.arc([S(286), S(184), S(308), S(260)], 0, 360, fill=LAITON, width=_w(5 * SS))
    for cx, cy in ((296, 208), (299, 232), (292, 244), (300, 194)):
        dot(d, cx, cy, 3.8, color=BORDEAUX)
    # Fleur de salaison sur le boyau.
    for cx, cy in ((126, 200), (152, 244), (236, 202), (262, 248)):
        dot(d, cx, cy, 3.4, color=LIN_CLAIR)
    # Deux liens de ficelle qui cerclent le boyau.
    for x in (176, 232):
        d.line([(S(x), S(180)), (S(x), S(264))], fill=ARD_CONT, width=_w(4 * SS))



# ── Variantes : deux pièces voisines ne doivent pas partager un dessin ──────
# Trois rotis, trois colis, deux volailles, deux découpes, deux charcuteries :
# dans une grille de rayon, deux visuels identiques se lisent comme un doublon
# de fiche. Chaque famille a donc son dessin, et le cartouche dit laquelle.

def glyph_epaule(d, c=ARDOISE):
    """Ballottine d'épaule ficelée, os court qui dépasse."""
    blob(
        d,
        [(110, 268), (120, 208), (160, 182), (250, 176), (312, 196), (330, 240), (315, 280), (250, 304), (160, 300)],
    )
    # Ficelage : deux liens verticaux, deux liens horizontaux.
    for x in (175, 240):
        dashed_line(d, [(x, 184), (x, 300)], color=c, width=5, dash=10, gap=12)
    for y in (216, 268):
        dashed_line(d, [(126, y), (322, y - 6)], color=c, width=5, dash=10, gap=12)
    # Os court, posé contre la pièce (pas une antenne).
    d.polygon(
        [(S(300), S(212)), (S(330), S(196)), (S(336), S(206)), (S(306), S(224))],
        fill=LIN_CLAIR,
        outline=c,
        width=_w(3.2 * SS),
    )
    dot(d, 232, 244, 7, color=LAITON)

def glyph_selle(d, c=ARDOISE):
    """Selle roulée : cylindre vu de trois quarts, spirale visible en bout."""
    # Corps du rouleau.
    d.polygon(
        [(S(118), S(186)), (S(286), S(202)), (S(286), S(292)), (S(118), S(272))],
        fill=FILL,
        outline=c,
        width=_w(STROKE),
    )
    # Bout du rouleau : ellipse + spirale (la selle est roulée, pas ficelée droit).
    d.ellipse([S(286), S(196), S(340), S(298)], fill=LIN_CLAIR, outline=c, width=_w(STROKE))
    pts = []
    for i in range(0, 300):
        t = i / 300 * 2 * math.pi * 2.1
        r = 30 * (1 - i / 380)
        pts.append((313 + r * math.cos(t) * 0.55, 247 + r * math.sin(t) * 0.95))
    d.line([(S(x), S(y)) for x, y in pts], fill=ARD_CONT, width=_w(3.4 * SS), joint="curve")
    # Filet de gras sur le dessus.
    d.line([(S(126), S(196)), (S(284), S(212))], fill=LAITON, width=_w(5.5 * SS))


def glyph_colis_famille(d, c=ARDOISE):
    """Grand carton du boucher, deux sangles croisées."""
    d.polygon([(S(104), S(190)), (S(296), S(190)), (S(296), S(322)), (S(104), S(322))], fill=FILL, outline=c, width=_w(STROKE))
    d.polygon([(S(104), S(190)), (S(136), S(158)), (S(328), S(158)), (S(296), S(190))], fill=LIN_CLAIR, outline=c, width=_w(STROKE))
    d.polygon([(S(296), S(190)), (S(328), S(158)), (S(328), S(290)), (S(296), S(322))], fill=LIN_FONCE, outline=c, width=_w(STROKE))
    d.line([(S(200), S(190)), (S(200), S(322))], fill=LAITON, width=_w(7 * SS))
    d.line([(S(104), S(256)), (S(296), S(256))], fill=c, width=_w(4 * SS))


def glyph_colis_fetes(d, c=ARDOISE):
    """Carton des fêtes : couvercle soulevé, ruban noué."""
    d.polygon([(S(112), S(214)), (S(292), S(214)), (S(292), S(324)), (S(112), S(324))], fill=FILL, outline=c, width=_w(STROKE))
    # Couvercle posé de travers.
    d.polygon([(S(96), S(196)), (S(308), S(180)), (S(318), S(206)), (S(106), S(222))], fill=LIN_CLAIR, outline=c, width=_w(STROKE))
    # Ruban et nœud.
    d.line([(S(202), S(196)), (S(202), S(324))], fill=LAITON, width=_w(8 * SS))
    d.ellipse([S(178), S(160), (S(202)) if False else S(202), S(196)], outline=LAITON, width=_w(5 * SS))
    d.ellipse([S(202), S(160), S(228), S(196)], outline=LAITON, width=_w(5 * SS))
    dot(d, 202, 196, 6, color=LAITON)


def glyph_colis_boeuf(d, c=ARDOISE):
    """Colis découverte : carton ouvert, sachets sous vide empilés."""
    d.polygon([(S(104), S(206)), (S(296), S(206)), (S(296), S(324)), (S(104), S(324))], fill=FILL, outline=c, width=_w(STROKE))
    d.polygon([(S(104), S(206)), (S(136), S(172)), (S(328), S(172)), (S(296), S(206))], fill=LIN_CLAIR, outline=c, width=_w(STROKE))
    d.polygon([(S(296), S(206)), (S(328), S(172)), (S(328), S(286)), (S(296), S(324))], fill=LIN_FONCE, outline=c, width=_w(STROKE))
    # Deux pavés emballés dépassent du carton.
    for x, y, w in ((140, 176, 74), (222, 190, 62)):
        d.rounded_rectangle([S(x), S(y), S(x + w), S(y + 34)], radius=S(8), fill=LIN_CLAIR, outline=ARD_CONT, width=_w(3.2 * SS))
    dot(d, 200, 288, 6, color=LAITON)


def glyph_saucisses(d, c=ARDOISE):
    """Saucisse au couteau : trois longs boyaux, noués aux deux bouts."""
    for cy, half in ((196, 108), (244, 118), (292, 100)):
        d.rounded_rectangle(
            [S(200 - half), S(cy - 19), S(200 + half), S(cy + 19)],
            radius=S(19),
            fill=FILL,
            outline=c,
            width=_w(STROKE),
        )
        # Nouage : un étranglement près de chaque extrémité.
        for x in (200 - half + 14, 200 + half - 14):
            d.line([(S(x), S(cy - 16)), (S(x), S(cy + 16))], fill=ARD_CONT, width=_w(3.2 * SS))
        dot(d, 200, cy, 4.5, color=LAITON)

def glyph_chipolatas(d, c=ARDOISE):
    """Chipolatas : petits liens courts, en vrac — chacun une capsule."""
    for cx, cy, ang in ((158, 198, -20), (256, 210, 14), (168, 278, 10), (264, 286, -14)):
        pts = ellipse_pts(cx, cy, 54, 17, ang)
        d.polygon([(S(x), S(y)) for x, y in pts], fill=FILL, outline=c, width=_w(STROKE))
        # Le lien du boyau, au milieu.
        a = math.radians(ang)
        nx, ny = -math.sin(a) * 14, math.cos(a) * 14
        d.line([(S(cx - nx), S(cy - ny)), (S(cx + nx), S(cy + ny))], fill=ARD_CONT, width=_w(3 * SS))

def glyph_pate(d, c=ARDOISE):
    """Pâté en croûte : terrine à croûte bombée, cheminée au centre."""
    # Croûte bombée, pleine (un simple arc se lisait comme un couvercle volant).
    dome = [(114 + (300 - 114) * i / 60, 238 - 58 * math.sin(math.pi * i / 60)) for i in range(61)]
    d.polygon([(S(x), S(y)) for x, y in [(114, 238), *dome, (300, 238)]], fill=LIN_CLAIR, outline=c, width=_w(STROKE))
    # Corps de la terrine.
    d.polygon([(S(104), S(238)), (S(312), S(238)), (S(312), S(314)), (S(104), S(314))], fill=FILL, outline=c, width=_w(STROKE))
    d.line([(S(114), S(238)), (S(300), S(238))], fill=LAITON, width=_w(6 * SS))
    # Cheminée : elle traverse la croûte, elle ne flotte pas au-dessus.
    d.rounded_rectangle([S(192), S(160), S(222), S(196)], radius=S(8), fill=LIN_CLAIR, outline=c, width=_w(3.2 * SS))
    d.ellipse([S(196), S(156), S(218), S(168)], fill=LIN_FONCE, outline=c, width=_w(2.8 * SS))
    # Dorure : hachures obliques sur la croûte.
    for x in (150, 178, 236, 264):
        line(d, [(x, 214 - abs(207 - x) * 0.10), (x + 16, 206 - abs(207 - x) * 0.10)], color=LAITON, width=_w(3.4 * SS), caps=False)
    # Trois grignotes de gelée sur le dessus, la signature du pâté en croûte.
    for cx in (168, 246):
        dot(d, cx, 226, 4, color=LAITON)

def glyph_pot(d, c=ARDOISE):
    """Rillettes : pot de grès, couvercle, cuillère de bois."""
    # Pot.
    d.polygon([(S(130), S(216)), (S(292), S(216)), (S(276), S(320)), (S(146), S(320))], fill=FILL, outline=c, width=_w(STROKE))
    # Couvercle.
    d.rounded_rectangle([S(120), S(192), S(302), S(220)], radius=S(10), fill=LIN_CLAIR, outline=c, width=_w(STROKE))
    # Étiquette laiton.
    d.rounded_rectangle([S(172), S(250), S(250), S(292)], radius=S(8), outline=LAITON, width=_w(4 * SS))
    for y in (262, 276):
        d.line([(S(184), S(y)), (S(238), S(y))], fill=ARD_CONT, width=_w(2.8 * SS))
    # Cuillère de bois plantée.
    line(d, [(300, 196), (336, 150), (356, 128)], color=c, width=_w(6 * SS))
    d.ellipse([S(338), S(104), S(368), S(140)], fill=LIN_CLAIR, outline=c, width=_w(3.2 * SS))


def glyph_cuisse(d, c=ARDOISE):
    """Une cuisse de canard fraîche, crue : os franc, peau lisse.

    À ne pas confondre avec `glyph_confit` (deux cuisses, peau quadrillée) ni
    avec `glyph_morceaux` (poulet en trois pièces) : ici une seule pièce, l'os
    bien marqué, aucune marque de cuisson.
    """
    d.polygon(
        [(S(x), S(y)) for x, y in ellipse_pts(198, 258, 96, 62, -18)],
        fill=FILL,
        outline=c,
        width=_w(STROKE),
    )
    # Manchon de l'os, qui dépasse vers le haut à droite.
    d.polygon(
        [(S(266), S(214)), (S(322), S(176)), (S(332), S(192)), (S(276), S(228))],
        fill=LIN_CLAIR,
        outline=c,
        width=_w(3.2 * SS),
    )
    # Peau : deux plis courts, contenus dans la pièce. Des arcs qui débordent
    # du contour se lisent comme un trait raturé, pas comme un pli.
    line(d, [(146, 246), (192, 262), (232, 252)], color=ARD_CONT, width=_w(4 * SS), caps=False)
    line(d, [(158, 296), (200, 310), (240, 298)], color=ARD_CONT, width=_w(3 * SS), caps=False)


def glyph_gesiers(d, c=ARDOISE):
    """Gésiers confits : trois pièces rondes dans une cassolete."""
    d.rounded_rectangle([S(96), S(232), S(304), S(322)], radius=S(18), fill=LIN_CLAIR, outline=c, width=_w(STROKE))
    for cx, cy, r in ((150, 276, 26), (204, 288, 24), (256, 274, 27)):
        d.ellipse([S(cx - r), S(cy - r), S(cx + r), S(cy + r)], fill=FILL, outline=c, width=_w(3 * SS))
        dot(d, cx - 6, cy - 4, 3.4, color=LAITON)
    # Deux anses basses, prises sur les flancs : plantées vers le haut, elles
    # se lisaient comme des antennes.
    line(d, [(98, 262), (86, 274), (98, 286)], color=c, width=_w(4 * SS))
    line(d, [(302, 262), (314, 274), (302, 286)], color=c, width=_w(4 * SS))


def glyph_confit(d, c=ARDOISE):
    """Confit de canard : deux cuisses, peau dorée côté dessus, os à l'extrémité.

    Le dessin doit se distinguer de `glyph_morceaux` (le poulet découpé) posé
    deux cartes plus loin dans la même grille : ici les pièces sont couchées,
    parallèles, et la peau est marquée d'un quadrillage — c'est ce qu'on voit
    dans une barquette de confit.
    """
    for cx, cy, ang in ((178, 214, -12), (232, 272, -8)):
        # Cuisse : ellipse allongée, côté peau vers le haut.
        d.polygon(
            [(S(x), S(y)) for x, y in ellipse_pts(cx, cy, 74, 36, ang)],
            fill=FILL,
            outline=c,
            width=_w(STROKE),
        )
        # Os : court manchon qui dépasse à droite, sans anneau.
        d.polygon(
            [(S(cx + 62), S(cy - 9)), (S(cx + 104), S(cy - 16)), (S(cx + 104), S(cy - 4)), (S(cx + 62), S(cy + 4))],
            fill=LIN_CLAIR,
            outline=c,
            width=_w(3 * SS),
        )
        # Quadrillage de la peau : deux traits croisés, jamais parallèles.
        line(d, [(cx - 40, cy - 12), (cx + 30, cy + 8)], color=ARD_CONT, width=_w(3 * SS), caps=False)
        line(d, [(cx - 26, cy + 16), (cx + 24, cy - 16)], color=ARD_CONT, width=_w(3 * SS), caps=False)
        dot(d, cx - 44, cy - 2, 4, color=LAITON)


def glyph_pintade(d, c=ARDOISE):
    """Pintade : corps haut, cou effilé, plumage moucheté — sa signature."""
    d.polygon(
        [(S(x), S(y)) for x, y in ellipse_pts(196, 246, 82, 60, -8)],
        fill=FILL,
        outline=c,
        width=_w(STROKE),
    )
    # Cou : trapèze qui va en s'affinant vers la tête (un trait épais se lit
    # comme une tige plantée dans le corps).
    d.polygon(
        [(S(236), S(220)), (S(258), S(196)), (S(268), S(146)), (S(252), S(144)), (S(238), S(194))],
        fill=FILL,
        outline=c,
        width=_w(STROKE),
    )
    d.ellipse([S(244), S(112), S(284), S(150)], fill=FILL, outline=c, width=_w(STROKE))
    d.polygon([(S(282), S(130)), (S(310), S(137)), (S(282), S(144))], fill=LAITON, outline=c, width=_w(2.8 * SS))
    for cx, cy in ((158, 228), (190, 260), (222, 234), (176, 284), (232, 270), (206, 204)):
        dot(d, cx, cy, 4.0, color=ARD_CONT)
    for x in (180, 214):
        d.line([(S(x), S(298)), (S(x), S(330))], fill=c, width=_w(5.5 * SS))
        d.line([(S(x - 11), S(332)), (S(x + 11), S(332))], fill=c, width=_w(4.5 * SS))

def glyph_chapon(d, c=ARDOISE):
    """Chapon : oiseau large et rond, bridé, crête marquée."""
    d.polygon(
        [(S(x), S(y)) for x, y in ellipse_pts(190, 240, 94, 64, 4)],
        fill=FILL,
        outline=c,
        width=_w(STROKE),
    )
    # Cou court et large — le chapon est trapu.
    d.polygon(
        [(S(232), S(214)), (S(252), S(196)), (S(262), S(160)), (S(240), S(156)), (S(230), S(200))],
        fill=FILL,
        outline=c,
        width=_w(STROKE),
    )
    d.ellipse([S(232), S(128), S(272), S(166)], fill=FILL, outline=c, width=_w(STROKE))
    d.arc([S(244), S(120), S(266), S(144)], 185, 355, fill=LAITON, width=_w(5.5 * SS))
    d.polygon([(S(270), S(146)), (S(298), S(153)), (S(270), S(160))], fill=LAITON, outline=c, width=_w(2.8 * SS))
    for x in (162, 236):
        dashed_line(d, [(x, 190), (x, 292)], color=c, width=5, dash=9, gap=10)
    d.line([(S(132), S(230)), (S(262), S(236))], fill=LAITON, width=_w(4.5 * SS))
    for x in (176, 214):
        d.line([(S(x), S(302)), (S(x), S(332))], fill=c, width=_w(5.5 * SS))
        d.line([(S(x - 11), S(334)), (S(x + 11), S(334))], fill=c, width=_w(4.5 * SS))

def glyph_morceaux(d, c=ARDOISE):
    """Poulet découpé : cuisse, haut de cuisse et aile, séparés."""
    # Cuisse : capsule + os apparent.
    d.polygon([(S(x), S(y)) for x, y in ellipse_pts(160, 208, 56, 32, -26)], fill=FILL, outline=c, width=_w(STROKE))
    line(d, [(196, 186), (224, 166)], color=c, width=_w(6.5 * SS))
    dot(d, 208, 176, 5, color=LIN_CLAIR)
    # Haut de cuisse : masse arrondie, plus large que longue.
    d.polygon(
        [(S(x), S(y)) for x, y in ellipse_pts(268, 262, 60, 44, 12)],
        fill=FILL,
        outline=c,
        width=_w(STROKE),
    )
    # Aile : triangle allongé, pointe vers le bas.
    d.polygon(
        [(S(110), S(300)), (S(150), S(282)), (S(186), S(302)), (S(150), S(330))],
        fill=LIN_CLAIR,
        outline=c,
        width=_w(STROKE),
    )
    dot(d, 190, 240, 5, color=LAITON)

def glyph_filets(d, c=ARDOISE):
    """Filets marinés : deux filets ovales, herbes, quartier de citron."""
    for cx, cy, ang in ((196, 222, -14), (262, 254, 10)):
        pts = ellipse_pts(cx, cy, 70, 38, ang)
        d.polygon([(S(x), S(y)) for x, y in pts], fill=FILL, outline=c, width=_w(STROKE))
        for dx, dy in ((-26, -6), (-4, 8), (18, -4), (30, 10)):
            dot(d, cx + dx, cy + dy, 3.2, color=ARD_CONT)
    # Quartier de citron : demi-disque posé, avec ses quartiers.
    d.pieslice([S(100), S(176), S(176), S(252)], 200, 340, fill=LIN_CLAIR, outline=c, width=_w(3.2 * SS))
    for angle in (230, 270, 310):
        a = math.radians(angle)
        d.line(
            [(S(138), S(214)), (S(138 + 37 * math.cos(a)), S(214 + 37 * math.sin(a)))],
            fill=LAITON,
            width=_w(3 * SS),
        )

def glyph_paupiettes(d, c=ARDOISE):
    """Paupiettes : trois roulades vues de dessus, ficelées en croix."""
    for cx, cy in ((170, 208), (250, 232), (196, 288)):
        d.ellipse([S(cx - 42), S(cy - 30), S(cx + 42), S(cy + 30)], fill=FILL, outline=c, width=_w(STROKE))
        d.line([(S(cx - 34), S(cy)), (S(cx + 34), S(cy))], fill=LAITON, width=_w(4 * SS))
        d.line([(S(cx), S(cy - 26)), (S(cx), S(cy + 26))], fill=LAITON, width=_w(4 * SS))
        dot(d, cx, cy, 4.5, color=LAITON)


def glyph_ballottine(d, c=ARDOISE):
    """Épaule farcie : ballottine ventrue, garniture visible sous le filet."""
    blob(d, [(96, 262), (108, 208), (168, 186), (256, 190), (314, 214), (320, 258), (272, 292), (170, 296)])
    # Garniture : petits points de farce, en laiton pour se détacher de la chair.
    for cx, cy in ((160, 240), (206, 228), (252, 246), (188, 272), (240, 274)):
        dot(d, cx, cy, 5.5, color=LAITON)
    for x in (150, 208, 266):
        dashed_line(d, [(x, 196), (x, 292)], color=c, width=5, dash=9, gap=11)
    d.line([(S(112), S(250)), (S(316), S(254))], fill=c, width=_w(4 * SS))

GLYPHS = {
    "cubes": glyph_cubes,
    "roti": glyph_roti,
    "cote": glyph_cote,
    "cotelette": glyph_cotelette,
    "cotelettes": glyph_cotelettes,
    "escalope": glyph_escalope,
    "saucisse": glyph_saucisse,
    "terrine": glyph_terrine,
    "abat": glyph_abat,
    "volaille": glyph_volaille,
    "decoupe": glyph_decoupe,
    "brochette": glyph_brochette,
    "pane": glyph_pane,
    "plat": glyph_plat,
    "entier": glyph_entier,
    "colis": glyph_colis,
    "broche": glyph_broche,
    "farci": glyph_farci,
    "sec": glyph_sec,
    "epaule": glyph_epaule,
    "selle": glyph_selle,
    "colis-famille": glyph_colis_famille,
    "colis-fetes": glyph_colis_fetes,
    "colis-boeuf": glyph_colis_boeuf,
    "saucisses": glyph_saucisses,
    "chipolatas": glyph_chipolatas,
    "pate": glyph_pate,
    "pot": glyph_pot,
    "pintade": glyph_pintade,
    "chapon": glyph_chapon,
    "confit": glyph_confit,
    "cuisse": glyph_cuisse,
    "gesiers": glyph_gesiers,
    "morceaux": glyph_morceaux,
    "filets": glyph_filets,
    "paupiettes": glyph_paupiettes,
    "ballottine": glyph_ballottine,
}

# Une planche par pièce, un cartouche par planche. Deux pièces voisines ne
# partagent jamais le même dessin : dans une grille de rayon, deux visuels
# identiques se lisent comme un doublon de fiche.
# Visuels désormais photographiés : la planche a été remplacée par une photo
# fournie par la Maison. Elles restent déclarées ici pour la documentation,
# mais `build()` les **saute**.
PHOTOGRAPHED: set[str] = {
    "brochettes-poulet",
    "colis-famille",
    "confit-canard",
    "cordon-bleu",
    "cotelettes-agneau",
    "epaule-agneau",
    "magret",
    "paupiettes",
    "pintade",
    "poulet-decoupe",
    "rillettes",
    "roti-canard",
    "saucisson",
    "supremes-marines",
    # Deuxième fournée — les treize planches restantes de l'agneau, du canard
    # et des colis.
    "broche",
    "chapon",
    "colis-boeuf",
    "colis-fetes",
    "cuisses-canard",
    "demi-agneau",
    "epaule-farcie",
    "foie-volaille",
    "gesiers",
    "hachis-parmentier",
    "navarin",
    "selle-agneau",
    "terrine-canard",
}

PLATES: dict[str, tuple[str, str]] = {
    "navarin": ("cubes", "Collier · mijoté"),
    "epaule-agneau": ("epaule", "Épaule ficelée"),
    "selle-agneau": ("selle", "Selle roulée"),
    "confit-canard": ("confit", "Confit de canard"),
    "cuisses-canard": ("cuisse", "Cuisse fraîche"),
    "gesiers": ("gesiers", "Gésiers confits"),
    "roti-canard": ("roti", "Rôti ficelé"),
    "terrine-canard": ("terrine", "Terrine tranchée"),
    "cote-porc": ("cotelette", "Côte tranchée"),
    "cotelettes-agneau": ("cotelettes", "Côtelettes parées"),
    "saucisse-toulouse": ("saucisses", "Saucisse au couteau"),
    "chipolata": ("chipolatas", "Chipolata aux herbes"),
    "saucisson": ("sec", "Séché en cave"),
    "pate-croute": ("pate", "Pâté en croûte"),
    "rillettes": ("pot", "Rillettes effilées"),
    "secreto": ("cote", "Secreto de Bigorre"),
    "foie-volaille": ("abat", "Foies frais"),
    "pintade": ("pintade", "Pintade fermière"),
    "chapon": ("chapon", "Chapon de fête"),
    "poulet-decoupe": ("morceaux", "Découpe en huit"),
    "magret": ("escalope", "Magret du Sud-Ouest"),
    "supremes-marines": ("filets", "Filets marinés"),
    "brochettes-poulet": ("brochette", "Brochettes marinées"),
    "paupiettes": ("paupiettes", "Paupiettes ficelées"),
    "cordon-bleu": ("pane", "Pané maison"),
    "hachis-parmentier": ("plat", "Plat préparé"),
    "demi-agneau": ("entier", "Demi-agneau"),
    "epaule-farcie": ("ballottine", "Épaule farcie"),
    "broche": ("broche", "Broche & charbon"),
    "colis-famille": ("colis-famille", "Colis du boucher"),
    "colis-fetes": ("colis-fetes", "Colis des fêtes"),
    "colis-boeuf": ("colis-boeuf", "Colis découverte"),
}


def ground() -> Image.Image:
    """Fond lin : halo doux, comme les packshots maison.

    Le dégradé est calculé en petit format puis agrandi et flouté : à pleine
    résolution, un dégradé lent produit des anneaux de quantification visibles
    sur un aplat crème.
    """
    small = 96
    sx, sy = W / H, 1.0
    grad = Image.new("RGB", (int(small * sx), small))
    px = grad.load()
    gw, gh = grad.size
    cx, cy = gw * 0.46, gh * 0.38
    maxd = gw * 0.72
    for y in range(gh):
        for x in range(gw):
            t = min(1.0, math.hypot(x - cx, y - cy) / maxd) ** 1.35
            px[x, y] = tuple(int(LIN_CLAIR[i] + (LIN[i] - LIN_CLAIR[i]) * t) for i in range(3))
    from PIL import ImageFilter
    return grad.resize((W * SS, H * SS), Image.BICUBIC).filter(ImageFilter.GaussianBlur(6 * SS))


def build(only: list[str] | None = None) -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    base = ground()

    selected = {
        k: v
        for k, v in PLATES.items()
        if (not only or k in only) and k not in PHOTOGRAPHED
    }
    for name, (glyph_key, caption) in selected.items():
        canvas = base.copy()
        layer = Image.new("RGBA", (400 * SS, 400 * SS), (0, 0, 0, 0))
        d = ImageDraw.Draw(layer)
        GLYPHS[glyph_key](d)

        # Recadrage sur le contenu réel du glyphe, puis mise à l'échelle pour
        # occuper 40 % de la largeur — la proportion d'un packshot dans un
        # cadre 16:9 (un carré à 62 % ne tenait pas en hauteur).
        box = layer.getbbox()
        assert box, glyph_key
        glyph = layer.crop(box)
        # Boîte d'encombrement : 50 % de la largeur, 62 % de la hauteur. Le
        # packshot photographié occupe la même part du cadre ; en deçà, la
        # planche paraissait « flotter » à côté de la photo.
        box_w, box_h = W * SS * 0.50, H * SS * 0.62
        ratio = min(box_w / glyph.width, box_h / glyph.height)
        glyph = glyph.resize((max(1, int(glyph.width * ratio)), max(1, int(glyph.height * ratio))), Image.LANCZOS)
        gx = int(W * SS * 0.5 - glyph.width / 2)
        gy = int(H * SS * 0.40 - glyph.height / 2)

        # Une ombre portée très douce : sans elle, l'illustration « flotte »
        # à côté des packshots photographiés, qui ont tous une ombre.
        shadow = Image.new("RGBA", (W * SS, H * SS), (0, 0, 0, 0))
        sd = ImageDraw.Draw(shadow)
        sd.ellipse(
            [gx + glyph.width * 0.20, gy + glyph.height * 0.90, gx + glyph.width * 0.80, gy + glyph.height * 1.02],
            fill=(18, 19, 22, 34),
        )
        from PIL import ImageFilter
        shadow = shadow.filter(ImageFilter.GaussianBlur(18 * SS))
        canvas = Image.alpha_composite(canvas.convert("RGBA"), shadow)

        canvas.paste(glyph, (gx, gy), glyph)
        canvas = canvas.convert("RGB")

        final = canvas.resize((W, H), Image.LANCZOS)
        # Pas de légende dessinée dans l'image. Dans une vignette de 295 px de
        # large, un texte de 34 px rend à 7 px : illisible, et il répétait le
        # titre de la carte juste en dessous. Les packshots photographiés ne
        # portent pas de texte non plus — les deux sources se comportent
        # désormais pareil. La légende reste dans PLATES pour la documentation.
        _ = caption

        final.convert("RGB").save(OUT / f"{name}.jpg", quality=90, optimize=True)

    skipped = len(PHOTOGRAPHED) - sum(1 for k in PHOTOGRAPHED if only and k not in only)
    print(f"{len(selected)} planche(s) écrite(s) dans {OUT} — {skipped} visuel(s) photographié(s) préservé(s)")


if __name__ == "__main__":
    import sys

    build(sys.argv[1:] or None)
