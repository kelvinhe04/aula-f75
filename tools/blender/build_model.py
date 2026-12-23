"""Modela el AULA F75 completo y lo exporta a GLB.

    blender -b -P tools/blender/build_model.py -- <salida.glb>

Unidades: 1 unidad = 1u = 19.05 mm. El origen es el centro del bloque de teclas
sobre la cara superior de la placa; +Y mira hacia la fila F y +Z hacia arriba
(el exportador glTF lo convierte a Y arriba).
"""
import bpy, bmesh, json, math, sys, os
import numpy as np
from mathutils import Vector, kdtree, noise

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = sys.argv[sys.argv.index("--") + 1]
LAYOUT = json.load(open(os.path.join(HERE, "../../src/data/layout.json")))
U = 19.05
mm = lambda v: v / U
COLS, ROWS = LAYOUT["cols"], LAYOUT["rows"]

# Medidas del fabricante: 322.7 x 143.2 x 43.1 mm
CASE_W, CASE_D = mm(322.7), mm(143.2)
CASE_CY = -mm(1.0)
LEDGE_Z = mm(4.8)
FRAME_Z = mm(7.0)
FRONT_H, BACK_H = mm(17.0), mm(30.5)

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene


# ------------------------------------------------------------------ utilidades
def kx(x): return x - COLS / 2
def ky(y): return ROWS / 2 - y

def link(name, mesh):
    ob = bpy.data.objects.new(name, mesh)
    scene.collection.objects.link(ob)
    return ob

def activate(ob):
    bpy.ops.object.select_all(action="DESELECT")
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob

def smooth(ob, angle=35):
    activate(ob)
    bpy.ops.object.shade_smooth_by_angle(angle=math.radians(angle))
    # el suavizado por ángulo puede quedar como modificador: se aplica
    apply_mods(ob)
    return ob

def apply_mods(ob):
    activate(ob)
    for m in list(ob.modifiers):
        bpy.ops.object.modifier_apply(modifier=m.name)
    return ob

def join(name, obs):
    bpy.ops.object.select_all(action="DESELECT")
    for o in obs: o.select_set(True)
    bpy.context.view_layer.objects.active = obs[0]
    if len(obs) > 1: bpy.ops.object.join()
    obs[0].name = name
    obs[0].data.name = name
    return obs[0]

def round_poly(pts, r, seg=6):
    """Redondea las esquinas de un polígono; r puede ser un número o una lista."""
    n, out = len(pts), []
    for i, p in enumerate(pts):
        rad = r[i] if isinstance(r, (list, tuple)) else r
        p = Vector(p); a = Vector(pts[i - 1]); b = Vector(pts[(i + 1) % n])
        if rad <= 0: out.append(tuple(p)); continue
        da, db = (a - p).normalized(), (b - p).normalized()
        half = da.angle(db) / 2
        t = min(rad / math.tan(half), (a - p).length * .49, (b - p).length * .49)
        rr = t * math.tan(half)
        c = p + (da + db).normalized() * (rr / math.sin(half))
        s, e = p + da * t - c, p + db * t - c
        ang = s.angle(e); sgn = 1 if s.x * e.y - s.y * e.x > 0 else -1
        for k in range(seg + 1):
            th = sgn * ang * k / seg
            out.append((c.x + s.x * math.cos(th) - s.y * math.sin(th),
                        c.y + s.x * math.sin(th) + s.y * math.cos(th)))
    return out

def rrect(cx, cy, w, h, r, seg=6):
    x0, x1, y0, y1 = cx - w / 2, cx + w / 2, cy - h / 2, cy + h / 2
    return round_poly([(x0, y0), (x1, y0), (x1, y1), (x0, y1)], r, seg)

