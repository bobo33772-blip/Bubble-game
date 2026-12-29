# Builds src/animals.js (the six animals, 3 art cells per game pixel) from the owner's pictures tools/animals/source.webp and duck.webp.
# The picture is the design: every pose is cut from it - legs, wings and tails are moved, never redrawn (design/animals.md).
# Usage: python tools/animals/make.py [sheet.png]      (needs Pillow + numpy; the game itself only reads src/animals.js)
import os, sys
import numpy as np
from PIL import Image, ImageDraw
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.join(HERE, '..', '..')
load = lambda f: np.asarray(Image.open(os.path.join(HERE, f)).convert('RGB')).astype(int)
IM = load('source.webp'); DUCK = load('duck.webp')            # (the duck is from the owner's second picture, the other five from the first)
BOX = {'duck': (50, 60, 470, 480), 'capy': (513, 2, 973, 472), 'otter': (1045, 23, 1476, 476), 'penguin': (31, 536, 468, 982), 'cat': (500, 518, 1010, 982), 'frog': (1045, 578, 1476, 975)}
P = 8.0; COLS = 22; FW = 72; FH = 72; LUM = np.array([.3, .59, .11]); INK = (54, 18, 28)

# ---------------------------------------------------------------- the picture -> cells
def flood(ok):
    h, w = ok.shape; seen = np.zeros((h, w), bool)
    st = [(y, x) for y in range(h) for x in (0, w - 1) if ok[y, x]] + [(y, x) for x in range(w) for y in (0, h - 1) if ok[y, x]]
    for q in st: seen[q] = True
    while st:
        y, x = st.pop()
        for v, u in ((y + 1, x), (y - 1, x), (y, x + 1), (y, x - 1)):
            if 0 <= v < h and 0 <= u < w and ok[v, u] and not seen[v, u]: seen[v, u] = True; st.append((v, u))
    return seen
def spread(m, op):
    o = m.copy()
    for d, ax in ((1, 0), (-1, 0), (1, 1), (-1, 1)): o = op(o, np.roll(m, d, ax))
    return o
def pieces(m, least):
    h, w = m.shape; left = m.copy(); keep = np.zeros((h, w), bool)
    for y, x in zip(*np.where(m)):
        if not left[y, x]: continue
        st = [(y, x)]; left[y, x] = False; c = []
        while st:
            q = st.pop(); c.append(q)
            for v, u in ((q[0] + 1, q[1]), (q[0] - 1, q[1]), (q[0], q[1] + 1), (q[0], q[1] - 1)):
                if 0 <= v < h and 0 <= u < w and left[v, u]: left[v, u] = False; st.append((v, u))
        if len(c) > least:
            for q in c: keep[q] = True
    return keep
def cut(id):
    x0, y0, x1, y1 = BOX[id]; a = (DUCK if id == 'duck' else IM)[y0:y1, x0:x1]; near = lambda c, t: np.abs(a - np.array(c)).max(2) < t
    out = near((254, 244, 222), 14) | near((232, 203, 164), 22) | ~((a @ LUM) < 62)     # paper, ground shadow, anything not ink
    m = ~flood(out); m = spread(spread(m, np.logical_and), np.logical_or) & m; m = pieces(m, 60)
    ys, xs = np.where(m); s = (slice(ys.min(), ys.max() + 1), slice(xs.min(), xs.max() + 1)); a, m = a[s], m[s]
    return (a[:, ::-1], m[:, ::-1]) if id == 'otter' else (a, m)                       # (every animal faces right)
def kmeans(px, k):
    r = np.random.RandomState(1); c = [px[r.randint(len(px))].astype(float)]
    for _ in range(k - 1):
        d = np.min([((px - q) ** 2).sum(1) for q in c], 0); c.append(px[np.argmax(d * (r.rand(len(px)) ** .05))].astype(float))
    c = np.array(c)
    for _ in range(30):
        l = np.argmin(((px[:, None] - c[None]) ** 2).sum(2), 1)
        for j in range(k):
            if (l == j).any(): c[j] = np.median(px[l == j], 0)
    return c
