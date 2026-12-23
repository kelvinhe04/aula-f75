"""Dibuja "F75 Legend": la letra de las keycaps del teclado convertida en fuente.

    python tools/font/build_font.py src/assets/f75-legend.woff2

Cada glifo son trazos por su línea central; se engrosan, se inclinan y se unen.
Las minúsculas apuntan a las mayúsculas. En U+E0xx viven las variantes tal como
están impresas en las teclas (B sin asta, P partida, W con dos barras).
"""
import math, sys
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen
from shapely.geometry import LineString, box
from shapely.ops import unary_union
from shapely.affinity import skew, translate
from shapely.geometry.polygon import orient

T = 118            # grosor del trazo
CAP = 700
H = CAP - T        # altura de la línea central
M = H / 2 + 4
SKEW = 13
SIDE = 46

def fillet(pts, r, closed=False, seg=9):
    out, n = [], len(pts)
    for i, p in enumerate(pts):
        if not closed and i in (0, n - 1) or not r:
            out.append(p); continue
        a, b = pts[i - 1], pts[(i + 1) % n]
        la, lb = math.dist(p, a), math.dist(p, b)
        da, db = ((a[0] - p[0]) / la, (a[1] - p[1]) / la), ((b[0] - p[0]) / lb, (b[1] - p[1]) / lb)
        ang = math.acos(max(-1, min(1, da[0] * db[0] + da[1] * db[1])))
        t = min(r / math.tan(ang / 2), la * .5, lb * .5)
        p0, p1 = (p[0] + da[0] * t, p[1] + da[1] * t), (p[0] + db[0] * t, p[1] + db[1] * t)
        for k in range(seg + 1):
            s = k / seg  # curva cuadrática ajustada a casi un arco
            w = 1.35 if ang < 2 else 1
            q0, q1, q2 = (1 - s) ** 2, 2 * s * (1 - s) * w, s * s
            d = q0 + q1 + q2
            out.append(((q0 * p0[0] + q1 * p[0] + q2 * p1[0]) / d, (q0 * p0[1] + q1 * p[1] + q2 * p1[1]) / d))
    return out

def s(*pts, r=0, t=T):
    return LineString(fillet(list(pts), r)).buffer(t / 2, cap_style="flat", join_style="mitre", mitre_limit=2.4)

def x(*pts, r=0, t=T):
    """Trazo cuyos extremos se alargan y luego se cortan a ras con la caja de la letra."""
    pts = list(pts)
    for i, j in ((0, 1), (-1, -2)):
        (ax, ay), (bx, by) = pts[i], pts[j]; d = math.dist(pts[i], pts[j])
        pts[i] = (ax + (ax - bx) / d * 130, ay + (ay - by) / d * 130)
    return s(*pts, r=r, t=t).intersection(box(-900, -T / 2, 1900, H + T / 2))

def c(*pts, r=0, t=T):
    ring = fillet(list(pts), r, True)
    return LineString(ring + [ring[0], ring[1]]).buffer(t / 2, cap_style="flat", join_style="mitre", mitre_limit=2.4)

def dot(x, y, d=T): return s((x - d / 2, y), (x + d / 2, y), t=d)

G = {}
def g(ch, w, *shapes): G[ch] = (w, unary_union(shapes))

