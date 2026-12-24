"""Build the Mini App's search catalog from the CC BY 4.0 GeoNames exports."""

from collections import Counter
import gzip
import io
from pathlib import Path
import shutil
import sqlite3
import tempfile
import unicodedata
from urllib.request import urlopen
import zipfile


BASE = "https://download.geonames.org/export/dump/"
OUTPUT = Path(__file__).resolve().parents[1] / "src/data/places.sqlite.gz"


def fetch(filename):
    with urlopen(BASE + filename, timeout=60) as response:
        return response.read()


def normalize(text):
    return "".join(
        char for char in unicodedata.normalize("NFKD", text)
        if not unicodedata.category(char).startswith("M")
    ).lower().strip()


def names_by_code(filename, value_column):
    names = {}
    for line in fetch(filename).decode("utf-8").splitlines():
        if line and not line.startswith("#"):
            fields = line.split("\t")
            names[fields[0]] = fields[value_column]
    return names


def cities():
    countries = names_by_code("countryInfo.txt", 4)
    regions = names_by_code("admin1CodesASCII.txt", 1)
    districts = names_by_code("admin2Codes.txt", 1)
    with zipfile.ZipFile(io.BytesIO(fetch("cities500.zip"))) as archive:
        with io.TextIOWrapper(archive.open("cities500.txt"), encoding="utf-8") as rows:
            for row in rows:
                fields = row.rstrip("\n").split("\t")
                place_id, name, ascii_name, aliases = fields[:4]
                country_code = fields[8]
                region_code = country_code + "." + fields[10]
                region = regions.get(region_code, "")
                if normalize(region) == normalize(name):
                    region = ""
                label = ", ".join(filter(None, (name, region, countries.get(country_code, country_code))))
                yield (
                    int(place_id), label, districts.get(region_code + "." + fields[11], ""),
                    int(fields[14]), name, ascii_name, aliases,
                )


def build():
    places = list(cities())
    counts = Counter(place[1] for place in places)
    used_labels = set()
    with tempfile.TemporaryDirectory(prefix="sitters-places-") as directory:
        database = Path(directory) / "places.sqlite"
        with sqlite3.connect(database) as conn:
            conn.executescript("""
                CREATE TABLE places (
                    id INTEGER PRIMARY KEY,
                    label TEXT NOT NULL,
                    key TEXT NOT NULL,
                    population INTEGER NOT NULL
                );
                CREATE TABLE place_names (
                    key TEXT NOT NULL,
                    place_id INTEGER NOT NULL,
                    PRIMARY KEY (key, place_id)
                ) WITHOUT ROWID;
            """)
            for place_id, label, district, population, name, ascii_name, aliases in sorted(
                places, key=lambda city: (-city[3], city[0])
            ):
                if counts[label] > 1 and district:
                    label = label.replace(", ", ", " + district + ", ", 1)
                if label in used_labels:
                    continue
                used_labels.add(label)
                conn.execute("INSERT INTO places VALUES (?, ?, ?, ?)", (place_id, label, normalize(label), population))
                keys = {normalize(alias) for alias in aliases.split(",")}
                keys.update((normalize(name), normalize(ascii_name)))
                conn.executemany("INSERT INTO place_names VALUES (?, ?)", (
                    (key, place_id) for key in sorted(keys) if len(key) >= 2
                ))
        OUTPUT.parent.mkdir(parents=True, exist_ok=True)
        with database.open("rb") as source, OUTPUT.open("wb") as target:
            with gzip.GzipFile(fileobj=target, filename="", compresslevel=7, mtime=0) as compressed:
                shutil.copyfileobj(source, compressed)
    print(f"Wrote {len(used_labels):,} places to {OUTPUT.name} ({OUTPUT.stat().st_size:,} bytes).")


if __name__ == "__main__":
    build()
