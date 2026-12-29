# Builds src/monsters.js (the four monsters, the bosses and what they throw) at the animals' density: 3 art cells per game pixel.
# Drawn from shapes, in the style of the owner's animal picture: the same ink edge, tall shiny eyes, blush, flat soft shading.
# Usage: python tools/monsters/make.py [sheet.png]     (needs Pillow + numpy; the game itself only reads src/monsters.js)
import os, sys
import numpy as np
from PIL import Image, ImageDraw
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.join(HERE, '..', '..')
INK, WHITE, BLUSH, RED, TONGUE = '36121c', 'fffaf5', 'ff8f86', 'd8343c', 'f0707c'
# ramps: light, base, shade, deep
DIRT = ['dcc4a0', 'b89c7a', '94785e', '6e5546']; MOLD = ['d4f49a', '8edb6c', '55b862', '2f8a5c']; BUG = ['9a96c0', '66628e', '494570', '342f54']
CORAL = ['ffc2a0', 'ff966e', 'e66c50', 'b8463e']; BLUE = ['8ccfff', '4f9ff0', '3a78d2', '2a56a4']; TOWEL = ['8df0a0', '42c878', '279a62', '18704e']
ANGRY = ['ff9c88', 'f4504c', 'cc2f40', '94203a']; ANGRY2 = ['ffc0c8', 'f6808e', 'd85470', 'a43858']; SOAK = ['ffe2ee', 'ffb2ce', 'ee86b0', 'c45c90']; SOAK2 = ['f2e2ff', 'd2b4fa', 'ac88e2', '8060bc']
WING = ['f4fbff', 'cfe4f8', 'a4bfe4', '7f98c8']; GOLD = ['fff2a8', 'ffd24a', 'eda028', 'b86a1e']; PLUM = ['e6ccff', 'b48cf4', '8458d0', '5a3a9e']; CAPE = ['ff8a80', 'e23c48', 'b42840', '7e1c38']
FOAM = ['ffffff', 'e6f6ff', 'b4daf4', '8cbce0']

class Pic:                                 # a W x H grid of colours; shapes are given in cells round the middle of the floor line, y up = minus
    def __init__(s, W, H, k=1.0, sx=1.0, sy=1.0, rot=0, up=0, dx=0, about=0, line=2):
        s.W, s.H, s.k, s.line = W, H, k, line; s.a = np.full((H, W), '', dtype='<U6'); t = np.deg2rad(rot); c, n = np.cos(t), np.sin(t)
        s.M = np.array([[c * sx * k, -n * sy * k], [n * sx * k, c * sy * k]]); s.o = np.array([W / 2 + dx, H - up]) + np.array([0, about * k]) - s.M @ np.array([0, about])
        s.lift(0)
    def lift(s, n):                        # from here on everything is drawn n cells higher
        s.o = s.o - s.M @ np.array([0, n]); g = np.stack(np.meshgrid(np.arange(s.W) + .5, np.arange(s.H) + .5), -1) - s.o; q = g @ np.linalg.inv(s.M).T; s.X, s.Y = q[..., 0], q[..., 1]
    def ell(s, x, y, rx, ry, rot=0):
        t = np.deg2rad(rot); u, v = s.X - x, s.Y - y; return ((np.cos(t) * u + np.sin(t) * v) / rx) ** 2 + ((-np.sin(t) * u + np.cos(t) * v) / ry) ** 2 < 1
    def poly(s, *pts):
        i = Image.new('1', (s.W * 8, s.H * 8)); ImageDraw.Draw(i).polygon([tuple((s.M @ np.array(p) + s.o) * 8) for p in pts], fill=1); return np.asarray(i)[4::8, 4::8].copy()
    def box(s, x0, y0, x1, y1, r=0):       # (a rounded box)
        u = np.maximum(np.abs(s.X - (x0 + x1) / 2) - (x1 - x0) / 2 + r, 0); v = np.maximum(np.abs(s.Y - (y0 + y1) / 2) - (y1 - y0) / 2 + r, 0); return u * u + v * v < max(r, .01) ** 2 if r else (u + v) <= 0
    def path(s, w, *pts):                  # a line w cells thick
        m = np.zeros((s.H, s.W), bool)
        for (x0, y0), (x1, y1) in zip(pts, pts[1:]):
            d = np.array([x1 - x0, y1 - y0], float); t = np.clip(((s.X - x0) * d[0] + (s.Y - y0) * d[1]) / max(1e-6, d @ d), 0, 1)
            m |= (s.X - x0 - t * d[0]) ** 2 + (s.Y - y0 - t * d[1]) ** 2 < (w / 2) ** 2
        return m
    def put(s, m, c, on=None): s.a[m if on is None else m & on] = c; return m
    def grow(s, m, n=1):
        for i in range(n):
            o = m.copy(); o[1:] |= m[:-1]; o[:-1] |= m[1:]; o[:, 1:] |= m[:, :-1]; o[:, :-1] |= m[:, 1:]; m = o
        return m
    def shrink(s, m, n=1): return ~s.grow(~m, n)
    def slid(s, m, dx, dy):                # m moved by whole cells
        o = np.zeros_like(m); h, w = m.shape; o[max(0, dy):h + min(0, dy), max(0, dx):w + min(0, dx)] = m[max(0, -dy):h + min(0, -dy), max(0, -dx):w + min(0, -dx)]; return o
    def body(s, m, r, lo=5, deep=2, hi=None, ink=True):   # a shaded shape with its ink edge: the light comes from above, the back is a little darker
        n = lambda v: max(1, int(round(v * s.k)))
        if ink: s.put(s.edge(m) & ~m, INK)
        s.put(m, r[1]); s.put(m & ~s.slid(m, 1, -n(lo)), r[2])
        if deep: s.put(m & ~s.slid(m, 0, -n(deep)), r[3])
        if hi is not None: s.put(hi & s.shrink(m, n(2)), r[0])
        return m
    def edge(s, m):
        o = s.grow(m)
        if s.line > 1: q = o.copy(); q[1:, 1:] |= m[:-1, :-1]; q[:-1, :-1] |= m[1:, 1:]; q[1:, :-1] |= m[:-1, 1:]; q[:-1, 1:] |= m[1:, :-1]; o = s.grow(q) if s.line > 2 else q
        return o
    def eye(s, x, y, rx=3.6, ry=4.8, shine=True, c=INK):
        s.put(s.ell(x, y, rx, ry), c)
        if shine: s.put(s.ell(x + rx * .28, y - ry * .42, max(rx * .42, 1.05), max(ry * .32, 1.05)), WHITE); s.put(s.ell(x - rx * .4, y + ry * .5, rx * .2, ry * .16), WHITE) if rx > 5 else None
    def wince(s, x, y, r, side, w=2):      # > or <
        s.put(s.path(w, (x - side * r, y - r), (x + side * r * .8, y), (x - side * r, y + r)), INK)
    def cross(s, x, y, r, w=2): s.put(s.path(w, (x - r, y - r), (x + r, y + r)) | s.path(w, (x - r, y + r), (x + r, y - r)), INK)
    def blush(s, x, y, rx=3.2, ry=2, c=BLUSH): s.put(s.ell(x, y, rx, ry), c)
    def foam(s, *blobs):                   # soap suds
        m = np.zeros((s.H, s.W), bool)
        for x, y, r in blobs: m |= s.ell(x, y, r, r)
        s.body(m, FOAM, lo=3, deep=1)
        for x, y, r in blobs: s.put(s.ell(x - r * .3, y - r * .35, r * .34, r * .3), 'ffffff', m)
    def drop(s, x, y, r=2.4): s.body(s.ell(x, y, r, r) | s.poly((x - r * .8, y - r * .5), (x, y - r * 2.3), (x + r * .8, y - r * .5)), ['ffffff', 'a8e4ff', '6cbcf0', '6cbcf0'], lo=2, deep=0); s.put(s.ell(x - .6, y - .4, .8, .8), 'ffffff')