g("A", 480, x((0, -T / 2), (300, H + T / 2)), s((285, H), (480, H), (480, -T / 2)), s((200, 165), (480, 165)))
g("B", 490, s((0, H), (450, H), (450, M), (125, M), r=120), s((125, M), (490, M), (490, 0), (0, 0), r=130), s((0, -T / 2), (0, M + 90)))
g("C", 480, s((480, H), (0, H), (0, 0), (480, 0), r=170))
g("D", 490, s((0, H), (490, H), (490, 0), (-T / 2, 0), r=200), s((0, 0), (0, H - 170)))
g("E", 460, s((-T / 2, H), (460, H)), s((-T / 2, M), (420, M)), s((-T / 2, 0), (460, 0)))
g("F", 460, s((-T / 2, H), (470, H)), s((0, -T / 2), (0, M), (420, M)))
g("G", 490, s((480, H), (0, H), (0, 0), (490, 0), r=170), s((270, M - 10), (490, M - 10), (490, -T / 2)))
g("H", 490, s((0, -T / 2), (0, H + T / 2)), s((130, M), (490, M)), s((490, -T / 2), (490, H + T / 2)))
g("I", 0, s((0, -T / 2), (0, H + T / 2)))
g("J", 390, s((390, H + T / 2), (390, 0), (-T / 2, 0), r=170))
g("K", 480, s((0, -T / 2), (0, H + T / 2)), x((480, H + T / 2), (140, M), (480, -T / 2)))
g("L", 420, s((0, H + T / 2), (0, 0), (430, 0)))
g("M", 600, s((0, -T / 2), (0, H + T / 2)), s((600, -T / 2), (600, H + T / 2)), x((0, H + 40), (300, 150), (600, H + 40)).intersection(box(-T / 2, -T, 600 + T / 2, 900)))
g("N", 490, s((0, -T / 2), (0, H + T / 2)), s((490, -T / 2), (490, H + T / 2)), x((10, H + 10), (480, -10)).intersection(box(-T / 2, -T, 490 + T / 2, 900)))
g("O", 510, c((0, H), (510, H), (510, 0), (0, 0), r=190))
g("P", 470, s((-T / 2, H), (470, H), (470, M - 30), (0, M - 30), r=140), s((0, M + T / 2 - 30), (0, -T / 2)))
g("Q", 510, c((0, H), (510, H), (510, 0), (0, 0), r=190), s((300, 170), (560, -70)))
g("R", 480, s((-T / 2, H), (470, H), (470, M - 10), (0, M - 10), r=140), s((0, M + T / 2 - 10), (0, -T / 2)), s((270, M - 10), (520, -190)).intersection(box(-900, -T / 2, 1900, H + T / 2)))
g("S", 480, s((470, H), (0, H), (0, M), (480, M), (480, 0), (0, 0), r=140))
g("T", 480, s((0, H), (500, H)), s((250, -T / 2), (250, H)))
g("U", 490, s((0, H + T / 2), (0, 0), (490, 0), (490, H + T / 2), r=190))
g("V", 500, x((0, H + T / 2), (240, -T / 2)), x((500, H + T / 2), (250, -T / 2)))
g("W", 740, x((0, H + T / 2), (180, -T / 2)), x((370, H + T / 2), (190, -T / 2)), x((370, H + T / 2), (550, -T / 2)), x((740, H + T / 2), (560, -T / 2)))
g("X", 490, x((10, -T / 2), (480, H + T / 2)), x((10, H + T / 2), (480, -T / 2)))
g("Y", 490, s((-70, H + 230), (245, M - 20), (560, H + 230)).intersection(box(-900, -T / 2, 1900, H + T / 2)), s((245, M), (245, -T / 2)))
g("Z", 480, s((0, H), (450, H), (20, 0), (480, 0)))
g("0", 480, c((0, H), (480, H), (480, 0), (0, 0), r=180))
g("1", 170, s((0, H), (170, H), (170, -T / 2)))
g("2", 470, s((0, H), (470, H), (470, M), (0, M), (0, 0), (480, 0), r=110))
g("3", 480, s((0, H), (480, H), (480, 0), (0, 0), r=150), s((120, M), (480, M)))
g("4", 480, s((0, H + T / 2), (0, 185), (520, 185)), s((380, -T / 2), (380, H + T / 2)))
g("5", 480, s((-T / 2, H), (470, H)), s((-T / 2, M), (480, M), (480, 0), (-T / 2, 0), r=140), s((0, M), (0, H)))
g("6", 480, s((460, H), (0, H), (0, 0), (480, 0), (480, M), (125, M), r=150))
g("7", 460, s((0, H), (430, H)), x((440, H + 20), (130, -T / 2)))
g("8", 480, c((25, H), (455, H), (455, M), (25, M), r=110), c((0, M), (480, M), (480, 0), (0, 0), r=140))
g("9", 480, s((20, 0), (480, 0), (480, H), (0, H), (0, M), (355, M), r=150))
g(".", 0, dot(0, 0)); g(",", 0, s((10, T / 2), (10, -40), (-50, -120), t=T * .9))
g(":", 0, dot(0, 40), dot(0, H - 130)); g(";", 0, dot(0, H - 130), s((10, 90), (10, -20), (-50, -110), t=T * .9))
g("!", 0, dot(0, 0), s((0, 160), (0, H + T / 2)))
g("?", 420, s((0, H), (420, H), (420, M - 20), (190, M - 20), r=130), s((190, M), (190, 170)), dot(190, 0))
g("¡", 0, dot(0, H), s((0, H - 160), (0, -T / 2)))
g("¿", 420, s((420, 0), (0, 0), (0, M + 20), (230, M + 20), r=130), s((230, M), (230, H - 170)), dot(230, H))
g("-", 270, s((0, M), (270, M))); g("_", 420, s((0, 0), (420, 0)))
g("–", 380, s((0, M), (380, M))); g("—", 560, s((0, M), (560, M)))
g("/", 260, s((-30, -T / 2), (260, H + T / 2))); g("\\", 260, s((0, H + T / 2), (260, -T / 2))); g("|", 0, s((0, -T), (0, H + T), t=90))
g("(", 160, s((160, H), (0, H), (0, 0), (160, 0), r=140)); g(")", 160, s((0, H), (160, H), (160, 0), (0, 0), r=140))
g("[", 170, s((190, H), (0, H), (0, 0), (190, 0))); g("]", 170, s((-20, H), (170, H), (170, 0), (-20, 0)))
g("{", 210, s((230, H), (90, H), (90, M + 60), (0, M), (90, M - 60), (90, 0), (230, 0), t=100)); g("}", 210, s((-20, H), (120, H), (120, M + 60), (210, M), (120, M - 60), (120, 0), (-20, 0), t=100))
g("<", 330, s((340, H - 40), (20, M), (340, 40))); g(">", 330, s((-10, H - 40), (310, M), (-10, 40)))
g("+", 400, s((0, M), (400, M)), s((200, M - 200), (200, M + 200))); g("=", 400, s((0, M + 105), (400, M + 105)), s((0, M - 105), (400, M - 105)))
g("*", 280, *[s((140 - 150 * math.cos(a), H - 90 - 150 * math.sin(a)), (140 + 150 * math.cos(a), H - 90 + 150 * math.sin(a)), t=80) for a in (0, math.pi / 3, 2 * math.pi / 3)])
g("^", 340, s((0, H - 150), (170, H + 20), (340, H - 150))); g("~", 400, s((0, M - 40), (110, M + 50), (290, M - 50), (400, M + 40)))
g("'", 0, s((0, H - 170), (0, H + T / 2))); g('"', 170, s((0, H - 170), (0, H + T / 2)), s((180, H - 170), (180, H + T / 2)))
g("%", 540, c((0, H), (170, H), (170, H - 190), (0, H - 190), r=60, t=86), c((370, 190), (540, 190), (540, 0), (370, 0), r=60, t=86), s((60, -T / 2), (480, H + T / 2), t=90))
g("#", 500, *[s((x, -40), (x, H + 40), t=90) for x in (140, 360)], *[s((0, y), (500, y), t=90) for y in (180, 400)])
g("$", 460, s((460, H - 20), (0, H - 20), (0, M), (460, M), (460, 20), (0, 20), r=120, t=100), s((230, -110), (230, H + 110), t=70))
g("&", 520, s((500, -T / 2), (70, H - 130), (70, H), (340, H), (340, M + 40), (0, M - 40), (0, 0), (360, 0), (500, M - 20), r=60, t=104))
g("@", 580, s((430, 170), (430, H - 160), (170, H - 160), (170, 170), (580, 170), (580, H), (0, H), (0, -30), (520, -30), r=80, t=92))
g("×", 360, s((20, M - 170), (360, M + 170)), s((20, M + 170), (360, M - 170)))
g("°", 170, c((0, H), (170, H), (170, H - 170), (0, H - 170), r=70, t=78)); g("·", 0, dot(0, M))
# variantes impresas en las teclas
g("\ue000", 490, s((0, H), (450, H), (450, M), (90, M), r=120), s((90, M), (490, M), (490, 0), (-20, 0), r=130))
g("\ue001", 470, s((-20, H), (470, H), (470, M - 10), (-20, M - 10), r=140), dot(0, 20, 118))
g("\ue002", 480, s((-20, H), (470, H), (470, M - 10), (150, M - 10), r=140), s((-T / 2, M - 10), (150, M - 10)), dot(0, 20, 118), s((250, M - 10), (500, -T / 2)))
g("\ue003", 620, x((0, H + T / 2), (185, -T / 2)), x((430, H + T / 2), (195, -T / 2)), x((640, H + T / 2), (405, -T / 2)))

