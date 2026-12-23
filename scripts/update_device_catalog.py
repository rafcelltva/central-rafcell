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

def merge_previous(groups, previous):
    """Keep previously published Android models when the feed drops a row."""
    if not isinstance(previous, dict):
        raise ValueError("Invalid previous catalog")
    for brand in set(BRANDS.values()):
        entries = previous.get(brand, [])
        if not isinstance(entries, list):
            raise ValueError("Invalid previous brand catalog")
        names = groups.setdefault(brand, {})
        existing = {name.casefold(): name for name in names}
        for entry in entries:
            if not isinstance(entry, list) or len(entry) != 2:
                raise ValueError("Invalid previous device entry")
            name, codes = entry
            if not isinstance(name, str) or not name or len(name) > 120 or not isinstance(codes, list):
                raise ValueError("Invalid previous device name or codes")
            target = existing.setdefault(name.casefold(), name)
            target_codes = names.setdefault(target, set())
            for code in codes:
                if not isinstance(code, str) or len(code) > 80:
                    raise ValueError("Invalid previous device code")
                if code:
                    target_codes.add(code)

def build_catalog(raw, previous=None):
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
    if previous is not None:
        merge_previous(groups, previous)
    # Nomes e códigos de iPhone publicados pela Apple em support.apple.com/pt-br/108044.
    groups["apple"] = {name: set(codes) for name, codes in [
        ["iPhone Duo",["A3447","A3719","A3721","A3720"]],
        ["iPhone 18 Pro Max",["A3473","A3716","A3718","A3717"]],
        ["iPhone 18 Pro",["A3472","A3713","A3715","A3714"]],
        ["iPhone 17e",["A3575","A3635","A3634"]],
        ["iPhone 17 Pro Max",["A3257","A3525","A3527","A3526"]],
        ["iPhone 17 Pro",["A3256","A3522","A3524","A3523"]],
        ["iPhone 17",["A3258","A3519","A3521","A3520"]],
        ["iPhone Air",["A3260","A3516","A3518","A3517"]],
        ["iPhone 16e",["A3212","A3408","A3410","A3409"]],
        ["iPhone 16 Pro Max",["A3084","A3295","A3297","A3296"]],
        ["iPhone 16 Plus",["A3082","A3289","A3291","A3290"]],
        ["iPhone 16",["A3081","A3286","A3288","A3287"]],
        ["iPhone 15 Pro Max",["A2849","A3105","A3108","A3106"]],
        ["iPhone 15 Pro",["A2848","A3101","A3104","A3102"]],
        ["iPhone 15 Plus",["A2847","A3093","A3096","A3094"]],
        ["iPhone 15",["A2846","A3089","A3092","A3090"]],
        ["iPhone 14 Pro Max",["A2651","A2893","A2896","A2895","A2894"]],
        ["iPhone 14 Pro",["A2650","A2889","A2892","A2891","A2890"]],
        ["iPhone 14 Plus",["A2632","A2885","A2888","A2887","A2886"]],
        ["iPhone 14",["A2649","A2881","A2884","A2883","A2882"]],
        ["iPhone SE 2022",["A2595","A2782","A2784","A2785","A2783"]],
        ["iPhone 13 Pro Max",["A2484","A2641","A2644","A2645","A2643"]],
        ["iPhone 13 Pro",["A2483","A2636","A2639","A2640","A2638"]],
        ["iPhone 13",["A2482","A2631","A2634","A2635","A2633"]],
        ["iPhone 13 mini",["A2481","A2626","A2629","A2630","A2628"]],
        ["iPhone 12 Pro Max",["A2342","A2410","A2412","A2411"]],
        ["iPhone 12 Pro",["A2341","A2406","A2408","A2407"]],
        ["iPhone 12",["A2172","A2402","A2404","A2403"]],
        ["iPhone 12 mini",["A2176","A2398","A2400","A2399"]],
        ["iPhone SE 2020",["A2275","A2298","A2296"]],
        ["iPhone 11 Pro",["A2160","A2217","A2215"]],
        ["iPhone 11 Pro Max",["A2161","A2220","A2218"]],
        ["iPhone 11",["A2111","A2223","A2221"]],
        ["iPhone XS",["A1920","A2097","A2098","A2099","A2100"]],
        ["iPhone XS Max",["A1921","A2101","A2102","A2103","A2104"]],
        ["iPhone XR",["A1984","A2105","A2106","A2107","A2108"]],
        ["iPhone X",["A1865","A1901","A1902"]],
        ["iPhone 8",["A1863","A1905","A1906"]],
        ["iPhone 8 Plus",["A1864","A1897","A1898"]],
        ["iPhone 16 Pro",["A3083","A3292"]],
        ["iPhone 7 Plus",["A1661","A1784","A1785"]],
        ["iPhone SE 2016",["A1723","A1662","A1724"]],
        ["iPhone 3G",[]],
        ["iPhone 3GS",[]],
        ["iPhone 4",[]],
        ["iPhone 4s",[]],
        ["iPhone 5",[]],
        ["iPhone 5c",[]],
        ["iPhone 5s",[]],
        ["iPhone 6",[]],
        ["iPhone 6 Plus",[]],
        ["iPhone 6s",[]],
        ["iPhone 6s Plus",[]],
        ["iPhone 7",[]],
        ["iPhone Original",[]]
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
    previous = json.loads(args.output.read_text(encoding="utf-8")) if args.output.exists() else None
    output = build_catalog(raw, previous)
    if args.output.exists() and args.output.read_text(encoding="utf-8") == output:
        print("Catalog unchanged")
        return
    temporary = args.output.with_suffix(args.output.suffix + ".tmp")
    temporary.write_text(output, encoding="utf-8")
    temporary.replace(args.output)
    print(f"Catalog updated: {len(output.encode('utf-8'))} bytes")

if __name__ == "__main__":
    main()