# ---------------------------------------------------------------- the small four. st: walk | angry | soaked | trapped | dead; f: the step
def face(p, st, ex, ey, my, gap=12, mouth='frown', teeth=False):      # eyes, brows, cheeks, mouth: looking right
    a, b = ex, ex + gap
    if st == 'trapped': p.wince(a, ey, 3, 1); p.wince(b, ey, 3, -1); p.put(p.path(2, (a + 1, my + 1), (a + 3.5, my - 1), (a + 6, my + 1), (a + 8.5, my - 1), (a + 11, my + 1)), INK)
    elif st == 'dead': p.cross(a, ey, 2.8); p.cross(b, ey, 2.8); p.put(p.ell((a + b) / 2, my, 4, 2.6), INK); p.put(p.ell((a + b) / 2 + 1, my + 1.2, 2.4, 1.6), TONGUE)
    else:
        p.eye(a, ey); p.eye(b, ey)
        t = 3.4 if st == 'angry' else 1.6
        if st != 'soaked': p.put(p.path(2.4, (a - 4.6, ey - 6.6 - t * .6), (a + 4, ey - 6.2 + t * .7)) | p.path(2.4, (b - 4, ey - 6.2 + t * .7), (b + 4.6, ey - 6.6 - t * .6)), INK)
        c = (a + b) / 2
        if st == 'angry' or teeth:
            m = p.box(c - 6, my - 2, c + 6, my + 3, 1.6); p.put(p.grow(m), INK); p.put(m, WHITE)
            for x in (-3.4, 0.1, 3.6): p.put(p.box(c + x - .5, my - 3, c + x + .5, my + 4) & m, INK)
        elif st == 'soaked': p.put(p.path(2, (c - 3.5, my), (c, my + 1.4), (c + 3.5, my)), INK)
        else: p.put(p.path(2, (c - 5, my + 2), (c - 2.5, my), (c + 2.5, my), (c + 5, my + 2)), INK); p.put(p.poly((c + 1.2, my + .8), (c + 4.2, my + 1.4), (c + 2.8, my + 4.4)), WHITE)
    p.blush(a - 6.5, my - 1); p.blush(b + 5.4, my - 1, 2.4, 2)