def slab(name, outline, holes, z0, z1, bevel=0.0, bres=2, angle=35):
    """Pieza plana: contorno con agujeros, extruida entre z0 y z1 y con canto biselado."""
    cu = bpy.data.curves.new(name, "CURVE")
    cu.dimensions = "2D"; cu.fill_mode = "BOTH"
    for loop in [outline, *holes]:
        sp = cu.splines.new("POLY"); sp.points.add(len(loop) - 1)
        for p, (x, y) in zip(sp.points, loop): p.co = (x, y, 0, 1)
        sp.use_cyclic_u = True
    cu.extrude = max((z1 - z0) / 2 - bevel, 1e-5)
    cu.bevel_depth = bevel; cu.bevel_resolution = bres; cu.offset = -bevel
    ob = link(name, cu)
    ob.location.z = (z0 + z1) / 2
    activate(ob)
    bpy.ops.object.convert(target="MESH")
    ob = bpy.context.view_layer.objects.active
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    bm = bmesh.new(); bm.from_mesh(ob.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(ob.data); bm.free()
    ob.name = name
    return smooth(ob, angle)

def box(name, c, s, bevel=0.0, seg=2, angle=35):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
    for v in bm.verts: v.co = Vector((v.co.x * s[0] + c[0], v.co.y * s[1] + c[1], v.co.z * s[2] + c[2]))
    if bevel: bmesh.ops.bevel(bm, geom=bm.edges[:], offset=bevel, segments=seg, profile=.5, affect="EDGES", clamp_overlap=True)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    return smooth(link(name, me), angle)

def lathe(name, prof, seg=48, c=(0, 0, 0), angle=35):
    """Sólido de revolución a partir de un perfil [(radio, z)]."""
    bm = bmesh.new(); rings = []
    for r, z in prof:
        rings.append([bm.verts.new((c[0], c[1], c[2] + z))] if r < 1e-6 else
                     [bm.verts.new((c[0] + r * math.cos(2 * math.pi * i / seg), c[1] + r * math.sin(2 * math.pi * i / seg), c[2] + z)) for i in range(seg)])
    for a, b in zip(rings, rings[1:]):
        for i in range(seg):
            j = (i + 1) % seg
            q = [a[i % len(a)], a[j % len(a)], b[j % len(b)], b[i % len(b)]]
            q = [v for k, v in enumerate(q) if v not in q[:k]]
            if len(q) > 2: bm.faces.new(q)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    return smooth(link(name, me), angle)

def flat(ob, angle=50):
    """Normales por plano: las caras planas quedan planas aunque su canto sea redondo."""
    me = ob.data; co = [v.co for v in me.vertices]; area, key, touch = {}, [], [[] for _ in co]
    for f in me.polygons:
        n = f.normal; k = (round(n.x, 2), round(n.y, 2), round(n.z, 2), round(n.dot(co[f.vertices[0]]), 3)); key.append(k); area[k] = area.get(k, 0) + f.area
        for v in f.vertices: touch[v].append(f.index)
    out, lim = [None] * len(me.loops), math.cos(math.radians(angle))
    for f in me.polygons:
        for li in f.loop_indices:
            s = Vector()
            for g in touch[me.loops[li].vertex_index]:
                if me.polygons[g].normal.dot(f.normal) > lim: s += me.polygons[g].normal * area[key[g]] ** 2
            out[li] = (s if s.length > 0 else f.normal).normalized()
    for f in me.polygons: f.use_smooth = True
    me.normals_split_custom_set(out)
    return ob

def boolean(ob, cutter, op="DIFFERENCE"):
    m = ob.modifiers.new("b", "BOOLEAN"); m.operation = op; m.object = cutter; m.solver = "EXACT"
    apply_mods(ob); bpy.data.objects.remove(cutter, do_unlink=True)
    return ob


# -------------------------------------------------------------------- keycaps
# Perfil tipo OEM: alto de la tecla (mm) e inclinación de la cara superior por fila
CAP_Z = mm(6.2)
PROFILE = {0: (10.6, 9), 1: (10.6, 7), 2: (9.3, 3.5), 3: (8.9, -1.5), 4: (9.3, -6), 5: (9.6, -8)}

def cap_ring(w, d, r, cy, z, n=5, e=3):
    """Anillo rectangular redondeado con número fijo de puntos."""
    pts = []
    hw, hd = w / 2, d / 2; r = min(r, hw * .98, hd * .98)
    for (sx, sy, a0) in ((1, -1, -90), (1, 1, 0), (-1, 1, 90), (-1, -1, 180)):
        for k in range(n + 1):
            a = math.radians(a0 + 90 * k / n)
            pts.append((sx * (hw - r) + r * math.cos(a), cy + sy * (hd - r) + r * math.sin(a), z))
    out, m = [], n + 1
    for c in range(4):
        out += pts[c * m:(c + 1) * m]
        a, b = pts[(c + 1) * m - 1], pts[((c + 1) * m) % len(pts)]
        for k in range(1, e): out.append(tuple(a[i] + (b[i] - a[i]) * k / e for i in range(3)))
    return out

def keycap(name, w_u, row, convex=False):
    h, tilt = mm(PROFILE[row][0]), math.radians(PROFILE[row][1])
    W, D = w_u - mm(.95), 1 - mm(.95)
    TW, TD = W - mm(5.9), D - mm(4.3)      # cara superior
    ty = mm(.75)                            # la cara superior se retrasa: frente más tendido
    dish = 0 if convex else mm(.75)
    rings = [
        cap_ring(W, D, mm(1.1), 0, 0),
        cap_ring(W, D, mm(1.1), 0, mm(.7)),
    ]
    # paredes: conicidad con una curva leve
    for t in (.35, .7, .93):
        k = t ** .92
        rings.append(cap_ring(W + (TW + mm(.5) - W) * k, D + (TD + mm(.5) - D) * k, mm(1.1 + .9 * k), ty * k, mm(.7) + (h - mm(.7)) * t))
    # filete del borde
    for a in (25, 50, 75):
        s, c = math.sin(math.radians(a)), math.cos(math.radians(a))
        rings.append(cap_ring(TW + mm(.5) * c - mm(.1), TD + mm(.5) * c - mm(.1), mm(1.9), ty, h - mm(.55) * (1 - s)))
    top0 = len(rings)
    for t in (.94, .8, .6, .4, .2):
        rings.append(cap_ring(TW * t, TD * t, mm(1.9) * t, ty, h))

    def shape(p, i):
        x, y, z = p
        if i >= 2:
            f = min(1, max(0, (z - mm(.7)) / (h - mm(.7))))
            z += (y - ty) * math.tan(tilt) * f * f
        if i >= top0:
            z -= mm(.02)
        if i >= top0 - 1:
            if convex: z += mm(.5) * (1 - ((y - ty) / (TD / 2)) ** 2)
            else:
                rx = max(0, 1 - (abs(x) / (TW / 2)) ** 2) if w_u <= 1.3 else max(0, 1 - max(0, (abs(x) - TW / 2 + .32) / .32) ** 2)
                z -= dish * rx * (1 if i >= top0 else .15)
        return (x, y, z)

    bm = bmesh.new()
    vr = [[bm.verts.new(shape(p, i)) for p in ring] for i, ring in enumerate(rings)]
    n = len(vr[0])
    def bridge(a, b, flip=False):
        for i in range(n):
            j = (i + 1) % n
            f = [a[i], a[j], b[j], b[i]]
            bm.faces.new(f[::-1] if flip else f)
    for a, b in zip(vr, vr[1:]): bridge(a, b)
    cz = shape((0, ty, h), top0 + 4)
    cv = bm.verts.new(cz)
    for i in range(n): bm.faces.new((vr[-1][i], vr[-1][(i + 1) % n], cv))
    # cáscara interior
    wl = mm(1.35)
    inner = [cap_ring(W - 2 * wl, D - 2 * wl, mm(.8), 0, 0),
             cap_ring(TW - 1.2 * wl, TD - 1.2 * wl, mm(1), ty, h - mm(2.0))]
    iv = [[bm.verts.new((x, y, z + ((y - ty) * math.tan(tilt) if k else 0))) for x, y, z in r] for k, r in enumerate(inner)]
    bridge(vr[0], iv[0], True); bridge(iv[0], iv[1], True)
    bm.faces.new(iv[1][::-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    ob = smooth(link(name, me), 40)
    ob.location.z = CAP_Z
    activate(ob); bpy.ops.object.transform_apply(location=True)
    return ob

shapes = sorted({(k["row"], k["w"]) for k in LAYOUT["keys"] if k["id"] != "esc"})
for row, w in shapes:
    keycap(f"cap_r{row}_{int(w * 100)}", w, row, convex=(w > 6))

# --- Esc artesanal: cáscara de metal con ventanas sobre un núcleo translúcido
ESC_P = 5  # exponente de la superelipse: esquinas redondas de unos 3 mm

def esc_surface(a, b):
    """Cuerpo del Esc (mm) sobre un plano: |(a, b)| va de 0 en el centro de arriba a 1 en el borde y 2 abajo."""
    s = np.maximum((np.abs(a) ** ESC_P + np.abs(b) ** ESC_P) ** (1 / ESC_P), 1e-6); dx, dy = a / s, b / s
    C, v0, v1, e = np.array([5.75, 11.2]), np.array([5.75, 0.]), np.array([1.95, -9.9]), .18
    k = np.clip((s - 1 + e) / (2 * e), 0, 1)[..., None]
    arc = (C - e * v0) * (1 - k) ** 2 + 2 * C * k * (1 - k) + (C + e * v1) * k ** 2
    S = (s - 1)[..., None]
    rz = np.where(S < -e, C + S * v0, np.where(S > e, C + S * v1, arc)); r, z = rz[..., 0], rz[..., 1]
    f = np.clip((z - 1.3) / 9.9, 0, 1)
    y = dy * r + .75 * f
    z = z + y * math.tan(math.radians(4)) * f * f - .25 * np.clip(1 - s * s, 0, 1)
    return np.stack([dx * r, y, z], -1)

def esc_net(face, u, v):
    """Punto de una cara vista de frente (u de izquierda a derecha, v de abajo arriba) llevado al plano."""
    s = max(abs(u), abs(v)) if face == "T" else 2 - v
    a, b = {"T": (u, v), "S": (u * s, -s), "E": (s, u * s), "N": (-u * s, s), "W": (-s, -u * s)}[face]
    n = (abs(a) ** ESC_P + abs(b) ** ESC_P) ** (1 / ESC_P) or 1
    return a / n * s, b / n * s

# Ventanas y borde de abajo, calcados de las fotos de la tecla real
ESC_WINDOWS = [
    # arriba: el óvalo grande y el ojo pequeño
    [("T", -.60, .32), ("T", -.43, .70), ("T", -.06, .79), ("T", .34, .67), ("T", .66, .36), ("T", .72, 0), ("T", .64, -.36), ("T", .42, -.66), ("T", .10, -.78), ("T", -.20, -.64), ("T", -.42, -.32), ("T", -.57, .0)],
    [("T", .62, -.78), ("T", .66, -.54), ("T", .80, -.38), ("T", .90, -.44), ("T", .88, -.68), ("T", .74, -.88)],
    # delante: la medialuna baja de la cara superior y se abre en campana
    [("T", -.70, -.06), ("T", -.755, -.36), ("T", -.68, -.80), ("S", -.44, .82), ("S", -.20, .68), ("S", .0, .575), ("S", -.10, .47), ("S", -.36, .33), ("S", -.50, .22), ("S", .05, .175),
     ("S", .60, .22), ("S", .52, .36), ("S", .38, .50), ("S", .48, .66), ("S", .60, .84), ("S", .44, .87), ("S", .12, .83), ("S", -.14, .90), ("T", -.34, -.86), ("T", -.555, -.54), ("T", -.665, -.18)],
    [("W", .95, .74), ("S", -.84, .75), ("S", -.60, .66), ("S", -.27, .56), ("S", -.52, .43), ("S", -.80, .29), ("W", .97, .33)],
    # derecha: óvalo que abraza la esquina de delante, triángulo y la ranura que dobla la esquina de atrás
    [("S", .66, .50), ("S", .72, .66), ("S", .88, .82), ("E", -.96, .88), ("E", -.66, .885), ("E", -.43, .82), ("E", -.38, .66), ("E", -.50, .50), ("E", -.74, .40), ("S", .97, .365), ("S", .76, .39)],
    [("E", -.17, .72), ("E", -.10, .85), ("E", .20, .875), ("E", .50, .87), ("E", .57, .76), ("E", .52, .48), ("E", .42, .16), ("E", .33, .10), ("E", .22, .20), ("E", .02, .46)],
    [("E", .84, .87), ("E", .98, .78), ("N", -.86, .58), ("N", -.86, .32), ("E", .98, .13), ("E", .80, .13), ("E", .71, .32), ("E", .73, .64)],
    # atrás: triángulo y el óvalo que abraza la esquina
    [("N", -.60, .74), ("N", -.52, .86), ("N", -.10, .87), ("N", .17, .86), ("N", .18, .74), ("N", -.02, .48), ("N", -.30, .19), ("N", -.44, .17), ("N", -.53, .36)],
    [("N", .26, .56), ("N", .42, .74), ("N", .70, .85), ("N", .97, .87), ("W", -.82, .78), ("W", -.62, .56), ("W", -.46, .33), ("W", -.56, .27), ("W", -.76, .37), ("N", .98, .47), ("N", .62, .40), ("N", .36, .44)],
    # izquierda: la ventana grande
    [("W", -.44, .74), ("W", -.30, .86), ("W", .20, .865), ("W", .70, .855), ("W", .775, .74), ("W", .74, .40), ("W", .66, .185), ("W", .50, .185), ("W", .14, .35), ("W", -.24, .56)],
]
ESC_HEM = [("S", -.95, .02), ("S", -.5, .05), ("S", 0, .06), ("S", .5, .05), ("S", .95, .01), ("E", -.86, .03), ("E", -.62, .20), ("E", -.34, .285), ("E", -.08, .20), ("E", .14, .03), ("E", .5, .01), ("E", .92, .02),
           ("N", -.8, .03), ("N", -.4, .03), ("N", .02, .03), ("N", .26, .20), ("N", .60, .29), ("N", .95, .32), ("W", -.82, .18), ("W", -.66, .04), ("W", -.46, .05), ("W", -.18, .21), ("W", .10, .20), ("W", .40, .08), ("W", .70, .01), ("W", .95, .01)]

def esc_loop(pts, k=90):
    """Curva cerrada y suave (Catmull-Rom) por los puntos dados."""
    q = np.array([esc_net(*p) for p in pts]); t = np.linspace(0, 1, k, endpoint=False)[:, None]; out = []
    for i in range(len(q)):
        p0, p1, p2, p3 = q[i - 1], q[i], q[(i + 1) % len(q)], q[(i + 2) % len(q)]
        out.append(.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t ** 2 + (3 * p1 - p0 - 3 * p2 + p3) * t ** 3))
    return np.concatenate(out)

def esc_core():
    n = 80; th = np.arange(n) * 2 * math.pi / n; th = th + .19 * np.sin(4 * th)  # más puntos en las esquinas
    def flange(r, z, p):
        c, s = np.cos(th), np.sin(th); k = r / (np.abs(c) ** p + np.abs(s) ** p) ** (1 / p); return np.stack([c * k, s * k, np.full(n, z)], -1)
    def body(s):
        c, q = np.cos(th), np.sin(th); k = s / (np.abs(c) ** ESC_P + np.abs(q) ** ESC_P) ** (1 / ESC_P); return esc_surface(c * k, q * k)
    outer = [flange(9.05, 0, 16), flange(9.05, .5, 16), flange(8.75, 1.0, 12), flange(8.2, 1.3, 8)] + [body(s) for s in (1.94, 1.75, 1.5, 1.27, 1.15, 1.06, .98, .9, .8, .66, .48, .28, .1)]
    inner = [flange(7.7, 0, 16)] + [body(s) * [.84, .84, .82] for s in (1.6, 1.15, .8)]
    bm = bmesh.new(); rings = [[bm.verts.new([mm(c) for c in p]) for p in ring] for ring in outer]; inn = [[bm.verts.new([mm(c) for c in p]) for p in ring] for ring in inner]
    def bridge(a, b):
        for i in range(n): bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]))
    for a, b in zip(rings, rings[1:]): bridge(a, b)
    bm.faces.new(rings[-1]); bridge(inn[0], rings[0])
    for a, b in zip(inn, inn[1:]): bridge(b, a)
    bm.faces.new(inn[-1][::-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new("esc_core"); bm.to_mesh(me); bm.free()
    for v in me.vertices: v.co.z += CAP_Z
    return smooth(link("esc_core", me), 40)
esc_core()

def esc_metal(step=.034, thick=1.65, reach=.55, sink=.3, voxel=.265, soft=7):
    """Infla la cáscara entre ventana y ventana: ancha y gorda donde hay sitio, fina donde se estrecha."""
    loops = [esc_loop(w) for w in ESC_WINDOWS]; hem = esc_loop(ESC_HEM)
    line = np.concatenate([*loops, hem]); line3 = esc_surface(line[:, 0], line[:, 1])
    m = int(2.1 / step); g = np.arange(-m, m + 1) * step; A, B = np.meshgrid(g, g, indexing="ij"); ab = np.stack([A.ravel(), B.ravel()], -1)
    def inside(poly, p):
        x, y = p[:, 0], p[:, 1]; hit = np.zeros(len(p), bool)
        for (x0, y0), (x1, y1) in zip(poly, np.roll(poly, -1, 0)):
            c = (y0 > y) != (y1 > y); hit ^= c & (x < (x1 - x0) * (y - y0) / ((y1 - y0) or 1e-12) + x0)
        return hit
    metal = inside(hem, ab)
    for w in loops: metal &= ~inside(w, ab)
    P = esc_surface(ab[:, 0], ab[:, 1]); d = np.empty(len(P)); near = np.empty(len(P), int)
    for i in range(0, len(P), 400):
        q = ((P[i:i + 400, None].astype(np.float32) - line3[None].astype(np.float32)) ** 2).sum(-1); near[i:i + 400] = q.argmin(1); d[i:i + 400] = np.sqrt(q.min(1))
    d = np.where(metal, d, -d); src = line[near]
    n = 2 * m + 1; c = np.arange(n * n).reshape(n, n); v = np.stack([c[:-1, :-1], c[1:, :-1], c[1:, 1:], c[:-1, 1:]], -1).reshape(-1, 4)
    tris = np.concatenate([v[:, [0, 1, 2]], v[:, [0, 2, 3]]]); tris = tris[(np.abs(d)[tris] < 9).all(1) & (d[tris].max(1) > -.4)].tolist()
    pts, field, base = [tuple(p) for p in ab], list(d), [tuple(p) for p in src]
    # Se corta la malla a lo largo de varias curvas paralelas al borde: la pared sube lisa, sin dientes
    for level, tol in ((0., .07), (.07, .025), (.2, .05), (.42, .07)):
        for i, f in enumerate(field):
            if abs(f - level) < tol and f > (0 if level else -9) and f not in (0., .07, .2):
                q, o = np.array(pts[i]), np.array(base[i]); pts[i] = tuple(o + (q - o) * (level / f if f else 0)); field[i] = level
        cut, new = {}, []
        def cross(i, j):
            key = (min(i, j), max(i, j))
            if key not in cut:
                k = (level - field[i]) / (field[j] - field[i]); mix = lambda l: tuple(np.array(l[i]) + (np.array(l[j]) - np.array(l[i])) * k)
                cut[key] = len(pts); pts.append(mix(pts)); base.append(mix(base)); field.append(level)
            return cut[key]
        for tri in tris:
            f = [field[k] - level for k in tri]
            if max(f) <= 0 or min(f) >= 0:
                if level or max(f) > 0: new.append(tri)
                continue
            up, lo = [], []
            for k in range(3):
                i, j, fi, fj = tri[k], tri[(k + 1) % 3], f[k], f[(k + 1) % 3]
                if fi >= 0: up.append(i)
                if fi <= 0: lo.append(i)
                if fi * fj < 0: x = cross(i, j); up.append(x); lo.append(x)
            for poly in (up, lo) if level else (up,):
                for k in range(1, len(poly) - 1): new.append([poly[0], poly[k], poly[k + 1]])
        tris = new
    tris = np.array(tris); used, tris = np.unique(tris, return_inverse=True); tris = tris.reshape(-1, 3)
    ab, field = np.array(pts)[used], np.array(field)[used]; P = esc_surface(ab[:, 0], ab[:, 1]); N = len(P)
    h = 1e-3; ex, ey = np.array([h, 0]), np.array([0, h]); S = lambda o: esc_surface(ab[:, 0] + o[0], ab[:, 1] + o[1])
    nrm = np.cross(S(ex) - S(-ex), S(ey) - S(-ey)); nrm /= np.linalg.norm(nrm, axis=1, keepdims=True)
    # membrana: laplaciano(u) = (u - 1) / alcance², con u = 0 en los bordes
    I, J, Wt, M = [], [], [], np.zeros(N)
    for k in range(3):
        a, b, c = tris[:, k], tris[:, (k + 1) % 3], tris[:, (k + 2) % 3]; e1, e2 = P[a] - P[c], P[b] - P[c]
        ar = np.maximum(np.linalg.norm(np.cross(e1, e2), axis=1), 1e-9); I.append(a); J.append(b); Wt.append(np.clip((e1 * e2).sum(1) / ar, .02, 20) / 2); np.add.at(M, c, ar / 6)
    I, J, Wt = map(np.concatenate, (I, J, Wt)); M /= reach ** 2; free = field > 0
    diag = M + np.bincount(I, Wt, N) + np.bincount(J, Wt, N)
    def L(u): return (diag * u - np.bincount(I, Wt * u[J], N) - np.bincount(J, Wt * u[I], N)) * free
    u = np.zeros(N); r = M * free; z = r / diag; p = z.copy(); rz = r @ z
    for _ in range(900):
        q = L(p); al = rz / (p @ q); u += al * p; r = r - al * q; z = r / diag; new = r @ z
        if new < 1e-16: break
        p = z + p * new / rz; rz = new
    k = np.sqrt(np.clip(u, 0, 1)); Q = P + nrm * (-sink + (thick + sink) * k)[:, None]
    # cuernos en las esquinas de arriba y la gota que asoma por detrás a la izquierda
    s = (np.abs(ab) ** ESC_P).sum(1) ** (1 / ESC_P); dr = ab / np.maximum(s, 1e-6)[:, None]; diag2 = (2 * np.abs(dr[:, 0] * dr[:, 1]) / np.maximum((dr ** 2).sum(1), 1e-6)) ** 4
    out = np.stack([dr[:, 0], dr[:, 1], np.zeros(N)], -1) / np.linalg.norm(dr, axis=1, keepdims=True).clip(1e-6)
    for sx, sy, up, push, at, wide in ((-1, -1, .6, .15, 1.0, .34), (-1, 1, .4, .5, 1.04, .24), (1, -1, .4, .15, 1.0, .32), (1, 1, .3, .15, 1.0, .32), (-1, 1, .35, 1.3, 1.62, .15)):
        w = diag2 * (dr[:, 0] * sx > 0) * (dr[:, 1] * sy > 0) * np.exp(-((s - at) / wide) ** 2) * k
        Q += out * (w * push)[:, None]; Q[:, 2] += w * up
    # Se cierra con una cara interior y se rehace con una malla pareja: así el alisado no deja ondas en los reflejos
    e = np.concatenate([tris[:, [0, 1]], tris[:, [1, 2]], tris[:, [2, 0]]]); have = set(map(tuple, e.tolist())); rim = [(i, j) for i, j in e.tolist() if (j, i) not in have]
    back = P - nrm * 1.1; faces = tris.tolist() + (tris[:, ::-1] + N).tolist() + [(j, i, i + N, j + N) for i, j in rim]
    me = bpy.data.meshes.new("esc_metal"); me.from_pydata(np.concatenate([Q, back]).tolist(), [], faces); me.update(); ob = link("esc_metal", me)
    for kind, kw in (("REMESH", dict(mode="VOXEL", voxel_size=voxel)), ("SMOOTH", dict(factor=.5, iterations=soft))):
        o = ob.modifiers.new("m", kind)
        for k, v in kw.items(): setattr(o, k, v)
        apply_mods(ob)
    # lo que queda dentro del núcleo no se ve: fuera
    tree = kdtree.KDTree(N)
    for i, q in enumerate(P): tree.insert(q, i)
    tree.balance(); bm = bmesh.new(); bm.from_mesh(ob.data); gone = []
    for v in bm.verts:
        q, i, _ = tree.find(v.co)
        if (v.co - q).dot(Vector(nrm[i])) < -.45: gone.append(v)
    bmesh.ops.delete(bm, geom=gone, context="VERTS"); bm.to_mesh(ob.data); bm.free()
    for v in ob.data.vertices: v.co = (mm(v.co.x), mm(v.co.y), mm(v.co.z) + CAP_Z)
    return smooth(ob, 180)
esc_metal()


# ------------------------------------------------------------------- switches
def switch_parts(prefix, hi):
    """LEOBOG Reaper: carcasa crema, vástago lima con paredes laterales y difusor."""
    s = 3 if hi else 1; b = mm(.35) if hi else mm(.3)
    T = {}
    # carcasa inferior
    low = [box("l1", (0, 0, -mm(2.4)), (mm(13.8), mm(13.8), mm(5.0)), b, s),
           box("l2", (0, 0, mm(.45)), (mm(15.6), mm(15.6), mm(.9)), mm(.25), s)]
    if hi:
        # cavidad con el asiento del resorte y los rieles del vástago
        for o in low: boolean(o, box("c", (0, 0, 0), (mm(11.4), mm(11.4), mm(7.8)), mm(.4), 2))
        low += [lathe("l6", [(mm(2.7), -mm(3.95)), (mm(3.25), -mm(3.95)), (mm(3.25), -mm(2.7)), (mm(2.7), -mm(2.7)), (mm(2.7), -mm(3.95))], 40),
                *[box("l7", (sx * mm(4.9), sy * mm(1.9), -mm(2.0)), (mm(1.8), mm(.8), mm(4.0)), mm(.12), 1) for sx in (-1, 1) for sy in (-1, 1)]]
        low += [lathe("l3", [(0, -mm(8.3)), (mm(1.5), -mm(8.3)), (mm(1.95), -mm(7.8)), (mm(1.95), -mm(4.8))], 32),
                lathe("l4", [(0, -mm(7.4)), (mm(.7), -mm(7.4)), (mm(.85), -mm(7.1)), (mm(.85), -mm(4.8))], 20, (mm(5.08), 0, 0)),
                lathe("l5", [(0, -mm(7.4)), (mm(.7), -mm(7.4)), (mm(.85), -mm(7.1)), (mm(.85), -mm(4.8))], 20, (-mm(5.08), 0, 0))]
    T["bottom"] = join(prefix + "_bottom", low)
    # carcasa superior: tronco de pirámide con hueco para el vástago
    def frustum(name, z0, z1, w0, d0, w1, d1, r, cy1=0):
        bm = bmesh.new()
        A = [bm.verts.new((x, y, z0)) for x, y in rrect(0, 0, w0, d0, r, 3 if hi else 1)]
        B = [bm.verts.new((x, y, z1)) for x, y in rrect(0, cy1, w1, d1, r, 3 if hi else 1)]
        n = len(A)
        for i in range(n): bm.faces.new((A[i], A[(i + 1) % n], B[(i + 1) % n], B[i]))
        bm.faces.new(A[::-1]); bm.faces.new(B)
        me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
        ob = link(name, me)
        if hi:
            m = ob.modifiers.new("b", "BEVEL"); m.width = mm(.3); m.segments = 3; m.limit_method = "ANGLE"; m.angle_limit = math.radians(40)
            apply_mods(ob)
        return smooth(ob)
    top = frustum("t", mm(.9), mm(6.4), mm(13.9), mm(13.9), mm(10.6), mm(9.4), mm(.9))
    boolean(top, box("c", (0, mm(.1), mm(4)), (mm(7.5), mm(6.2), mm(8)), 0))
    if hi: boolean(top, box("c", (0, 0, mm(1.4)), (mm(11.4), mm(11.4), mm(3.6)), 0))
    # ventana del difusor hacia el usuario (LED al sur)
    boolean(top, box("c", (0, -mm(6.2), mm(2.6)), (mm(7.6), mm(4.4), mm(3.0)), 0))
    if hi:
        ribs = [box("c", (sx * mm(6.6), 0, mm(3.0)), (mm(1.6), mm(2.2), mm(4.4)), mm(.2), 2) for sx in (-1, 1)]
        top = join("t", [top, *ribs])
    smooth(top); top.name = top.data.name = prefix + "_top"; T["top"] = top
    # difusor con estrías
    dif = [box("d", (0, -mm(5.5), mm(2.55)), (mm(7.4), mm(1.9), mm(2.8)), mm(.25), s)]
    if hi:
        dif += [box("d", (mm(-3.2 + i * .533), -mm(6.35), mm(2.5)), (mm(.26), mm(.5), mm(2.3)), mm(.08), 1) for i in range(13)]
    T["diffuser"] = join(prefix + "_diffuser", dif)
    # vástago: cruz MX dentro de una caja abierta por delante y por detrás
    st = [box("s", (0, 0, mm(8.2)), (mm(4.05), mm(1.25), mm(3.6)), mm(.12), s),
          box("s", (0, 0, mm(8.2)), (mm(1.15), mm(4.05), mm(3.6)), mm(.12), s),
          box("s", (-mm(3.1), 0, mm(8.0)), (mm(.9), mm(5.4), mm(3.6)), mm(.15), s),
          box("s", (mm(3.1), 0, mm(8.0)), (mm(.9), mm(5.4), mm(3.6)), mm(.15), s),
          box("s", (0, 0, mm(5.6)), (mm(7.1), mm(5.5), mm(1.8)), mm(.2), s)]
    if hi:
        st += [box("s", (0, 0, mm(3.4)), (mm(6.6), mm(5.0), mm(3.2)), mm(.25), s),
               lathe("s", [(mm(1.75), -mm(3.4)), (mm(1.95), -mm(3.0)), (mm(1.95), mm(2.2))], 32),
               lathe("s", [(0, -mm(3.4)), (mm(1.75), -mm(3.4))], 32),
               box("s", (mm(2.4), mm(2.4), mm(1.0)), (mm(1.0), mm(.8), mm(2.6)), mm(.15), s),
               box("s", (-mm(2.4), mm(2.4), mm(1.0)), (mm(1.0), mm(.8), mm(2.6)), mm(.15), s)]
    T["stem"] = join(prefix + "_stem", st)
    # patas de cobre
    T["pins"] = join(prefix + "_pins", [box("p", (mm(3.81), -mm(2.54), -mm(6.2)), (mm(1.2), mm(.25), mm(3.4)), 0),
                                        box("p", (-mm(2.54), -mm(5.08), -mm(6.2)), (mm(1.2), mm(.25), mm(3.4)), 0)])
    return T

lo = switch_parts("sw", False)
hi = switch_parts("hs", True)

# resorte y lámina de contacto del switch grande
def spring(name, r, wire, z0, z1, turns, seg=22, ring=8):
    bm = bmesh.new(); prev = None; N = int(turns * seg)
    for i in range(N + 1):
        t = i / N; a = 2 * math.pi * turns * t
        # espiras juntas en los extremos, como en un resorte real
        e = .5 - .5 * math.cos(math.pi * t); tz = t * .55 + e * .45
        c = Vector((r * math.cos(a), r * math.sin(a), z0 + (z1 - z0) * tz)); rad = Vector((math.cos(a), math.sin(a), 0))
        cur = [bm.verts.new(c + rad * wire * math.cos(2 * math.pi * k / ring) + Vector((0, 0, wire * math.sin(2 * math.pi * k / ring)))) for k in range(ring)]
        if prev:
            for k in range(ring): bm.faces.new((prev[k], prev[(k + 1) % ring], cur[(k + 1) % ring], cur[k]))
        prev = cur
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    return smooth(link(name, me), 180)
spring("hs_spring", mm(2.35), mm(.17), -mm(3.6), mm(1.6), 11)
join("hs_leaf", [box("f", (0, mm(4.3), -mm(.4)), (mm(5.0), mm(.22), mm(4.6)), mm(.05), 1),
                 box("f", (mm(1.6), mm(3.85), mm(.9)), (mm(1.0), mm(.8), mm(.9)), mm(.2), 2),
                 box("f", (-mm(1.6), mm(3.85), mm(.9)), (mm(1.0), mm(.8), mm(.9)), mm(.2), 2),
                 box("f", (0, mm(4.9), -mm(.6)), (mm(3.2), mm(.22), mm(4.0)), mm(.05), 1)])


# -------------------------------------------------------------------- carcasa
def bottom_plane(y):
    """Altura del plano inferior: la cuña sube el fondo del teclado."""
    t = (y - (CASE_CY - CASE_D / 2)) / CASE_D
    return LEDGE_Z - (FRONT_H + (BACK_H - FRONT_H) * t)

def shear(ob, z_top, off=0.0, thick=None):
    """Lleva la cara de abajo de una pieza recta al plano inclinado del fondo."""
    zs = [v.co.z for v in ob.data.vertices]; z0, z1 = min(zs), max(zs)
    for v in ob.data.vertices:
        p = bottom_plane(v.co.y) + off
        top = z_top if thick is None else p + thick
        v.co.z = p + (v.co.z - z0) / (z1 - z0) * (top - p)
    smooth(ob, 40)
    return ob

outer = rrect(0, CASE_CY, CASE_W, CASE_D, mm(8), 12)
WALL = mm(3.2)
CAVITY = rrect(0, CASE_CY, CASE_W - 2 * WALL, CASE_D - 2 * WALL, mm(5), 10)

walls = slab("walls", outer, [CAVITY], -mm(20), LEDGE_Z - mm(.5), mm(.9), 4)
shear(walls, LEDGE_Z - mm(.5))

# panel de puertos atrás, a la izquierda del teclado
PORT_X, PORT_W, PORT_H = -mm(82), mm(69), mm(15)
back_y = CASE_CY + CASE_D / 2
PORT_Z = LEDGE_Z - mm(16.2)
def xz_slab(name, outline, holes, y0, y1, bevel):
    """Como slab(), pero mirando hacia atrás (+Y)."""
    ob = slab(name, outline, holes, y0, y1, bevel)
    for v in ob.data.vertices:
        x, y, z = v.co; v.co = (x, z, y)
    ob.data.flip_normals()
    return smooth(ob)
boolean(walls, xz_slab("cut", rrect(PORT_X, PORT_Z, PORT_W, PORT_H, mm(2), 6), [], back_y - mm(9), back_y + mm(3), 0))
flat(smooth(walls, 40))

FLOOR_IN = mm(2.6)
def foot_well(sx): return rrect(sx * mm(118), CASE_CY + CASE_D / 2 - mm(29), mm(33), mm(35), mm(1.5), 4)
floor = slab("floor", rrect(0, CASE_CY, CASE_W - 2 * FLOOR_IN, CASE_D - 2 * FLOOR_IN, mm(6), 12),
             [foot_well(-1), foot_well(1)], 0, mm(3.4), mm(.9), 4)
shear(floor, 0, -mm(1.1), mm(3.4))
wells = [shear(slab("w", foot_well(s), [], 0, mm(.8), 0), 0, mm(2.2), mm(.8)) for s in (-1, 1)]
join("case_bottom", [walls, floor, *wells])

# marco superior: escalón exterior + marco elevado con las ventanas de las teclas
G = .035
def win(x0, y0, x1, y1): return rrect((kx(x0) + kx(x1)) / 2, (ky(y0) + ky(y1)) / 2, x1 - x0 + 2 * G, y1 - y0 + 2 * G, mm(1.2), 5)
a, bb = 1 / 3, 2 / 3
main = round_poly([(kx(0) - G, ky(6.3) - G), (kx(12.5) + G, ky(6.3) - G), (kx(12.5) + G, ky(5.3) - G), (kx(13) - G, ky(5.3) - G),
                   (kx(13) - G, ky(6.3) - G), (kx(16) + G, ky(6.3) - G), (kx(16) + G, ky(1.3) + G), (kx(0) - G, ky(1.3) + G)], mm(1.2), 5)
BAR = rrect(kx(1.5), ky(.5), mm(2.2), mm(17), mm(1.05), 5)
KNOB = (kx(15.52), ky(.5))
def circle(c, r, n=48): return [(c[0] + r * math.cos(2 * math.pi * i / n), c[1] + r * math.sin(2 * math.pi * i / n)) for i in range(n)]
windows = [win(0, 0, 1, 1), win(2, 0, 6, 1), win(6 + a, 0, 10 + a, 1), win(10 + bb, 0, 14 + bb, 1), main, BAR]
STEP = mm(2.7)
frame = slab("frame", rrect(0, CASE_CY, CASE_W - 2 * STEP, CASE_D - 2 * STEP, mm(6), 12), windows, mm(-.6), FRAME_Z, mm(.6), 3)
ledge = slab("ledge", rrect(0, CASE_CY, CASE_W - mm(.5), CASE_D - mm(.5), mm(7.8), 12),
             [rrect(0, CASE_CY, CASE_W - 2 * STEP - mm(2), CASE_D - 2 * STEP - mm(2), mm(5), 12)], LEDGE_Z - mm(.35), LEDGE_Z + mm(.75), mm(.35), 3)
join("case_top", [frame, ledge])
slab("lightbar", rrect(kx(1.5), ky(.5), mm(1.9), mm(16.7), mm(.9), 5), [], FRAME_Z - mm(2), FRAME_Z - mm(.25), mm(.15), 2)

# puertos, medidos sobre la foto: x desde la izquierda del panel visto desde atrás, y desde arriba
def port(x, y, w, h, r, seg=8): return rrect(PORT_X + PORT_W / 2 - mm(x), PORT_Z + PORT_H / 2 - mm(y), mm(w), mm(h), mm(r), seg)
def plate(name, outline, holes, y0, y1, bevel=.0): return flat(xz_slab(name, outline, holes, back_y + mm(y0), back_y + mm(y1), mm(bevel)))
PIN = (12.75, 8.45, 12.3, 5.1)   # hueco del receptor
PILL = (35.15, 8.45, 14.5, 6.6)  # ranura del interruptor
BAY = (55.6, 8.45, 14.4, 8.4)    # hueco del USB-C
CEN = (55.3, 8.35)
panel = [plate("p", rrect(PORT_X, PORT_Z, PORT_W - mm(.44), PORT_H - mm(.44), mm(1.8), 8), [port(PIN[0], PIN[1], 15.8, 8.1, .8), port(*PILL, 3.28, 14), port(*BAY, 1.4)], -3.2, -.25, .42),
         # escalón alrededor del receptor
         plate("p", port(PIN[0], PIN[1], 16.4, 8.7, .8), [port(*PIN, .3)], -2.6, -1.55, .16)]
join("ports_panel", panel)
inner = [plate("i", rrect(PORT_X, PORT_Z, PORT_W + mm(2.4), PORT_H + mm(2.4), mm(2), 4), [port(PIN[0], PIN[1], 13, 5.8, .4), port(*CEN, 9.8, 4, 1.8)], -4.4, -3.25),  # tapa la ranura entre panel y carcasa
         plate("i", port(PIN[0], PIN[1], 13.6, 6.4, .5), [port(*PIN, .3)], -15, -2.4), plate("i", port(PIN[0], PIN[1], 13.6, 6.4, .5), [], -15.6, -15),
         plate("i", port(PILL[0], PILL[1], 15.4, 7.4, 3.6), [], -3.8, -3.1),
         plate("i", port(BAY[0], BAY[1], 15.2, 9.2, 1.6), [port(*CEN, 9.3, 3.5, 1.7)], -2.9, -1.75),
         plate("i", port(*CEN, 10.4, 4.6, 1.8), [], -8.8, -8.2), plate("i", port(*CEN, 6.7, .75, .1, 2), [], -8.4, -2.6, .08)]
join("ports_inner", inner)
flat(xz_slab("ports_metal", port(*CEN, 9.3, 3.5, 1.72, 12), [port(*CEN, 8.5, 2.7, 1.33, 12)], back_y - mm(8.3), back_y - mm(1.25), mm(.13)))
# interruptor: dos lomos con un valle en medio, puesto en 2.4G
tog = xz_slab("ports_toggle", port(37.0, 8.45, 9.3, 4.7, 2.33, 14), [], back_y - mm(3.4), back_y - mm(.55), mm(.55))
bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=48, radius1=mm(1.35), radius2=mm(1.35), depth=mm(9))
me = bpy.data.meshes.new("valley"); bm.to_mesh(me); bm.free(); valley = link("valley", me); valley.location = (PORT_X + PORT_W / 2 - mm(37.0), back_y - mm(.35), PORT_Z + PORT_H / 2 - mm(8.45))
boolean(tog, valley); flat(smooth(tog, 30))

# patas plegables: una pequeña dentro de la grande; el origen queda en la bisagra para poder abrirlas
for s, n in ((-1, "l"), (1, "r")):
    fy = CASE_CY + CASE_D / 2 - mm(16); fx = s * mm(118); L = mm(25.8); T = mm(1.1)
    def frame_u(w, y0, y1, side, tip): return round_poly([(-w / 2, y0), (w / 2, y0), (w / 2, y1), (w / 2 - side, y1), (w / 2 - side, y0 + tip), (-w / 2 + side, y0 + tip), (-w / 2 + side, y1), (-w / 2, y1)],
                                                         [mm(.5), mm(.5), mm(.5), mm(.3), mm(1), mm(1), mm(.3), mm(.5)], 5)
    big = slab("f", frame_u(mm(30.4), -L, mm(1.4), mm(2.9), mm(3.5)), [], -T, T, mm(.22), 2)
    small = slab("f", frame_u(mm(23.6), -mm(17.6), -mm(1.6), mm(2.7), mm(3.5)), [], -T, T * .75, mm(.22), 2)
    axle = box("f", (0, mm(.1), 0), (mm(25.5), mm(1.8), mm(1.8)), mm(.4), 2); arm = [box("f", (k * mm(10.45), -mm(2.6), 0), (mm(2.6), mm(3.4), mm(1.7)), mm(.25), 2) for k in (-1, 1)]
    ob = join("foot_" + n, [flat(o) for o in (big, small, axle, *arm)])
    pad = flat(slab("footpad_" + n, rrect(0, -L / 2 - mm(.6), mm(25), L - mm(5), mm(.8), 3), [], -mm(.2), mm(.7), mm(.05), 1))
    slope = math.atan((BACK_H - FRONT_H) / CASE_D)
    for o in (ob, pad): o.location = (fx, fy, bottom_plane(fy) + mm(.4)); o.rotation_euler.x = -slope

# gomas y placa de identificación
def on_bottom(ob, off, th): return shear(ob, 0, off - th, th)
rub = [on_bottom(slab("r", rrect(sx * mm(146), CASE_CY + CASE_D / 2 - mm(31), mm(6.4), mm(36), mm(3.1), 8), [], 0, mm(1), mm(.3), 2), -mm(1.0), mm(1.2)) for sx in (-1, 1)]
rub += [on_bottom(slab("r", rrect(sx * mm(131), CASE_CY - CASE_D / 2 + mm(15), mm(38), mm(7), mm(3.4), 8), [], 0, mm(1), mm(.3), 2), -mm(1.0), mm(1.2)) for sx in (-1, 1)]
join("rubber", rub)
on_bottom(slab("label", rrect(0, CASE_CY - mm(1), mm(85), mm(43), mm(2.4), 8), [], 0, mm(.5), mm(.12), 2), -mm(1.05), mm(.35))

# perilla de aluminio
kc = (KNOB[0], KNOB[1], FRAME_Z)
R = mm(10.6)
lathe("knob", [(R * .93, 0), (R, mm(.5)), (R, mm(10.6)), (R - mm(.9), mm(11.8)), (R - mm(1.7), mm(11.9)), (R - mm(2.2), mm(11.3)), (R - mm(2.2), mm(10.4))], 96, kc, 28)
lathe("knob_cap", [(R - mm(2.15), mm(10.6)), (R - mm(2.6), mm(10.9)), (mm(3), mm(10.7)), (0, mm(10.7))], 64, kc)
lathe("knob_base", [(R + mm(.9), mm(.02)), (R + mm(.5), mm(.5)), (R * .8, mm(.5))], 64, kc)


# ----------------------------------------------------------- capas internas
IN_W, IN_D = CASE_W - 2 * WALL - mm(3), CASE_D - 2 * WALL - mm(3)
inner_o = rrect(0, CASE_CY, IN_W, IN_D, mm(3.5), 6)
def cut14(s, extra=0): return [rrect(kx(k["x"]), ky(k["y"]), mm(s), mm(s + extra), mm(.4), 1) for k in LAYOUT["keys"]]

# placa con cortes de flexión entre filas
flex = [rrect(kx(x), ky(y), mm(26), mm(1.1), mm(.5), 2) for y in (1.15,) for x in (3, 6.2, 9.5, 12.6)]
tabs = []
slab("plate", inner_o, cut14(14.0) + flex, -mm(1.5), 0, mm(.12), 1)
# hojas de resorte del montaje gasket
leaf = []
for x in (-6.2, -2.1, 2.1, 6.2):
    for sy in (-1, 1):
        y = CASE_CY + sy * (IN_D / 2 + mm(1.2))
        leaf.append(box("g", (x, y, -mm(.75)), (mm(24), mm(5), mm(2.6)), mm(.5), 2))
join("gaskets", leaf)
slab("foam_plate", rrect(0, CASE_CY, IN_W - mm(2), IN_D - mm(2), mm(3), 6), cut14(14.6), -mm(4.9), -mm(1.6), mm(.3), 1)
slab("ixpe", rrect(0, CASE_CY, IN_W - mm(2.4), IN_D - mm(2.4), mm(3), 6), [circle((kx(k["x"]), ky(k["y"])), mm(2.1), 10) for k in LAYOUT["keys"]], -mm(5.4), -mm(4.95), 0, 1)
slab("pet", rrect(0, CASE_CY, IN_W - mm(2.4), IN_D - mm(2.4), mm(3), 6), [circle((kx(k["x"]), ky(k["y"])), mm(2.1), 10) for k in LAYOUT["keys"]], -mm(5.6), -mm(5.45), 0, 1)

# PCB de 1.2 mm, ranurada tecla por tecla
slots = [rrect(kx(k["x"]), ky(k["y"]) + mm(8.7), mm(9), mm(.8), mm(.35), 2) for k in LAYOUT["keys"] if k["row"] not in (0,)]
slab("pcb", rrect(0, CASE_CY, IN_W - mm(1), IN_D - mm(1), mm(3), 6), slots + [circle((kx(k["x"]), ky(k["y"])), mm(2.0), 10) for k in LAYOUT["keys"]], -mm(6.9), -mm(5.7), mm(.06), 1)
chips = [box("c", (kx(x), ky(y), -mm(7.5)), (mm(w), mm(d), mm(1.2)), mm(.12), 1) for x, y, w, d in ((8.0, 1.15, 9, 9), (4.6, 1.15, 6, 6), (11.3, 1.15, 5, 4), (13.6, 1.15, 7, 3))]
join("pcb_chips", chips)
join("sockets", [box("c", (kx(k["x"]) + mm(.6), ky(k["y"]) - mm(3.8), -mm(7.8)), (mm(9.6), mm(4.2), mm(1.8)), mm(.3), 1) for k in LAYOUT["keys"]])
# LED de cada tecla: hacia el usuario
bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
for v in bm.verts: v.co = Vector((v.co.x * mm(3.4), v.co.y * mm(2.8) - mm(5.0), v.co.z * mm(.8) - mm(5.3)))
me = bpy.data.meshes.new("led"); bm.to_mesh(me); bm.free(); smooth(link("led", me))

slab("foam_bottom", rrect(0, CASE_CY, IN_W - mm(2), IN_D - mm(2), mm(3), 6), [], -mm(9.6), -mm(7.6), mm(.4), 2)
# silicona con nervios
sil = [slab("s", rrect(0, CASE_CY, IN_W - mm(2), IN_D - mm(2), mm(3), 6), [], -mm(11), -mm(9.7), mm(.35), 2)]
for i in range(33): sil.append(box("s", (-IN_W / 2 + mm(8) + i * (IN_W - mm(16)) / 32, CASE_CY, -mm(9.6)), (mm(1.2), IN_D - mm(10), mm(1)), mm(.3), 1))
for o in (join("silicone", sil), bpy.data.objects["foam_bottom"]):
    boolean(o, box("cut", (PORT_X, IN_D / 2, -mm(9)), (PORT_W + mm(5), mm(26), mm(8)), 0)); smooth(o)
box("battery", (mm(28), CASE_CY + mm(33), -mm(14.6)), (mm(92), mm(38), mm(6)), mm(1.6), 3)


# ------------------------------------------------------------------ exportar
for ob in scene.objects:
    if ob.type == "MESH":
        ob.data.materials.clear()
        for uv in list(ob.data.uv_layers): ob.data.uv_layers.remove(uv)
total = 0
for ob in sorted(scene.objects, key=lambda o: o.name):
    ob.data.calc_loop_triangles(); t = len(ob.data.loop_triangles); total += t
    xs = [(ob.matrix_world @ v.co) for v in ob.data.vertices]
    print(f"  {ob.name:14s} tris={t:6d}  z[{min(v.z for v in xs) * U:7.2f},{max(v.z for v in xs) * U:7.2f}] mm")
print("TOTAL", total, "objetos", len(scene.objects))
bpy.ops.object.select_all(action="SELECT")
bpy.ops.export_scene.gltf(filepath=OUT, export_format="GLB", export_yup=True, export_materials="NONE", export_apply=True, export_normals=True)
