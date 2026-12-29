#!/usr/bin/env python3
"""Make responsive WebP versions of the site's images and point the pages at them.

Run from the repository root after adding or replacing an image:

    pip install pillow
    python3 tools/optimize-images.py

In the HTML, add a new picture the usual way: <img src="images/new.jpg" alt="...">.
The script fills in srcset, sizes and loading. The original JPGs are not modified.
"""
import glob
import os
import re
from concurrent.futures import ThreadPoolExecutor

from PIL import Image, ImageOps

OUT = "images/web"
WIDTHS = [640, 960, 1280, 1920, 2560]
QUALITY = 92  # high on purpose: lower settings smooth away the film grain
EAGER = 2  # first row of a grid page loads at once, the rest when scrolled near

SIZES_GRID = "(max-width: 768px) 100vw, 50vw"
SIZES_FULL = "100vw"
SIZES_COVER = "(max-width: 768px) 60vh, max(100vw, 178vh)"  # fills the screen height
SIZES_BIG = "(max-width: 768px) 100vw, 67vw"
SIZES_SMALL = "(max-width: 768px) 100vw, 34vw"
SIZES_RELATED = "(max-width: 768px) 100vw, (max-width: 1280px) 50vw, 640px"
SIZES_ABOUT = "(max-width: 800px) 100vw, 760px"


def variants(src):
    """Return [(path, width)] for src, encoding files that are missing or stale."""
    name = os.path.splitext(os.path.relpath(src, "images"))[0]
    slug = re.sub(r"[^A-Za-z0-9]+", "-", name).strip("-").lower()
    image = ImageOps.exif_transpose(Image.open(src))
    top = min(image.width, WIDTHS[-1])
    result = [(f"{OUT}/{slug}-{width}.webp", width)
              for width in [w for w in WIDTHS if w < top * 0.85] + [top]]

    def encode(item):
        path, width = item
        height = round(image.height * width / image.width)
        resized = image if width == image.width else image.resize((width, height), Image.LANCZOS)
        # Keep the colour profile: many stills are Display P3.
        resized.save(path, "WEBP", quality=QUALITY, method=6,
                     icc_profile=image.info.get("icc_profile"))

    stale = [item for item in result
             if not os.path.exists(item[0]) or os.path.getmtime(item[0]) < os.path.getmtime(src)]
    if stale:
        image.load()
        with ThreadPoolExecutor() as pool:
            list(pool.map(encode, stale))
    return result


def main():
    os.makedirs(OUT, exist_ok=True)
    for page in sorted(glob.glob("*.html")):
        with open(page, encoding="utf-8", newline="") as f:
            html = f.read()
        count = 0

        def rewrite(match):
            nonlocal count
            tag = match.group(0)
            if "hero-image" in tag:  # opening slideshow: written by hand in index.html
                return tag
            src = (re.search(r'\sdata-src="([^"]+)"', tag) or re.search(r'\ssrc="([^"]+)"', tag)).group(1)
            if not os.path.isfile(src):
                return tag
            still = "clip-still" in tag
            next_clip = "next-image" in tag
            if not still and not next_clip:
                count += 1
            about = "about-image" in tag
            related = 'class="related-videos"' in html[:match.start()]
            item = re.findall(r'class="grid-item([^"]*)"', html[:match.start()])
            size = item[-1] if item else ""
            sizes = (SIZES_COVER if next_clip
                     else SIZES_FULL if still or "size-full" in size
                     else SIZES_BIG if "size-big" in size
                     else SIZES_SMALL if "size-small" in size or "size-third" in size
                     else SIZES_ABOUT if about else SIZES_RELATED if related else SIZES_GRID)
            tag = re.sub(r'\s(?:data-src|src|srcset|sizes|loading|decoding|fetchpriority)="[^"]*"', "", tag)
            srcset = ", ".join(f"{path} {width}w" for path, width in variants(src))
            below_hero = 'class="hero"' in html
            if not still and (next_clip or related or below_hero or count > EAGER):
                extra = ' loading="lazy" decoding="async"'
            else:
                extra = ' fetchpriority="high"'
            return f'<img src="{src}" srcset="{srcset}" sizes="{sizes}"{extra}' + tag[len("<img"):]

        new = re.sub(r"<img\b[^>]*>", rewrite, html)
        if new != html:
            with open(page, "w", encoding="utf-8", newline="") as f:
                f.write(new)
            print("updated", page)


if __name__ == "__main__":
    main()
