#!/usr/bin/env python3
"""Build the Rafcell Android catalog from Google Play's public device list."""
import argparse
import csv
import io
import json
from pathlib import Path
import urllib.request

SOURCE = "https://storage.googleapis.com/play_public/supported_devices.csv"
BRANDS = {
    "samsung": "samsung", "motorola": "motorola", "xiaomi": "xiaomi",
    "redmi": "redmi", "poco": "poco", "realme": "realme", "nokia": "nokia",
    "lge": "lg", "lg": "lg", "asus": "asus", "honor": "honor",
    "huawei": "huawei", "oppo": "oppo", "vivo": "vivo", "infinix": "infinix",
    "tecno": "tecno", "hotwav": "hotwav", "blackview": "blackview",
    "doogee": "doogee", "multilaser": "multi", "multi": "multi",
    "positivo": "positivo", "google": "google", "sony": "sony",
}

def clean(value):
    return " ".join((value or "").split())

def build_catalog(raw):
    if raw.startswith((b"\xff\xfe", b"\xfe\xff")):
        decoded = raw.decode("utf-16")
    else:
        decoded = raw.decode("utf-8-sig")
    reader = csv.DictReader(io.StringIO(decoded, newline=""))
    required = {"Retail Branding", "Marketing Name", "Device", "Model"}
    if not required.issubset(reader.fieldnames or []):
        raise ValueError("Unexpected Google Play CSV columns")
    groups = {}
    count = 0
    for row in reader:
        count += 1
        brand = BRANDS.get(clean(row.get("Retail Branding")).casefold())
        name = clean(row.get("Marketing Name"))
        code = clean(row.get("Model"))
        if not brand or not name or len(name) > 120 or len(code) > 80:
            continue
        names = groups.setdefault(brand, {})
        codes = names.setdefault(name, set())
        if code:
            codes.add(code)
    if count < 10000 or len(groups.get("samsung", {})) < 50:
        raise ValueError("Device list is unexpectedly small; keeping existing catalog")
    # Nomes e códigos confirmados nas declarações de conformidade da Motorola.
    # Conserva os modelos enquanto a lista do Google Play ainda não os inclui.
    curated = {
        "moto g15": {"XT2521-3"}, "moto g15 power": {"XT2521-5"},
        "moto g17": {"XT2623-1"}, "moto g17 power": {"XT2623-4"},
    }
    motorola = groups.setdefault("motorola", {})
    existing = {name.casefold(): name for name in motorola}
    for name, codes in curated.items():
        target = existing.get(name.casefold(), name)
        motorola.setdefault(target, set()).update(codes)
    # O Google Play lista apenas Android. Preserve os nomes comerciais de iPhone.
    groups["apple"] = {name: set() for name in [
        "iPhone 18 Pro Max",
        "iPhone 18 Pro",
        "iPhone 18",
        "iPhone 17e",
        "iPhone 17 Pro Max",
        "iPhone 17 Pro",
        "iPhone 17",
        "iPhone Air",
        "iPhone 16e",
        "iPhone 16 Pro Max",
        "iPhone 16 Pro",
        "iPhone 16 Plus",
        "iPhone 16",
        "iPhone 15 Pro Max",
        "iPhone 15 Pro",
        "iPhone 15 Plus",
        "iPhone 15",
        "iPhone 14 Pro Max",
        "iPhone 14 Pro",
        "iPhone 14 Plus",
        "iPhone 14",
        "iPhone 13 Pro Max",
        "iPhone 13 Pro",
        "iPhone 13 mini",
        "iPhone 13",
        "iPhone 12 Pro Max",
        "iPhone 12 Pro",
        "iPhone 12 mini",
        "iPhone 12",
        "iPhone 11 Pro Max",
        "iPhone 11 Pro",
        "iPhone 11",
        "iPhone XS Max",
        "iPhone XS",
        "iPhone XR",
        "iPhone X",
        "iPhone 8 Plus",
        "iPhone 8",
        "iPhone 7 Plus",
        "iPhone 7",
        "iPhone SE 2022",
        "iPhone SE 2020",
        "iPhone SE 2016",
        "iPhone 6s Plus",
        "iPhone 6s",
        "iPhone 6 Plus",
        "iPhone 6",
        "iPhone 5s",
        "iPhone 5c",
        "iPhone 5",
        "iPhone 4s",
        "iPhone 4",
        "iPhone 3GS",
        "iPhone 3G"
    ]}
    result = {}
    for brand, names in sorted(groups.items()):
        result[brand] = [
            [name, sorted(codes, key=lambda s: (s.casefold(), s))]
            for name, codes in sorted(names.items(), key=lambda item: (item[0].casefold(), item[0]))
        ]
    return json.dumps(result, ensure_ascii=False, separators=(",", ":")) + "\n"

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--input", type=Path, help="Read a local CSV for testing")
    parser.add_argument("--output", type=Path, default=Path("device-catalog.json"))
    args = parser.parse_args()
    if args.input:
        raw = args.input.read_bytes()
    else:
        request = urllib.request.Request(SOURCE, headers={"User-Agent": "RafcellDeviceCatalog/1.0"})
        with urllib.request.urlopen(request, timeout=90) as response:
            raw = response.read(32 * 1024 * 1024 + 1)
        if len(raw) > 32 * 1024 * 1024:
            raise ValueError("Device list exceeds size limit")
    output = build_catalog(raw)
    if args.output.exists() and args.output.read_text(encoding="utf-8") == output:
        print("Catalog unchanged")
        return
    temporary = args.output.with_suffix(args.output.suffix + ".tmp")
    temporary.write_text(output, encoding="utf-8")
    temporary.replace(args.output)
    print(f"Catalog updated: {len(output.encode('utf-8'))} bytes")

if __name__ == "__main__":
    main()