def palette(a, m):
    s = a.sum(2); flat = sum(np.abs(s - np.roll(s, d, ax)) for d, ax in ((1, 0), (1, 1), (-1, 0), (-1, 1))) < 24
    px = a[m & flat]; px = px[np.random.RandomState(0).choice(len(px), min(9000, len(px)), False)]; C = kmeans(px, COLS)
    C = [INK] + [tuple(int(round(v)) for v in c) for c in C if c @ LUM >= 60]; o = []
    for c in C:
        if all(sum(abs(p - q) for p, q in zip(c, e)) > 14 for e in o): o.append(c)
    return np.array(o)
def cells(a, m, C, p):
    h, w = m.shape; H = int(np.ceil(h / p)); W = int(np.ceil(w / p)); ox = (W * p - w) / 2; oy = H * p - h
    L = np.argmin(((a[:, :, None, :] - C[None, None]) ** 2).sum(3), 2); L[~m] = -1
    return vote(L, H, W, p, ox, oy, len(C))
def vote(L, H, W, p, ox, oy, n):   # the most common colour of every cell; the ink counts a little more, so no line breaks
    h, w = L.shape; G = -np.ones((H, W), int); r = lambda v, hi: min(hi, max(0, int(round(v))))
    for y in range(H):
        for x in range(W):
            b = L[r(y * p - oy, h):r((y + 1) * p - oy, h), r(x * p - ox, w):r((x + 1) * p - ox, w)]; b = b[b >= 0]
            if len(b) < .5 * p * p: continue
            v = np.bincount(b, minlength=n).astype(float); v[0] *= 1.25; G[y, x] = v.argmax()
    return G

# ---------------------------------------------------------------- cell tools
def poly(shape, pts):
    i = Image.new('1', (shape[1] * 8, shape[0] * 8)); ImageDraw.Draw(i).polygon([(x * 8, y * 8) for x, y in pts], fill=1)
    return np.asarray(i)[4::8, 4::8]
def paste(D, S, dx=0, dy=0):
    for y, x in zip(*np.where(S >= 0)):
        if 0 <= y + dy < D.shape[0] and 0 <= x + dx < D.shape[1]: D[y + dy, x + dx] = S[y, x]
def turn(S, deg, px, py, n):       # S turned by deg (clockwise) round the cell point (px, py): 8 samples per cell, then the vote
    h, w = S.shape; t = np.deg2rad(deg); c, s = np.cos(t), np.sin(t); q = (np.arange(w * 8) + .5) / 8 - px, (np.arange(h * 8) + .5) / 8 - py
    X, Y = np.meshgrid(*q); u = np.floor(c * X + s * Y + px).astype(int); v = np.floor(-s * X + c * Y + py).astype(int)
    ok = (u >= 0) & (u < w) & (v >= 0) & (v < h); L = np.where(ok, S[np.clip(v, 0, h - 1), np.clip(u, 0, w - 1)], -1)
    return vote(L, h, w, 8.0, 0, 0, n)
def wing(s, S, deg, px, py):       # the duck's near wing lies on the body: its feathers are turned, then edged anew (all round but at the shoulder)
    S = np.where((S > 0) & (s.C[np.minimum(S, s.n - 1)].sum(2) > 440) & s.mask([(8, 31), (20, 31), (20, 34), (18, 36), (17.4, 37), (14.6, 38), (13.6, 37), (11, 37), (8, 33.6)]), S, -1); g = turn(S, deg, px, py, s.n); m = g >= 0; o = g.copy(); t = np.deg2rad(deg)
    ys, xs = np.where(S >= 0); cx, cy = xs.mean(), ys.mean(); e = m.copy()
    for d8 in (True, False):
        q = np.zeros_like(e)
        for i in (-1, 0, 1):
            for j in (-1, 0, 1):
                if (i or j) and (d8 or not (i and j)): q |= np.roll(np.roll(e, i, 0), j, 1)
        for y, x in zip(*np.where(q & ~e)):                # (where it was before the turn, seen from the wing's middle)
            u, v = np.cos(t) * (x - px) + np.sin(t) * (y - py) + px - cx, -np.sin(t) * (x - px) + np.cos(t) * (y - py) + py - cy
            if u < 5.5 and (v > 0 or u < -4): o[y, x] = 0
            elif d8 and u < 1: o[y, x] = s.col((127, 60, 12))
        e |= q
    return o
