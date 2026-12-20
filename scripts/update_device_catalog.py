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