def suds(p, x, y, f): p.foam((x - 9, y + 2, 4.6), (x, y - 1, 6), (x + 8.5, y + 2.4, 4.4)); p.drop(x - 20 + f * 2, y + 1 + f * 3); p.drop(x + 20 - f, y + 3 - f * 3)
def feet(p, r, f, st, xs=(-10, 10), w=6.4):
    if st == 'trapped': return
    for i, x in enumerate(xs):
        li = 0 if st == 'dead' else (3 if i == f else 0); p.body(p.ell(x + (2 if li else 0), -5.4 - li, w, 5) & (p.Y < -1.9 - li), [r[1], r[2], r[3], r[3]], lo=2, deep=0)
    p.lift(3)
def grime(p, st, f):
    r = {'angry': ANGRY, 'soaked': SOAK}.get(st, DIRT); feet(p, r, f, st)
    m = p.ell(0, -20, 23, 15.5) | p.ell(-3, -29, 16, 11.5) | p.ell(-14, -24, 10, 9.6) | p.ell(12, -25, 10.4, 10) | p.ell(-18, -13, 6.6, 7) | p.ell(18.4, -12.6, 5.6, 6.6)
    p.body(m, r, lo=6, hi=p.ell(-6, -35, 9, 3.4, -14) | p.ell(-17, -28, 3, 2.4))
    for x, y, a in ((-17, -18, 2.2), (-9, -24, 1.6), (-12, -10, 2), (-3, -8.4, 1.5), (3, -36, 1.7), (20, -18, 1.4)): p.put(p.ell(x, y, a * 1.2, a), r[2] if y < -12 else r[3], m); p.put(p.ell(x - .8, y + a, a * .8, .8), r[0], m)
    face(p, st, 2, -23, -12.4)
    if st == 'soaked': suds(p, -3, -40, f)
def mold(p, st, f):
    r = {'angry': ANGRY, 'soaked': SOAK}.get(st, MOLD); q = {'angry': GOLD, 'soaked': SOAK2}.get(st, PLUM); feet(p, r, f, st, (-9, 9), 5.6)
    for x, y, t in ((-8, -48, -3 + f * 2), (6, -51, 3 - f * 2)): p.put(p.path(5, (x * .7, -36), (x + t, y)), INK); p.put(p.path(2, (x * .7, -36), (x + t, y)), r[2]); p.body(p.ell(x + t, y, 4.6, 4), q, lo=3, deep=1, hi=p.ell(x + t - 1.4, y - 1.4, 1.6, 1.2))
    n = 17; pts = []
    for i in range(n * 2): a = np.pi * (i + f * .5) / n; R = (24, 21.4) if i % 2 == 0 else (19.4, 17.4); pts.append((np.sin(a) * R[0], -22.6 - np.cos(a) * R[1]))
    m = p.poly(*pts); p.body(m, [r[0], r[0], r[1], r[2]], lo=6, deep=3); c = p.ell(0, -22, 18, 16); p.put(c, r[1]); p.put(c & ~p.slid(c, 1, -max(1, int(5 * p.k))), r[2]); p.put(p.ell(-7, -32, 6, 2.6, -20), r[0])
    for x, y, a in ((-12, -21, 2), (-7, -13, 1.6), (-13, -27, 1.3), (4, -34, 1.6)): p.put(p.ell(x, y, a * 1.2, a), r[2], c)
    face(p, st, 2, -24, -13.6, 11)
    if st == 'soaked': suds(p, -1, -42, f)
def fly(p, st, f):
    r = ANGRY if st == 'angry' else BUG; w = ANGRY2 if st == 'angry' else WING; e = GOLD if st == 'angry' else CAPE
    if st == 'dead': f = 1
    for x, y, rx, ry, a in (((-3, -42, 6.6, 12, 14), (-16, -38, 6.6, 12, -28)) if not f else ((-6, -33, 12, 6, 14), (-19, -29, 11, 5.6, -14))):
        m = p.body(p.ell(x, y, rx, ry, a), w, lo=4, deep=1, hi=p.ell(x - 1, y - 2, rx * .45, ry * .5, a)); p.put(p.ell(x + 1, y + 2, max(1, rx * .12), ry * .6, a) if not f else p.ell(x + 1, y + 1, rx * .6, 1, a), w[2], m)
    for x in (-10, -3, 5): p.put(p.path(2, (x, -13), (x - 2, -7 - f), (x + 1, -5 - f)), INK)
    m = p.body(p.ell(-8, -19, 14, 9.6, -8), r, lo=5, hi=p.ell(-10, -25, 6, 1.6, -8))
    for x in (-15, -8.6): p.put(p.path(2.6, (x + 1, -31), (x - 1, -8)), r[3], m)
    for x, t in ((9, -1), (15, 3)): p.put(p.path(2, (x, -32), (x + t, -40), (x + t + 4, -42)), INK)
    m = p.body(p.ell(11, -22, 12.4, 11.4), r, lo=5, hi=p.ell(6, -30, 4.4, 1.6, -18))
    if st in ('trapped', 'dead'): p.wince(5, -23, 3, 1) if st == 'trapped' else p.cross(5, -23, 2.8); p.wince(16, -23, 3, -1) if st == 'trapped' else p.cross(16, -23, 2.8); p.put(p.ell(11, -15.4, 3, 1.8), INK); p.blush(3, -16.6, 2.6, 1.7); p.blush(18.6, -16.6, 2.2, 1.7); return
    for x, a in ((5, 5.4), (17, 4.8)): p.put(p.ell(x, -24, a + 1.3, 7.3), INK); q = p.ell(x, -24, a, 6); p.put(q, e[1]); p.put(q & ~p.ell(x, -26, a, 6), e[2]); p.put(p.ell(x + 1.2, -26.4, 1.7, 1.9), WHITE); p.put(p.ell(x - 1.6, -21.6, 1.1, 1.1), e[0])
    if st == 'angry': p.put(p.path(2.6, (-1, -33), (9.6, -28.6)) | p.path(2.6, (13, -28.6), (22, -33)), INK)
    p.put(p.path(2, (8, -14.2), (11, -13), (14, -14.2)), INK); p.blush(0, -16, 2.4, 1.7); p.blush(20.6, -15.6, 1.8, 1.6)