class A:
    def __init__(s, id):
        s.id = id; a, m = cut(id); s.C = palette(a, m); s.src = (a, m); g = cells(a, m, s.C, P); s.h, s.w = g.shape
        s.ox = (FW - s.w) // 2; s.G = -np.ones((FH, FW), int); s.G[FH - s.h:, s.ox:s.ox + s.w] = g
        s.oy = FH - s.h; s.n = len(s.C); RIG[id](s)
    def col(s, rgb): return int(np.argmin(((s.C - np.array(rgb)) ** 2).sum(1)))
    def at(s, x, y): return x + s.ox, y + s.oy
    def put(s, pts, c, G=None):
        G = s.G if G is None else G
        for x, y in pts: G[y + s.oy, x + s.ox] = c
    def mask(s, pts): return poly(s.G.shape, [s.at(x, y) for x, y in pts])
    def take(s, G, m): o = np.where(m, G, -1); G[m] = -1; return o
rect = lambda x0, y0, x1, y1: [(x, y) for y in range(y0, y1 + 1) for x in range(x0, x1 + 1)]
WHITE = (255, 250, 245)

# ---------------------------------------------------------------- the rigs (cell numbers of each animal's own grid)
# feet: [x0, x1, cut row] boxes, in two step groups; eyes: boxes; waist: the row that breathes; limbs: name -> (outline, pivot, order)
def duck(s):
    W = s.col(WHITE); s.put(rect(23, 14, 24, 15) + rect(36, 13, 37, 14), W)
    s.feet = [[(8, 22, 45)], [(24, 38, 45)]]; s.eyes = [(21, 13, 26, 19), (35, 12, 38, 18)]; s.waist = 40
    s.limbs = {'wl': ([(6, 30), (13, 30), (20, 32), (20.4, 37), (18, 38), (17, 39), (11, 39), (6, 34)], (18, 34)), 'wr': ([(38, 30), (47, 30), (47, 34), (40, 39.5), (38, 39.5)], (38, 35))}
    s.twin = [((254, 242, 158), 0), ((254, 232, 121), 0), ((254, 226, 95), 1), ((253, 219, 78), 1), ((251, 194, 43), 2), ((248, 185, 33), 2)]
def duckfill(s, G):                                        # (the body under the folded wing)
    Y, D = s.col((254, 226, 95)), s.col((251, 194, 43))
    for y in range(29, 40):
        for x in range(5, 22):
            if G[y + s.oy, x + s.ox] < 0: G[y + s.oy, x + s.ox] = D if y > 36 or x + 30 < y + 3 else Y
def capy(s):
    s.feet = [[(5, 12, 51), (32, 41, 51)], [(21, 30, 51), (13, 20, 52)]]; s.eyes = [(26, 24, 33, 27)]; s.waist = 37; s.limbs = {}
    s.twin = [((250, 184, 128), 0), ((221, 147, 94), 1), ((186, 106, 66), 2), ((154, 90, 70), 3), ((122, 62, 48), 3)]
def otter(s):
    W = s.col(WHITE); s.put(rect(40, 12, 41, 13), W); s.put([(30, 18), (40, 18), (35, 17), (35, 18)] + rect(31, 19, 39, 19), 0)
    s.feet = [[(15, 28, 50)], [(32, 45, 50)]]; s.eyes = [(24, 11, 28, 17), (39, 11, 43, 16)]; s.waist = 40
    s.limbs = {'tail': ([(-1, 28), (7, 28), (14.4, 38), (14.4, 51), (7, 50), (-1, 39)], (14, 46))}
    s.twin = [((205, 138, 104), 0), ((163, 98, 72), 1), ((126, 66, 50), 2)]