ACUTE = lambda w: s((w / 2 - 40, H + 125), (w / 2 + 90, H + 225), t=96)
for ch, base in zip("ÁÉÍÓÚ", "AEIOU"): w, sh = G[base]; g(ch, w, sh, ACUTE(w + (120 if base == "A" else 0)))
w, sh = G["N"]; g("Ñ", w, sh, s((90, H + 140), (190, H + 195), (300, H + 135), (400, H + 190), t=82))
w, sh = G["U"]; g("Ü", w, sh, dot(130, H + 165, 104), dot(360, H + 165, 104))

names, glyphs, metrics, cmap = [".notdef", "space"], {}, {}, {32: "space", 0xA0: "space"}
def outline(shape):
    pen = TTGlyphPen(None)
    polys = [] if shape is None else (list(shape.geoms) if hasattr(shape, "geoms") else [shape])
    for p in polys:
        p = orient(p.simplify(.6), -1)
        for ring in [p.exterior, *p.interiors]:
            pts = [(round(x), round(y)) for x, y in ring.coords[:-1]]
            pen.moveTo(pts[0])
            for q in pts[1:]: pen.lineTo(q)
            pen.closePath()
    return pen.glyph()

glyphs[".notdef"] = outline(None); glyphs["space"] = outline(None)
metrics[".notdef"] = (400, 0); metrics["space"] = (300, 0)
for ch, (w, sh) in G.items():
    n = f"uni{ord(ch):04X}"
    sh = skew(translate(sh, T / 2 + SIDE, T / 2), xs=SKEW, origin=(0, 0))
    names.append(n); glyphs[n] = outline(sh); cmap[ord(ch)] = n
    metrics[n] = (round(w + T + 2 * SIDE), round(sh.bounds[0]))
    low = ch.lower()
    if low != ch and len(low) == 1: cmap[ord(low)] = n

fb = FontBuilder(1000, isTTF=True)
fb.setupGlyphOrder(names); fb.setupCharacterMap(cmap); fb.setupGlyf(glyphs)
fb.setupHorizontalMetrics(metrics); fb.setupHorizontalHeader(ascent=980, descent=-220)
fb.setupNameTable({"familyName": "F75 Legend", "styleName": "Regular"})
fb.setupOS2(sTypoAscender=980, sTypoDescender=-220, usWinAscent=980, usWinDescent=220, sCapHeight=CAP, sxHeight=CAP)
fb.setupPost(italicAngle=-SKEW)
fb.font.flavor = "woff2"; fb.save(sys.argv[1])
if len(sys.argv) > 2:
    fb.font.flavor = None; fb.save(sys.argv[2])
print(len(names), "glifos")