def sponge(p, st, f):
    r, q = {'angry': (ANGRY, ANGRY2), 'soaked': (SOAK, SOAK2)}.get(st, (CORAL, BLUE)); feet(p, r, f, st, (-10, 11), 6.6)
    m = p.body(p.box(-21, -32, 21, -5, 5), r, lo=5, hi=p.box(-17, -27, -14.4, -12, 1))
    for x, y, a in ((-12, -24, 2.6), (-9, -13, 2.2), (-15, -9.6, 1.6), (18, -11, 1.7), (-5, -20, 1.4)): p.put(p.ell(x, y, a * 1.2, a), r[2], m); p.put(p.ell(x, y - .7, a * .8, a * .5), r[3], m)
    t = [(-22, -28)] + [(x, -43 + (0 if i % 2 else 2.4)) for i, x in enumerate(range(-21, 22, 6))] + [(22, -28)]
    c = p.body(p.poly(*t) | p.box(-22, -40, 22, -28, 3), q, lo=4); w = (np.floor((p.X - p.Y) / 3) % 2 == 0) & (np.floor((p.X + p.Y) / 3) % 2 == 0); p.put(w & p.shrink(c, 2) & (p.Y < -32), q[0]); w = (np.floor((p.X - p.Y) / 3) % 2 == 1) & (np.floor((p.X + p.Y) / 3) % 2 == 1); p.put(w & p.shrink(c, 1), q[2])
    face(p, st, 2, -19.5, -9.6, 12)
    if st == 'soaked': suds(p, -1, -45, f)
SMALL = {'grime': grime, 'mold': mold, 'fly': fly, 'sponge': sponge}
def small(kind, st, f):
    if st == 'trapped': p = Pic(48, 48, .66 if kind != 'mold' else .6, up=9, dx=-1 if kind != 'fly' else 1, rot=(-5, 5)[f], about=-20, line=1)
    elif st == 'dead': p = Pic(60, 60, .94, rot=180, up=2 if kind != 'mold' else 5, about=-28)
    else: s = (1, .94)[f] if kind != 'fly' else 1; p = Pic(60, 60, 1, sx=2 - s, sy=s)
    SMALL[kind](p, st, f); return p.a

# ---------------------------------------------------------------- the bosses: 96 x 96 cells (32 x 32 game pixels)
def stare(p, x, y, gap, rx, ry, t, w=4, c=INK):  # two big eyes and the brows over them (t: how cross)
    for q in (x, x + gap): p.eye(q, y, rx, ry, c=c)
    p.put(p.path(w, (x - rx * 1.5, y - ry * 1.4 - t), (x + rx * 1.2, y - ry * 1.3 + t)) | p.path(w, (x + gap - rx * 1.2, y - ry * 1.3 + t), (x + gap + rx * 1.5, y - ry * 1.4 - t)), INK)
def squint(p, x, y, gap, r): p.wince(x, y, r, 1, 3); p.wince(x + gap, y, r, -1, 3)
def wave(p, x, y, w, n=4, h=2, t=2.4): p.put(p.path(t, *[(x - w / 2 + w * i / n, y + (h if i % 2 else -h) / 2) for i in range(n + 1)]), INK)
def grin(p, x, y, w, h, n, r=2):                 # a row of teeth
    m = p.box(x - w / 2, y, x + w / 2, y + h, r); p.put(p.grow(m, 2), INK); p.put(m, WHITE); p.put(m & ~p.slid(m, 0, -2), 'd8d4e4')
    for i in range(1, n): q = x - w / 2 + w * i / n; p.put(p.box(q - .55, y - 1, q + .55, y + h + 1) & m, INK)
    p.put(p.box(x - w, y + h / 2 - .6, x + w, y + h / 2 + .6) & m, INK)
def star(p, x, y, r=4): p.put(p.path(2, (x - r, y), (x + r, y)) | p.path(2, (x, y - r), (x, y + r)), 'a8ecff'); p.put(p.ell(x, y, 1.5, 1.5), WHITE)
def crown(p, x, y, a=0):
    t = np.deg2rad(a); R = lambda u, v: (x + np.cos(t) * u - np.sin(t) * v, y + np.sin(t) * u + np.cos(t) * v)
    m = p.body(p.poly(R(-14, 0), R(-16, -15), R(-8, -8), R(0, -18), R(8, -8), R(16, -15), R(14, 0)), GOLD, lo=4, deep=2, hi=p.poly(R(-13, -3), R(-14, -11), R(-10, -8), R(-10, -3)))
    for u, v, c in ((-15.5, -16, CAPE), (0, -19, BLUE), (15.5, -16, CAPE)): p.body(p.ell(*R(u, v), 2.6, 2.6), c, lo=2, deep=0)
    for u, c in ((-8, BLUE), (0, CAPE), (8, BLUE)): p.put(p.ell(*R(u, -4), 2, 2), c[1]); p.put(p.ell(*R(u - .7, -4.8), .8, .8), WHITE)