def penguin(s):
    W, K, V = s.col(WHITE), s.col((254, 243, 222)), s.col((255, 150, 150))
    s.put(rect(25, 14, 28, 20) + rect(24, 15, 29, 19), 0); s.put(rect(27, 15, 28, 16), W)
    s.put(rect(40, 12, 43, 17), K); s.put(rect(41, 12, 42, 17) + rect(40, 13, 43, 16), 0); s.put(rect(41, 13, 41, 14), W)
    s.put(rect(20, 43, 30, 46), 0); s.put([(x, y) for x in (21, 23, 25, 27, 29) for y in (43, 44)], V); s.put(rect(20, 46, 30, 46), s.col((238, 206, 172)))
    s.feet = [[(12, 24, 49)], [(31, 44, 48)]]; s.eyes = [(24, 14, 29, 20), (40, 12, 43, 17)]; s.waist = 40
    s.limbs = {'wl': ([(-1, 40), (-1, 32), (8, 29), (13, 31), (16.6, 34), (16.6, 36), (13, 39), (9, 42), (3, 42)], (14, 34)), 'wr': ([(44.4, 32), (47, 30), (53, 36), (53, 41), (48, 41), (44.4, 38)], (45, 34))}
    s.twin = [((128, 132, 164), 0), ((78, 80, 112), 1), ((66, 60, 92), 2)]
def penguinfill(s, G):
    N = s.col((78, 80, 112))
    for y in range(33, 43):
        for x in range(9, 17):
            if G[y + s.oy, x + s.ox] < 0: G[y + s.oy, x + s.ox] = 0 if x < 10 else N
        if G[y + s.oy, 44 + s.ox] < 0: G[y + s.oy, 44 + s.ox] = 0
def cat(s):
    s.feet = [[(11, 21, 50), (38, 49, 50)], [(26, 36, 50)]]; s.eyes = [(33, 19, 38, 25), (50, 16, 54, 22)]; s.waist = 41
    s.limbs = {'tail': ([(-1, 13), (16, 13), (16, 24), (11, 26), (11, 32), (9.4, 39), (3, 39), (-1, 30)], (9, 36))}
    s.twin = [((254, 238, 210), 0), ((234, 194, 154), 1), ((252, 188, 108), 2), ((242, 154, 66), 2), ((210, 108, 40), 3)]
def frog(s):
    s.put([(37, 6)], 0); s.put(rect(38, 6, 39, 7), s.col(WHITE))
    s.feet = [[(14, 26, 41)], [(31, 41, 41)]]; s.eyes = [(16, 5, 22, 12), (36, 5, 41, 12)]; s.waist = 27; s.limbs = {}
    s.twin = [((208, 230, 92), 0), ((172, 204, 62), 1), ((140, 176, 46), 2), ((104, 148, 34), 3)]
RIG = {'duck': duck, 'capy': capy, 'otter': otter, 'penguin': penguin, 'cat': cat, 'frog': frog}; FILL = {'duck': duckfill, 'penguin': penguinfill}

# where worn items go (own grid): H the brim, E between the eyes (the capy: its near eye), N the throat, B the back, W the waist
MARKS = {'duck': [(26, 5), (30, 16), (25, 30), (13, 23), (23, 39)], 'capy': [(32, 20), (29, 25), (34, 40), (12, 25), (22, 42)], 'otter': [(30, 5), (34, 14), (31, 26), (17, 26), (30, 42)],
         'penguin': [(29, 5), (35, 16), (28, 27), (13, 22), (28, 41)], 'cat': [(37, 11), (44, 20), (36, 35), (17, 24), (29, 42)], 'frog': [(28, 3), (29, 9), (28, 22), (11, 20), (26, 35)]}
HIDE = {'duck': (14, 0, 20, 5), 'capy': (22, 0, 44, 16)}    # cleared under a hat: the duck's tuft, the capy's mandarin
ROT = {'dash': 62, 'slide': 68}                             # poses of the whole animal turned: their items turn with them
AT = {}                                                     # id(frame) -> its five points in the 72x72 frame

# ---------------------------------------------------------------- poses
def pose(s, *a, **k):                 # the pose, and where its marks went: the same moves made with five 3x3 blobs on the body
    G = move(s, *a, **k); G0 = s.G; s.G = G0.copy(); base = []; at = []
    for i, q in enumerate(MARKS[s.id]): x, y = s.at(*q); base.append((x, y)); s.G[y - 1:y + 2, x - 1:x + 2] = 90 + i
    if k.get('eyes') != 'x':
        Q = move(s, *a, **k)
        for i in range(5): ys, xs = np.where(Q == 90 + i); at.append((int(round(xs.mean())), int(round(ys.mean()))) if len(ys) else None)
        at = [q or (base[i][0] + at[0][0] - base[0][0], base[i][1] + at[0][1] - base[0][1]) for i, q in enumerate(at)]
    s.G = G0; AT[id(G)] = [v for q in at for v in q]; return G
