#!/usr/bin/env python3
"""Give every clip page the colours of its picture and a link to the next clip.

Run from the repository root after adding, removing or reordering clips in a grid:

    pip install pillow
    python3 tools/clip-pages.py
    python3 tools/optimize-images.py

The order of index.html, commercials.html and werk.html decides which clip is next.
"""
import colorsys
import re

from PIL import Image

GRIDS = ["index.html", "commercials.html", "werk.html"]
CARD = re.compile(r'<a href="([a-z]+\d+\.html)">\s*(<img[^>]*>)\s*<div class="overlay">\s*<h3>(.*?)</h3>', re.S)


def read(path):
    with open(path, encoding="utf-8", newline="") as f:
        return f.read()


def colours(src):
    """Return two deep colours that carry the mood of the picture, as "r g b"."""
    image = Image.open(src).convert("RGB")
    image.thumbnail((160, 90))
    bins = {}
    data = image.tobytes()
    for r, g, b in zip(data[::3], data[1::3], data[2::3]):
        h, s, v = colorsys.rgb_to_hsv(r / 255, g / 255, b / 255)
        weight = s * s * v
        entry = bins.setdefault(int(h * 24) % 24, [0, 0, 0, 0])
        for i, value in enumerate((weight, r * weight, g * weight, b * weight)):
            entry[i] += value
    ranked = sorted(bins.items(), key=lambda item: -item[1][0])
    first, main = ranked[0]
    other = next((e for k, e in ranked[1:] if 3 <= abs(k - first) <= 21 and e[0] > main[0] * 0.06), main)
    # A black and white picture keeps a neutral grey
    grey = sum(e[0] for e in bins.values()) / (image.width * image.height) < 0.004

    def deep(entry, value):
        r, g, b = (entry[i] / (entry[0] or 1) / 255 for i in (1, 2, 3))
        h, s, _ = colorsys.rgb_to_hsv(r, g, b)
        return " ".join(str(round(c * 255)) for c in colorsys.hsv_to_rgb(h, 0 if grey else min(s, 0.75), value))

    return deep(main, 0.40), deep(other, 0.30)


def main():
    for grid in GRIDS:
        cards = CARD.findall(read(grid))
        for i, (page, img, _) in enumerate(cards):
            html = old = read(page)
            a, b = colours(re.search(r' src="([^"]+)"', img)[1])

            def body(match):
                classes = [c for c in re.findall(r'class="([^"]*)"', match[0])[:1] or [""]][0].split()
                classes = [c for c in classes if c != "clip-page"] + ["clip-page"]
                return f'<body class="{" ".join(classes)}" style="--clip-a: {a}; --clip-b: {b}">'

            html = re.sub(r"<body[^>]*>", body, html, count=1)
            target, picture, title = cards[(i + 1) % len(cards)]
            src = re.search(r' src="([^"]+)"', picture)[1]
            srcset = re.search(r' srcset="([^"]+)"', picture)[1]
            block = f'''    <!-- next clip: written by tools/clip-pages.py -->
    <a class="next-clip" href="{target}">
        <img src="{src}" srcset="{srcset}" class="next-image" alt="">
        <span class="next-text"><span class="next-label">Next</span> {title}</span>
        <span class="next-progress"></span>
    </a>
    <!-- /next clip -->
'''
            html = re.sub(r"\r?\n    <!-- next clip:.*?<!-- /next clip -->\r?\n", "", html, flags=re.S)
            html = html.replace("    </footer>\n", "    </footer>\n\n" + block, 1)
            if html != old:
                with open(page, "w", encoding="utf-8", newline="") as f:
                    f.write(html)
                print("updated", page, a, "|", b)


if __name__ == "__main__":
    main()