def legs(p, r, xs, w, h, li=(0, 0)):
    for x, l in zip(xs, li): p.body(p.box(x - w, -h - l, x + w, -2 - l, 4), [r[1], r[2], r[3], r[3]], lo=4, deep=2)
def king(st, f):                                 # 왕때꼬마
    s = {'idle': (1, .95)[f], 'jump': 1.06, 'hurt': .93}[st]; p = Pic(96, 96, 1, sx=2 - s, sy=s); r = DIRT
    legs(p, r, (-18, 17), 10, 11, (3, 0) if st == 'jump' else (0, 0)); p.lift(2)
    if st == 'jump':
        for x, a in ((-39, -30), (38, 30)): p.body(p.ell(x, -48, 6, 11, a), r, lo=4)
    m = p.ell(0, -34, 41, 26) | p.ell(-4, -50, 29, 22) | p.ell(3, -61, 18, 12) | p.ell(-28, -44, 15, 14) | p.ell(27, -44, 14, 13) | p.ell(-34, -24, 11, 12) | p.ell(34, -23, 10, 12)
    p.body(m, r, lo=9, deep=4, hi=p.ell(-14, -64, 13, 4, -26) | p.ell(-34, -49, 5, 4) | p.ell(-10, -56, 3, 2))
    for x, y, a in ((-30, -34, 4), (-18, -46, 2.6), (-24, -18, 3.4), (-8, -14, 2.4), (14, -13, 3), (36, -30, 2.4), (-38, -26, 2), (-13, -31, 2), (24, -52, 2.2), (31, -17, 2.2), (4, -66, 2)): p.put(p.ell(x, y, a * 1.2, a), r[2] if y < -20 else r[3], m); p.put(p.ell(x + .4, y - a * .3, a * .7, a * .5), r[3], m); p.put(p.ell(x - .6, y + a * 1.1, a * .8, .8), r[0], m)
    if st != 'jump':
        for x, a in ((-40, 14), (39, -14)): p.body(p.ell(x, -24, 6, 10, a), r, lo=4, hi=p.ell(x - 2, -30, 2, 2))
    if st == 'hurt':
        squint(p, 6, -46, 22, 5); wave(p, 16, -28, 20, 5, 4, 3); p.blush(-6, -33, 6, 3.6); p.blush(37, -33, 4, 3.4); p.lift(-2); crown(p, 22, -70, 24); star(p, -36, -68); star(p, 40, -58, 3); p.foam((-28, -60, 6), (-19, -66, 7), (-9, -66, 5)); return p
    stare(p, 5, -46, 23, 6, 8.4, 3.4, 4.4); p.blush(-7, -33, 6, 3.6); p.blush(38, -33, 4, 3.4)
    if st == 'jump': m = p.ell(17, -26, 9, 7); p.put(p.grow(m, 2), INK); p.put(m, '8a2438'); p.put(p.ell(18, -21, 6, 4) & m, TONGUE); p.put(p.poly((10, -33), (15, -33), (12.6, -27)) | p.poly((19, -33), (24, -33), (21.6, -27)), WHITE)
    else: p.put(p.path(3, (4, -25), (10, -29), (23, -29), (29, -25)), INK); p.put(p.poly((9, -27.6), (14, -27.8), (11.6, -21.6)) | p.poly((19, -27.8), (24, -27.6), (21.8, -21.6)), WHITE)
    crown(p, 3, -71.4 if st == 'idle' else -68, -2); return p
