"""Refresh Pokopia art and shrink it to WebP.

Run by hand: uv run scripts/fetch_pokopia_art.py [--habitats-only]
Writes the sprites, Ditto cover, and habitat WebPs and their manifests.
Needs cwebp on PATH. Not part of the build.
"""
# /// script
# dependencies = ["pillow"]
# ///

import argparse
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
import json
from pathlib import Path
import re
import subprocess
import io
import tempfile
import unicodedata
from urllib.error import HTTPError
import urllib.request

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
API = "https://pokopiapi.com/api/v1/pokemon?page={}&limit=100"
CDN = "https://cdn.pokopiapi.com/images/pokemon/"
SPRITES = ROOT / "public/sprites/pokopia"
HABITATS = ROOT / "public/pokopia/habitats"
SNAPSHOTS = ROOT / "data/pokopia"
HABITAT_CDN = "https://cdn.pokopiapi.com/images/habitats/"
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


def api_rows(query=""):
    rows, page = [], 1
    while True:
        body = json.loads(get(API.format(page) + query))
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


def habitat_name(name):
    return re.sub(r"[^a-z0-9]", "", unicodedata.normalize("NFKD", name).lower())


def habitat_sources(rows, pack):
    # The API gives each habitat's name and image under its Pokémon, without a
    # habitat number. Cross-check the name against Pokémon dex and slot numbers
    # from our numbered habitat pairings.
    by_name = defaultdict(lambda: defaultdict(set))
    for pokemon in api_rows("&lang=en"):
        dex = pokemon["dex"]
        slot = KINDS[dex["kind"]], int(dex["number"])
        for habitat in pokemon["habitats"]:
            url = habitat["iconUrl"] or ""
            file = url.removeprefix(HABITAT_CDN)
            if re.fullmatch(r"[a-z0-9][a-z0-9-]*\.(?:png|webp)", file):
                by_name[habitat_name(habitat["name"])][file].add(slot)

    slots = {r["id"]: (r["dex"], r["no"])
             for r in json.loads((SNAPSHOTS / "wiki-pokemon.json").read_text())}
    slots.update({f'event-{r["number"]:03d}-{r["name"].lower()}': ("event", r["number"])
                  for r in json.loads((SNAPSHOTS / "api-events.json").read_text())})
    by_habitat = defaultdict(set)
    for pokemon in json.loads((SNAPSHOTS / "serebii-pokemon.json").read_text()):
        for pairing in pokemon["habitats"]:
            by_habitat[pairing["habitat"]].add(slots[pokemon["id"]])
    for event in pack["eventHabitats"]:
        for pokemon in pack["events"]:
            if event["name"] in pokemon["habitats"]:
                by_habitat[event["id"]].add(("event", pokemon["number"]))

    aliases = json.loads((SNAPSHOTS / "habitat-art-aliases.json").read_text())
    for row in rows:
        key = row["id"]
        for name in (row["name"], aliases.get(key, "")):
            matches = [file for file, api_slots in by_name[habitat_name(name)].items()
                       if api_slots & by_habitat[key]]
            if len(matches) > 1:
                raise SystemExit(f"Ambiguous PokopiAPI habitat artwork for {key}: {matches}")
            if matches:
                yield key, matches[0]
                break


def habitats():
    pack = json.loads((ROOT / "data/pokopia.json").read_text())
    rows = json.loads((SNAPSHOTS / "wiki-habitats.json").read_text()) + pack["eventHabitats"]
    candidates = dict(habitat_sources(rows, pack))
    HABITATS.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=HABITATS.parent) as directory:
        staging = Path(directory)

        def download(candidate):
            key, file = candidate
            try:
                image = get(HABITAT_CDN + file)
            except HTTPError as error:
                if error.code not in (404, 410):
                    raise
                print(f"PokopiAPI image unavailable for {key}: {file}")
                return None
            shrink(image, staging / f"{key}.webp", 300, 75)
            return key, file

        with ThreadPoolExecutor(4) as pool:
            images = dict(result for result in pool.map(download, candidates.items()) if result)
        missing = [r["id"] for r in rows if r["id"] not in images]
        manifest = json.dumps({"images": images, "missing": missing}, indent=2) + "\n"
        staged_manifest = staging / "habitat-art.json"
        staged_manifest.write_text(manifest)
        for file in staging.glob("*.webp"):
            file.replace(HABITATS / file.name)
        staged_manifest.replace(SNAPSHOTS / "habitat-art.json")
        for file in HABITATS.glob("*.webp"):
            if file.stem not in images:
                file.unlink()
    print(f"{len(images)} habitat pictures, {len(missing)} missing")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--habitats-only", action="store_true", help="Refresh only habitat art")
    if not parser.parse_args().habitats_only:
        sprites()
        cover()
    habitats()