def move(s, limbs=None, step=None, rows=0, bob=0, tuck=0, lean=0, eyes=None, whole=0, up=0):
    # limbs {name: degrees}; step [(dx, lift) of group 0, of group 1]; rows: waist rows added (+) or taken (-); bob: the body up over
    # its feet; tuck: every foot up; lean: cells forward at the top; eyes 'x' | '-'; whole: degrees of the finished animal; up: cells off the ground
    G = s.G.copy(); n = s.n; parts = []
    for k, d in (limbs or {}).items():
        pts, pv = s.limbs[k]; S = s.take(G, s.mask(pts)); parts.append(wing(s, S, d, *s.at(*pv)) if s.id == 'duck' and k == 'wl' and d else turn(S, d, *s.at(*pv), n))
    if limbs and s.id in FILL: FILL[s.id](s, G)
    if eyes: shut(s, G, eyes)
    feet = []
    for g, grp in enumerate(s.feet):
        dx, li = step[g] if step else (0, 0)
        for x0, x1, y0 in grp:
            m = np.zeros(G.shape, bool); m[y0 + s.oy:, x0 + s.ox:x1 + s.ox + 1] = True
            if li or dx or tuck or bob: feet.append((s.take(G, m), dx, -(li + tuck)))
    if s.id in FILL:                                       # wings: in front of the body
        for q in parts: paste(G, q)
    else:                                                  # tails: behind it
        for q in parts: o = q.copy(); paste(o, G); G = o
    w = s.waist + s.oy
    if rows > 0: G = np.concatenate([G[rows:w], np.repeat(G[w - 1:w], rows, 0), G[w:]], 0)
    if rows < 0: G = np.concatenate([-np.ones((-rows, FW), int), G[:w + rows], G[w:]], 0)
    if bob: y = min(f[2] for g in s.feet for f in g) + s.oy; G = np.concatenate([G[bob:y], np.repeat(G[y - 1:y], bob, 0), G[y:]], 0)
    for q, dx, dy in feet: paste(G, q, dx, dy)
    if lean:
        o = -np.ones_like(G); H = FH - s.oy
        for y in range(FH):
            d = int(round(lean * max(0, FH - 6 - y) / H)); o[y] = np.roll(G[y], d)
        G = o
    if whole:
        G = turn(G, whole, FW / 2, FH - s.h / 2, n); ys = np.where((G >= 0).any(1))[0]; G = np.roll(G, FH - 1 - ys.max(), 0)
        xs = np.where((G >= 0).any(0))[0]; G = np.roll(G, (FW - 1 - xs.max() - xs.min()) // 2, 1)
    G = tidy(s, G)
    if up: G = np.concatenate([G[up:], -np.ones((up, FW), int)], 0)
    return G
def tidy(s, G):                       # after a cut: every coloured cell behind an ink edge again, no loose ink under the feet line
    P_ = np.pad(G, 1, constant_values=-1); near = lambda M, d8: sum(np.roll(np.roll(M, i, 0), j, 1) for i in (-1, 0, 1) for j in (-1, 0, 1) if (i or j) and (d8 or not (i and j))) > 0
    col = P_ > 0; P_[(P_ < 0) & near(col, False)] = 0; low = np.zeros(P_.shape, bool); low[s.oy + min(f[2] for g in s.feet for f in g) - 4:] = True
    P_[(P_ == 0) & low & ~near(P_ > 0, True)] = -1; return P_[1:-1, 1:-1]
def shut(s, G, how):
    for x0, y0, x1, y1 in s.eyes:
        X0, Y0 = s.at(x0, y0); X1, Y1 = s.at(x1, y1)
        for y in range(Y0 - 1, Y1 + 2):
            c = G[y, X0 - 2] if G[y, X0 - 2] > 0 else G[y, X1 + 2]
            for x in range(X0 - 1, X1 + 2):
                if G[y, x] == 0 or (G[y, x] >= 0 and s.C[G[y, x]].min() > 235): G[y, x] = c
        cx, cy = (X0 + X1) // 2, (Y0 + Y1) // 2
        if how == 'x':
            for i in range(-2, 4):
                for k in (0, 1): G[cy + i, min(cx + 3, cx + i + k)] = 0; G[cy + i, max(cx - 2, cx + 1 - i - k)] = 0
        else:
            for x, y in ((-3, 1), (-2, 0), (-1, -1), (0, -1), (1, -1), (2, 0), (3, 1)): G[cy + y, cx + x] = 0; G[cy + y + 1, cx + x] = 0 if abs(x) < 3 else G[cy + y + 1, cx + x]
def poses(s):
    id = s.id; T = lambda d: {'tail': d} if 'tail' in s.limbs else {'wl': d, 'wr': (-d if d < 0 or id == 'penguin' else -d * .25)} if s.limbs else None; f = {}
    f['idle'] = [pose(s), pose(s, limbs=T(4), rows=-1)]
    if id == 'frog':                                       # (it hops)
        f['walk'] = [pose(s, rows=-2), pose(s, rows=1, up=2), pose(s, up=4, rows=1), pose(s, rows=-1, up=1)]
    else:
        f['walk'] = [pose(s, T(8), [(2, 3), (-2, 0)]), pose(s, T(0), [(0, 0), (0, 0)], bob=1), pose(s, T(-8), [(-2, 0), (2, 3)]), pose(s, T(0), [(0, 0), (0, 0)], bob=1)]
    f['jump'] = [pose(s, T(-14), [(-1, 0), (1, 1)], rows=2)]
    f['fall'] = [pose(s, T(34 if s.id in FILL else 16), [(-1, 2), (1, 1)], rows=1)]
    f['shoot'] = [pose(s, T(10), rows=-2, lean=3)]
    f['dizzy'] = [pose(s, T(20), eyes='x')]
    if id == 'duck': f['glide'] = [pose(s, {'wl': 50, 'wr': -8}, tuck=2), pose(s, {'wl': -6, 'wr': 40}, tuck=2)]
    if id == 'capy': f['slam'] = [pose(s, tuck=4, rows=-4)]
    if id == 'otter': f['dash'] = [pose(s, T(-30), whole=62)]
    if id == 'penguin': f['slide'] = [pose(s, T(40), whole=68, eyes=None)]
    if id == 'cat': f['flip'] = [pose(s, T(30), [(3, 3), (-3, 3)], rows=-4)]
    return f
def small(s, p, size, box=None):      # a whole small animal (in a bubble) or its head (the life icon), straight from the picture at p px a cell
    a, m = s.src
    if box: x0, y0, x1, y1 = [int(v * P) for v in box]; a, m = a[y0:y1, x0:x1], m[y0:y1, x0:x1]
    g = cells(a, m, s.C, p); G = -np.ones((size, size), int); y = (size - g.shape[0] + 1) // 2; x = (size - g.shape[1]) // 2
    if box: g[-1][g[-1] >= 0] = 0
    G[y:y + g.shape[0], x:x + g.shape[1]] = g; P_ = np.pad(G, 1, constant_values=-1); c = P_ > 0
    e = sum(np.roll(c, d, ax) for d, ax in ((1, 0), (-1, 0), (1, 1), (-1, 1))) > 0; P_[(P_ < 0) & e] = 0; return P_[1:-1, 1:-1]
HEAD = {'duck': (8, 0, 48, 31), 'capy': (15, 14, 55, 48), 'otter': (8, 0, 50, 30), 'penguin': (7, 0, 49, 36), 'cat': (16, 0, 60, 38), 'frog': (3, 0, 50, 32)}
def life(s): x0, y0, x1, y1 = HEAD[s.id]; return small(s, max(x1 - x0, y1 - y0) * P / 23.0, 24, HEAD[s.id])
KEYS = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ'
def pack(G):                          # [x, y, w, h, runs]: a run is its length (left out when 1) and the colour's letter, '.' = nothing
    ys, xs = np.where(G >= 0); y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1; v = G[y0:y1, x0:x1].ravel(); o = []; i = 0
    while i < len(v):
        j = i
        while j < len(v) and v[j] == v[i]: j += 1
        o.append((str(j - i) if j - i > 1 else '') + ('.' if v[i] < 0 else KEYS[v[i]])); i = j
    return "[%d,%d,%d,%d,'%s']" % (x0, y0, x1 - x0, y1 - y0, ''.join(o))
def write(R, Fr):
    o = ["// The six animals (made by tools/animals/make.py from the owner's pictures tools/animals/*.webp - do not edit by hand).",
         '// 3 art cells per game pixel. f: 72x72 cells per pose, feet on the last row, facing right; small: 48x48, in a bubble; life: 24x24.',
         '// A frame is [x, y, w, h, runs]: a run is its length (none = 1) and a letter of pal (a, b, ...), "." = nothing.',
         '// at: per pose frame the points worn items hang on, [Hx, Hy, Ex, Ey, Nx, Ny, Bx, By, Wx, Wy] (head, eyes, throat, back, waist) in cells;',
         '// face: which glasses it wears, p (one lens, a profile) or f (two);',
         '// hide: the box (idle cells) cleared under a hat; rot: degrees a whole-turned pose turns its items by.',
         '// twin: letter -> role 0..3 (light -> dark) in the seat ramp of a second player with the same animal (design/animals.md).',
         'window.PG = window.PG || {};', '(function () {', '  const PG = window.PG;', '  PG.ANIMALS = {']
    for k, s in R.items():
        tw = {}
        for c, role in s.twin: tw[KEYS[s.col(c)]] = role
        o.append("    %s: {\n      pal: '%s',\n      twin: { %s }," % (k, ' '.join('%02x%02x%02x' % tuple(c) for c in s.C), ', '.join('%s: %d' % q for q in sorted(tw.items()))))
        o.append('      f: {'); o += ['        %s: [%s],' % (n, ',\n          '.join(pack(g) for g in L)) for n, L in Fr[k].items()]; o.append('      },')
        o.append("      face: '%s'," % ('p' if k == 'capy' else 'f'))          # (the capy shows one eye: the profile glasses)
        o.append('      at: {'); o += ['        %s: %s,' % (n, str([AT[id(g)] for g in L]).replace(' ', '')) for n, L in Fr[k].items() if n != 'dizzy']; o.append('      },')
        if k in HIDE: x0, y0, x1, y1 = HIDE[k]; o.append('      hide: [%d, %d, %d, %d],' % (*s.at(x0, y0), *s.at(x1, y1)))
        o += ['      rot: { %s: %d },' % (n, ROT[n]) for n in Fr[k] if n in ROT]
        o.append('      small: %s,\n      life: %s,\n    },' % (pack(small(s, 13.0, 48)), pack(life(s))))
    o += ['  };', '})();', '']; open(os.path.join(ROOT, 'src', 'animals.js'), 'w', encoding='utf8', newline='\n').write('\n'.join(o))
if __name__ == '__main__':
    R = {k: A(k) for k in BOX}; Fr = {k: poses(v) for k, v in R.items()}; write(R, Fr)
    if len(sys.argv) > 1:
        full = lambda g: np.pad(g, ((FH - len(g), 0), (0, FW - len(g))), constant_values=-1); rows = [[(R[k], g) for n in Fr[k] for g in Fr[k][n]] + [(R[k], full(small(R[k], 13.0, 48))), (R[k], full(life(R[k])))] for k in R]; c = max(len(r) for r in rows); S = np.zeros((len(rows) * FH, c * FW, 3), np.uint8) + np.array([34, 58, 72], np.uint8)
        for j, r in enumerate(rows):
            for i, (s, g) in enumerate(r): b = S[j * FH:(j + 1) * FH, i * FW:(i + 1) * FW]; b[g >= 0] = s.C[g[g >= 0]]
        Image.fromarray(S).resize((S.shape[1] * 2, S.shape[0] * 2), 0).save(sys.argv[1]); print({k: list(v) for k, v in Fr.items()}, S.shape)