def queen(st, f):                                # 곰팡이 여왕
    s = {'idle': (1, .97)[f], 'shoot': 1, 'hurt': .94}[st]; p = Pic(96, 96, 1, sx=2 - s, sy=s); r = MOLD; q = PLUM if st != 'shoot' else ANGRY2
    n = 9; hem = [(-45 + 90 * i / n, -2 if i % 2 else -6) for i in range(n + 1)]; d = p.body(p.poly((-20, -32), (20, -32), (34, -20), *hem[::-1], (-34, -20)), PLUM, lo=5, deep=0)
    for x in (-34, -23, -11, 0, 11, 23, 34): p.put(p.path(2, (x * .5, -30), (x + (f if st == 'idle' else 0), -7)), PLUM[2] if abs(x) % 2 else PLUM[0], d)
    for i in range(1, n): x, y = hem[i]; p.body(p.ell(x, y - 2, 4, 3.4) & (p.Y < -1.9), [WHITE, 'ffe4f2', 'f0b8d8', 'f0b8d8'], lo=2, deep=0)
    caps = [(-32, -58, -22), (-20, -76, -11), (0, -84, 0), (20, -76, 11), (32, -58, 22)]
    for i, (x, y, b) in enumerate(caps):
        w = (f * 2 - 1) * (1 if i % 2 else -1) if st == 'idle' else 0; x += w; p.put(p.path(6, (b, -58), (x, y)), INK); p.put(p.path(2.6, (b, -58), (x, y)), r[2])
    for i, (x, y, b) in enumerate(caps):
        w = (f * 2 - 1) * (1 if i % 2 else -1) if st == 'idle' else 0; x += w; c = p.body(p.ell(x, y, 8, 6.4) & (p.Y < y + 3), q, lo=4, deep=2, hi=p.ell(x - 2.4, y - 3, 2.4, 1.6)); p.put(p.ell(x + 3, y - 1, 1.5, 1.2) | p.ell(x - 2, y + .8, 1, 1), WHITE, c)
    n = 24; pts = []
    for i in range(n * 2): a = np.pi * (i + (f if st == 'idle' else 0) * .5) / n; R = (32, 29) if i % 2 == 0 else (27, 24.6); pts.append((np.sin(a) * R[0], -45 - np.cos(a) * R[1]))
    p.body(p.poly(*pts), [r[0], r[0], r[1], r[2]], lo=8, deep=4); c = p.ell(0, -44.6, 25.4, 23); p.put(c, r[1]); p.put(c & ~p.slid(c, 1, -8), r[2]); p.put(c & ~p.slid(c, 0, -3), r[3]); p.put(p.ell(-11, -60, 8, 3, -24), r[0])
    for x, y, a in ((-17, -44, 3), (-12, -34, 2), (-19, -54, 2), (4, -63, 2.2), (-7, -28, 1.8), (15, -60, 1.6)): p.put(p.ell(x, y, a * 1.2, a), r[2], c); p.put(p.ell(x - .4, y + a * .9, a * .7, .8), r[0], c)
    if st == 'hurt': squint(p, -2, -47, 18, 4.4); wave(p, 8, -33, 14, 4, 3); p.blush(-10, -37, 4.6, 3); p.blush(22, -37, 3, 3); star(p, -40, -74); star(p, 40, -40, 3); p.foam((-22, -66, 5.4), (-14, -71, 6.4), (-5, -70, 4.6)); return p
    x, y, g = -2, -47, 18
    for e in (x, x + g): p.eye(e, y, 5, 7.2); p.put(p.path(2, (e - 4, y - 5), (e - 8, y - 8.4)) | p.path(2, (e - 2.4, y - 6.4), (e - 5, y - 11)), INK)
    p.put(p.path(3, (x - 5, y - 14), (x + 6, y - 9.6)) | p.path(3, (x + g - 5, y - 9.6), (x + g + 6, y - 14)), INK); p.blush(-10, -36, 4.6, 3); p.blush(22.4, -36, 3, 3)
    if st == 'shoot':
        m = p.ell(8.6, -31, 5, 5.4); p.put(p.grow(m, 2), INK); p.put(m, '8a2438'); p.put(p.ell(8.6, -28, 3.6, 2.4) & m, TONGUE)
        for a, b, z in ((36, -42, 2.4), (41, -34, 1.8), (40, -48, 1.6)): p.body(p.ell(a, b, z, z), PLUM, lo=1, deep=0)
    else: p.put(p.ell(8.4, -31, 8.4, 5), INK); p.put(p.ell(5.6, -32.6, 4, 2.2) | p.ell(11.4, -32.6, 4, 2.2), 'ff7fa0'); p.put(p.ell(8.4, -28.8, 5.4, 1.9), 'e65a84'); p.put(p.path(2, (1.4, -32.4), (8.4, -30.4), (15.6, -33.4)), INK); p.put(p.ell(5, -33.4, 1.4, .9), WHITE)
    return p
