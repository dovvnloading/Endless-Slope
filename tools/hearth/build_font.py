"""Build the Hearth pixel typeface from the bitmaps in glyphs.py.

Usage, from the repository root (needs Python with fontTools and brotli):

    python tools/hearth/build_font.py assets/ui


Three files: Hearth Regular and Bold (seven-pixel capitals, eight pixels to
the em) and Hearth Display (the same letters doubled and smoothed, sixteen
pixels to the em). Outlines are exact pixel edges, so text set at a multiple
of the em lands on whole pixels.
"""
import sys
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen
from glyphs import G

ROWS = 9  # seven above the baseline, two below

def grid(rows):
    w = max(len(r) for r in rows)
    rows = [r.ljust(w, '.') for r in rows] + ['.' * w] * (ROWS - len(rows))
    return [[c == '#' for c in r] for r in rows[:ROWS]]

def embolden(b):
    return [[(x < len(row) and row[x]) or (x > 0 and row[x - 1]) for x in range(len(row) + 1)] for row in b]

def scale2x(b):
    """EPX: double the bitmap and round its stair-steps."""
    h, w = len(b), len(b[0]); at = lambda y, x: b[y][x] if 0 <= y < h and 0 <= x < w else False
    out = [[False] * (w * 2) for _ in range(h * 2)]
    for y in range(h):
        for x in range(w):
            p, a, r, l, d = at(y, x), at(y - 1, x), at(y, x + 1), at(y, x - 1), at(y + 1, x)
            out[2 * y][2 * x] = a if (l == a and l != d and a != r) else p
            out[2 * y][2 * x + 1] = r if (a == r and a != l and r != d) else p
            out[2 * y + 1][2 * x] = l if (d == l and d != r and l != a) else p
            out[2 * y + 1][2 * x + 1] = d if (r == d and r != a and d != l) else p
    return out

def contours(b, top):
    """Closed outlines around the ink: clockwise outside, counter-clockwise for holes."""
    h, w = len(b), len(b[0]); at = lambda y, x: 0 <= y < h and 0 <= x < w and b[y][x]
    edges = {}
    def add(p, q): edges.setdefault(p, []).append(q)
    for y in range(h):
        for x in range(w):
            if not b[y][x]: continue
            Y = top - y                      # this pixel spans Y-1 .. Y
            if not at(y - 1, x): add((x, Y), (x + 1, Y))
            if not at(y, x + 1): add((x + 1, Y), (x + 1, Y - 1))
            if not at(y + 1, x): add((x + 1, Y - 1), (x, Y - 1))
            if not at(y, x - 1): add((x, Y - 1), (x, Y))
    loops = []
    while edges:
        start = next(iter(edges)); loop = [start]; cur = start; prev = None
        while True:
            options = edges[cur]
            if len(options) > 1 and prev is not None:
                # Where two pixels touch at a corner, turn right so each keeps its own outline.
                dx, dy = cur[0] - prev[0], cur[1] - prev[1]
                options.sort(key=lambda q: -((q[0] - cur[0]) * dy - (q[1] - cur[1]) * dx))
            nxt = options.pop(0)
            if not options: del edges[cur]
            prev, cur = cur, nxt
            if cur == start: break
            loop.append(cur)
        # Drop points that lie on a straight run.
        tidy = [p for i, p in enumerate(loop) if not ((loop[i - 1][0] == p[0] == loop[(i + 1) % len(loop)][0]) or (loop[i - 1][1] == p[1] == loop[(i + 1) % len(loop)][1]))]
        loops.append(tidy)
    return loops

def build(family, style, weight, path, unit, em, shape, space, lift=7):
    order = ['.notdef'] + ['uni%04X' % ord(c) for c in G]
    cmap = {ord(c): 'uni%04X' % ord(c) for c in G}
    glyphs, metrics = {}, {}
    pen = TTGlyphPen(None)
    for x0, y0, x1, y1 in [(0, 0, 4, 7)]:
        pen.moveTo((unit, 0)); pen.lineTo((unit, 7 * unit * lift // 7)); pen.lineTo((5 * unit, 7 * unit * lift // 7)); pen.lineTo((5 * unit, 0)); pen.closePath()
    glyphs['.notdef'] = pen.glyph(); metrics['.notdef'] = (6 * unit, unit)
    for ch, rows in G.items():
        b = shape(grid(rows)); name = 'uni%04X' % ord(ch); pen = TTGlyphPen(None)
        for loop in contours(b, lift):
            pen.moveTo((loop[0][0] * unit, loop[0][1] * unit))
            for p in loop[1:]: pen.lineTo((p[0] * unit, p[1] * unit))
            pen.closePath()
        glyphs[name] = pen.glyph()
        width = len(b[0]) if ch != ' ' else space - 1
        metrics[name] = ((width + 1) * unit if ch != ' ' else space * unit, 0)
    fb = FontBuilder(em, isTTF=True)
    fb.setupGlyphOrder(order); fb.setupCharacterMap(cmap); fb.setupGlyf(glyphs); fb.setupHorizontalMetrics(metrics)
    ascent, descent = (lift + 1) * unit, -(ROWS - 7) * unit * (lift // 7)
    fb.setupHorizontalHeader(ascent=ascent, descent=descent, lineGap=0)
    fb.setupNameTable({'familyName': family, 'styleName': style})
    fb.setupOS2(sTypoAscender=ascent, sTypoDescender=descent, sTypoLineGap=0, usWinAscent=ascent, usWinDescent=-descent, usWeightClass=weight, sxHeight=5 * unit * lift // 7, sCapHeight=lift * unit, fsSelection=0x20 if weight > 500 else 0x40)
    fb.updateHead(macStyle=1 if weight > 500 else 0)
    fb.setupPost(); fb.setupMaxp()
    fb.font.flavor = 'woff2'; fb.font.save(path + '.woff2')
    return len(order)

if __name__ == '__main__':
    out = sys.argv[1] if len(sys.argv) > 1 else '.'
    plain = lambda b: b
    display = lambda b: embolden(scale2x(b))
    print(build('Hearth', 'Regular', 400, out + '/hearth', 125, 1000, plain, 4),
          build('Hearth', 'Bold', 700, out + '/hearth-bold', 125, 1000, embolden, 5),
          build('Hearth Display', 'Regular', 400, out + '/hearth-display', 125, 2000, display, 8, lift=14))
