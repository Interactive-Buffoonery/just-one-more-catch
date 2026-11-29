"""One-off: download Pokopia art and shrink it to WebP.

Run by hand: uv run scripts/fetch_pokopia_art.py
Writes public/sprites/pokopia/*.webp and data/pokopia/sprites.json from
PokopiAPI, the Ditto cover, and public/pokopia/habitats/*.webp from the
Pokopia Wiki site. build_pokopia.py reads the sprite map and links each
habitat picture that exists. Needs cwebp on PATH. Not part of the build.
"""
# /// script
# dependencies = ["pillow"]
# ///

from collections import defaultdict
import json
from pathlib import Path
import re
import subprocess
import io
import tempfile
import urllib.request

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
API = "https://pokopiapi.com/api/v1/pokemon?page={}&limit=100"
CDN = "https://cdn.pokopiapi.com/images/pokemon/"
SPRITES = ROOT / "public/sprites/pokopia"
HABITATS = ROOT / "public/pokopia/habitats"
WIKI_HABITATS = "https://justatom.github.io/pokopia-wiki/sprites/habitats/"
KINDS = {"regular": "main", "basin": "basin", "event": "event"}
# the API names these two forms in Spanish
FILES = {"079-pikachu-pale": "palidachu.png", "108-snorlax-mossy": "musgorlax.png"}
# the CDN has no file for these, or serves another Pokémon's picture, so use the PokeAPI HOME render
HOME = "https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/home/{}.png"
MISSING = {"sableye.png": HOME.format(302), "mr-mime.png": HOME.format(122),
           "mime-jr.png": HOME.format(439), "gholdengo.png": HOME.format(1000)}


def get(url):
    request = urllib.request.Request(url, headers={"User-Agent": "jomc-art-fetch"})
    with urllib.request.urlopen(request, timeout=30) as response:
        return response.read()


def api_rows():
    rows, page = [], 1
    while True:
        body = json.loads(get(API.format(page)))
        rows += body["data"]
        if page >= body["pagination"]["totalPages"]:
            return rows
        page += 1


def slug(text):
    return re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-")


def basename(row) -> str:
    return (row.get("imageUrl") or "").rsplit("/", 1)[-1]


def choose(entry, group):
    """The API file for one wiki entry. Forms share a number, so match names."""
    files = [basename(r) for r in group if basename(r)]
    if entry["id"] in FILES:
        return FILES[entry["id"]]
    if len(group) == 1 and files:
        return files[0]
    name, form = slug(entry["name"]), slug(entry.get("form") or "")
    wanted = [slug(entry.get("alias") or "-"), f"{name}-{form}", f"{form}-{name}", name]
    for want in wanted:
        if f"{want}.png" in files:
            return f"{want}.png"
    if form in ("male", "female"):
        return f"{name}-{form}.png"
    raise SystemExit(f'No sprite for {entry["id"]}: {files}')


def shrink(png, out, size, quality=82):
    with tempfile.NamedTemporaryFile(suffix=".png") as tmp:
        tmp.write(png)
        tmp.flush()
        subprocess.run(["cwebp", "-quiet", "-q", str(quality), "-alpha_q", "90", "-resize", str(size), "0",
                        tmp.name, "-o", str(out)], check=True)


def sprites():
    groups = defaultdict(list)
    for row in api_rows():
        groups[(KINDS[row["dex"]["kind"]], int(row["dex"]["number"]))].append(row)
    entries = json.loads((ROOT / "data/pokopia/wiki-pokemon.json").read_text())
    for row in json.loads((ROOT / "data/pokopia/api-events.json").read_text()):
        entries.append({"id": f'event-{row["number"]:03d}-{row["name"].lower()}', "dex": "event",
                        "no": row["number"], "name": row["name"]})
    SPRITES.mkdir(parents=True, exist_ok=True)
    mapping = {}
    for entry in entries:
        name = choose(entry, groups[(entry["dex"], entry["no"])])
        out = SPRITES / f"{name[:-4]}.webp"
        if not out.exists():
            shrink(get(MISSING.get(name, CDN + name)), out, 96)
        mapping[entry["id"]] = f"pokopia/{out.name}"
    path = ROOT / "data/pokopia/sprites.json"
    path.write_text(json.dumps(dict(sorted(mapping.items())), indent=1, ensure_ascii=False) + "\n")
    print(f"{len(mapping)} entries, {len(set(mapping.values()))} sprites")


def cover():
    """No box art in our sources, so the cover is Ditto, the player character."""
    ditto = Image.open(io.BytesIO(get(CDN + "ditto.png"))).convert("RGBA")
    ditto = ditto.resize((208, 208), Image.Resampling.LANCZOS)
    canvas = Image.new("RGB", (256, 256), (168, 216, 160))
    canvas.paste(ditto, (24, 28), ditto)
    canvas.save(ROOT / "public/covers/pokopia.jpg", quality=88)


def habitats():
    """The wiki site has the 252 numbered pictures, 300px wide; event 8-12 have none yet."""
    HABITATS.mkdir(parents=True, exist_ok=True)
    rows = json.loads((ROOT / "data/pokopia/wiki-habitats.json").read_text())
    for row in rows:
        out = HABITATS / f'{row["id"]}.webp'
        if not out.exists():
            shrink(get(WIKI_HABITATS + row["img"]), out, 300, 75)
    print(f"{len(rows)} habitat pictures")


if __name__ == "__main__":
    sprites()
    cover()
    habitats()