def scrub(st, f):                                # 대왕 수세미
    s = {'idle': (1, .96)[f], 'charge': 1, 'hurt': .92}[st]; go = st == 'charge'; p = Pic(96, 96, 1, sx=2 - s, sy=s); r, q = CORAL, BLUE
    legs(p, r, (-20, 19) if not go else ((-26, 24) if f else (-13, 12)), 8.6, 13, (0, 0) if not go else ((3, 0) if f else (0, 3))); p.lift(2)
    k = 6 if go else 0; sh = lambda x, y: (x + k * (-y - 10) / 60, y); lean = lambda *a: p.poly(*[sh(*v) for v in a]); X = p.X - k * (-p.Y - 10) / 60
    m = p.body(lean((-38, -14), (-41, -18), (-41, -50), (41, -50), (41, -18), (38, -14), (30, -9), (-30, -9)), r, lo=8, deep=3, hi=lean((-36, -45), (-31, -45), (-31, -22), (-36, -22)))
    for x, y, a in ((-24, -40, 4.4), (-20, -22, 3.4), (-30, -28, 2.4), (-10, -14.6, 2.6), (35, -40, 2.4), (-13, -33, 2), (34, -18, 2.6)): x += k * (-y - 10) / 60; p.put(p.ell(x, y, a * 1.3, a), r[2], m); p.put(p.ell(x, y - a * .3, a * .95, a * .6), r[3], m)
    t = [sh(-43, -48)] + [sh(x, -78 + (0 if i % 2 else 3.4)) for i, x in enumerate(range(-42, 43, 7))] + [sh(43, -48)]
    c = p.body(p.poly(*t), q, lo=6, deep=3); w = lambda e: (np.floor((X - p.Y) / 4) % 2 == e) & (np.floor((X + p.Y) / 4) % 2 == e); p.put(w(0) & p.shrink(c, 2) & (p.Y < -56), q[0]); p.put(w(1) & p.shrink(c, 1), q[2])
    if st == 'hurt': squint(p, 3, -37, 23, 5); wave(p, 14, -19, 22, 5, 4, 3); p.blush(-9, -26, 5, 3.4); p.blush(36, -26, 3.4, 3.2); p.foam((-16, -76, 6.4), (-5, -81, 8), (7, -77, 6)); star(p, -40, -84); star(p, 42, -80, 3); return p
    e = 6 if go else 0; stare(p, 1 + e, -37, 23, 5.6, 7.6, 4 if go else 3, 4.2); p.blush(-9 + e, -25, 5, 3.4); p.blush(37 + (0 if not go else 2), -25, 3, 3.2); grin(p, 13 + e, -24, 24, 9, 5)
    if go:
        for x, y, w in (((-46, -66, 8), (-47, -46, 6), (-46, -26, 8)) if f else ((-47, -56, 6), (-46, -36, 8), (-47, -18, 6))): p.put(p.box(x - 1, y - 1, x + w, y + 1), 'f4fbff')
        p.foam((-42, -4.8, 3.6), (-36, -5.6, 3)) if f else p.foam((-38, -4.8, 3.2), (-33, -5.4, 2.6))
    return p
def mitt(p, st, f, small=False):                 # 이태리 타올 대마왕, and the little mitts it throws
    r = TOWEL; w = (f * 2 - 1) if st == 'idle' else 0; m = p.box(-26, -86, 24, -16, 23) | p.box(-26, -50, 24, -16)
    p.body(p.ell(33 + w, -54, 8.4, 15, 16) | p.poly((20, -44), (28, -52), (36, -40), (24, -26)), r, lo=5, deep=3, hi=p.ell(31 + w, -62, 2.6, 4, 16)); p.body(m, r, lo=7, deep=0, hi=p.ell(-14, -76, 8, 3.4, -34) | p.box(-22, -62, -19.6, -34, 1))
    d = np.floor((p.X + p.Y * .9) / (3 if not small else 5)) % 3 == 0; p.put(d & p.shrink(m, 3), r[2]); d2 = np.floor((p.X - p.Y * .9) / (3 if not small else 5)) % 6 == 0; p.put(d2 & p.shrink(m, 3), r[0]) if not small else None
    # the cape, its gold band, its hem
    n = 8; o = 3 * w; hem = [(-42 + o + 82 * i / n, -2 if i % 2 else -6) for i in range(n + 1)]; c = p.body(p.poly((-27, -24), (26, -24), (40 + o, -8), *hem[::-1], (-42 + o, -8)), CAPE, lo=4, deep=0)
    for x in (-24, -12, 0, 12, 24): p.put(p.path(2.4, (x * .9, -22), (x * 1.45 + o, -5)), CAPE[2] if x % 24 else CAPE[0], c)
    p.put(c & ~p.slid(c, 0, -3), GOLD[1]); p.put(c & ~p.slid(c, 0, -1), GOLD[2]); p.body(p.box(-28, -28, 27, -21, 2.4), GOLD, lo=2, deep=1, hi=p.box(-24, -26.4, 18, -25, 0)); p.body(p.ell(0, -24.4, 4.4, 4.4), BLUE, lo=2, deep=0, hi=p.ell(-1.2, -25.8, 1.2, 1.2))
    if st == 'hurt': squint(p, -10, -58, 21, 4.8); wave(p, 1, -39, 20, 5, 4, 3); p.blush(-19, -47, 4, 3); p.blush(20, -47, 3, 3); return
    for x in (-10, 11): p.put(p.ell(x, -58, 7.4, 7), INK); e = p.ell(x, -58, 5.4, 5.2); p.put(e, 'ffe08a'); p.put(p.ell(x + 1.4, -57.4, 3.2, 4.2) & e, 'e02c3c'); p.put(p.ell(x + 1.6, -57, 1.6, 2.4) & e, INK); p.put(p.ell(x - 1.2, -60, 1.5, 1.4), WHITE)
    p.put(p.path(5, (-20, -68), (-3, -61.6)) | p.path(5, (4, -61.6), (21, -68)), INK); p.blush(-20, -48.4, 3.4, 2.6); p.blush(20.6, -48.4, 2.6, 2.6)
    if st == 'swoop': b = p.box(-13, -48, 15, -32, 7); p.put(p.grow(b, 2), INK); p.put(b, '8a2438'); p.put(p.ell(2, -33, 9, 5) & b, TONGUE); [p.put(p.poly((x, -49), (x + 6, -49), (x + 3, -42)) & b, WHITE) for x in (-11, -3.6, 3.8, 9.6)]
    else: grin(p, 1, -45, 28, 10, 6, 3)
def towel(st, f):
    p = Pic(96, 96, 1, rot=24, up=5, dx=-1, about=-44, sx=.92, sy=.92) if st == 'swoop' else Pic(96, 96, 1, sx=(1, 1.03)[f] if st == 'idle' else 1.05, sy=(1, .97)[f] if st == 'idle' else .92, dx=-2)
    mitt(p, st, f)
    if st == 'swoop': q = Pic(96, 96); p.put(q.path(2, (-45, -74), (-37, -86)) | q.path(2, (-46, -58), (-34, -76)) | q.path(2, (-46, -44), (-38, -56)), 'f4fbff')
    if st == 'hurt': star(p, -38, -76); star(p, 38, -84, 3); p.foam((-13, -84, 6), (-3, -89, 7), (8, -85, 5.6))
    return p
def boss(k, st, f): return {'grime': king, 'mold': queen, 'sponge': scrub, 'towel': towel}[k](st, f).a
def mini(f): p = Pic(48, 48, .5, sx=(1, 1.06)[f], sy=(1, .94)[f], dx=-1, line=1); mitt(p, 'idle', f, True); return p.a
def spore(f):
    p = Pic(24, 24); n = 7; c = -12
    pts = []
    for i in range(n * 2): a = np.pi * (i + f) / n; R = 10 if i % 2 == 0 else 6.4; pts.append((np.sin(a) * R, c - np.cos(a) * R))
    p.body(p.poly(*pts), [MOLD[0], MOLD[0], MOLD[1], MOLD[1]], lo=2, deep=0); p.body(p.ell(0, c, 5.8, 5.8), PLUM, lo=3, deep=1, hi=p.ell(-2, c - 2.2, 1.8, 1.4)); return p.a
BOSSES = {'grime': (('idle', 2), ('jump', 1), ('hurt', 1)), 'mold': (('idle', 2), ('shoot', 1), ('hurt', 1)), 'sponge': (('idle', 2), ('charge', 2), ('hurt', 1)), 'towel': (('idle', 2), ('swoop', 1), ('hurt', 1))}
def art():                                       # every frame, under the name the game draws it by
    o = {}
    for k in SMALL:
        for st, n in (('walk', 2), ('angry', 2), ('soaked', 2), ('trapped', 2), ('dead', 1)):
            if not (k == 'fly' and st == 'soaked'): o[k + '_' + st] = [small(k, st, f) for f in range(n)]
    for k, L in BOSSES.items():
        for st, n in L: o['boss_%s_%s' % (k, st)] = [boss(k, st, f) for f in range(n)]
    o['mini_mitt'] = [mini(0), mini(1)]; o['spore'] = [spore(0), spore(1)]; return o
KEYS = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ'
def pack(a, pal):                                # the animals' format: [x, y, w, h, runs]
    ys, xs = np.where(a != ''); y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1; v = a[y0:y1, x0:x1].ravel(); o = []; i = 0
    while i < len(v):
        j = i
        while j < len(v) and v[j] == v[i]: j += 1
        o.append((str(j - i) if j - i > 1 else '') + ('.' if v[i] == '' else KEYS[pal.index(v[i])])); i = j
    return "[%d,%d,%d,%d,'%s']" % (x0, y0, x1 - x0, y1 - y0, ''.join(o))
def write(o):
    L = ['// The monsters, the bosses and what they throw (made by tools/monsters/make.py - do not edit by hand; design/animals.md).',
         '// 3 art cells per game pixel, facing right, feet on the last row. n: the cells of the square frame (60 a monster, 48 one in a bubble -',
         '// the game draws the bubble -, 96 a boss); f: its frames, packed like the animals ([x, y, w, h, runs], letters of pal, "." = nothing).',
         'window.PG = window.PG || {};', '(function () {', '  const PG = window.PG;', '  PG.MONSTERS = {']
    for k, F in o.items():
        pal = sorted({c for a in F for c in np.unique(a) if c}, key=lambda c: (c != INK, c)); L.append("    %s: { n: %d, pal: '%s', f: [\n      %s] }," % (k, F[0].shape[0], ' '.join(pal), ',\n      '.join(pack(a, pal) for a in F)))
    L += ['  };', '})();', '']; open(os.path.join(ROOT, 'src', 'monsters.js'), 'w', encoding='utf8', newline='\n').write('\n'.join(L))
def sheet(o, names, path, cols, cw, z):
    F = [(n, a) for n in names for a in o[n]]; R = -(-len(F) // cols); im = np.zeros((R * (cw + 2), cols * (cw + 2), 3), np.uint8); im[:] = (34, 58, 72)
    for i, (n, a) in enumerate(F):
        h, w = a.shape; b = im[(i // cols) * (cw + 2) + 1 + cw - h:, (i % cols) * (cw + 2) + 1:]
        for y, x in zip(*np.where(a != '')): b[y, x] = [int(a[y, x][j:j + 2], 16) for j in (0, 2, 4)]
    Image.fromarray(im).resize((im.shape[1] * z, im.shape[0] * z), 0).save(path)
if __name__ == '__main__':
    o = art(); write(o)
    if len(sys.argv) > 1: sheet(o, [k for k in o if not k.startswith('boss')], sys.argv[1], 9, 60, 3); sheet(o, [k for k in o if k.startswith('boss')], sys.argv[1].replace('.png', '-boss.png'), 5, 96, 3)
