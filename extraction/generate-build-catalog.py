"""Build the portal's English labels from the current game's extracted files.

Usage: python extraction/generate-build-catalog.py <unpacked Content directory> <game shipping executable>
       python extraction/generate-build-catalog.py --share-ids
"""
import json
import re
import struct
import sys
from pathlib import Path


class Archive:
    def __init__(self, data, offset=0):
        self.data = data
        self.offset = offset

    def read(self, fmt):
        (value,) = struct.unpack_from("<" + fmt, self.data, self.offset)
        self.offset += struct.calcsize(fmt)
        return value

    def string(self):
        count = self.read("i")
        encoding, width = ("utf-16-le", 2) if count < 0 else ("utf-8", 1)
        start = self.offset
        self.offset += abs(count) * width
        if count and self.data[self.offset - width:self.offset] != bytes(width):
            raise ValueError("Invalid Unreal string")
        return self.data[start:self.offset - width].decode(encoding) if count else ""

    def text_key(self):
        self.read("I")  # Key hash
        return self.string()


def localization(data):
    res = Archive(data, 16)
    if res.read("B") != 3:
        raise ValueError("Expected version 3 of Game.locres")
    table = Archive(data, res.read("q"))
    strings = []
    for _ in range(table.read("I")):
        strings.append(table.string())
        table.read("i")  # Reference count
    res.read("I")  # Entry count across all namespaces
    result = {}
    for _ in range(res.read("I")):
        namespace = res.text_key()
        entries = result.setdefault(namespace, {})
        for _ in range(res.read("I")):
            key = res.text_key()
            res.read("I")  # Source string hash
            index = res.read("i")
            if index >= 0:
                entries[key] = strings[index]
    return result


def asset_names(data):
    # UE 5.8 unversioned package summary, through the name count and offset.
    summary = Archive(data)
    if summary.read("I") != 0x9E2A83C1 or summary.read("i") != -9:
        raise ValueError("Unexpected DT_Attributes package summary")
    summary.offset = 52
    summary.string()  # Package name
    summary.read("I")  # Package flags
    count = summary.read("I")
    names = Archive(data, summary.read("I"))
    result = []
    for _ in range(count):
        result.append(names.string())
        names.read("I")  # Name hashes
    return result


def attribute_rows(data, names):
    # Each tagged row starts with its FName. The current row struct then
    # repeats it as the GameplayTag after the unversioned property headers.
    pattern = rb"(?P<id>[\s\S]{2}\x00{6})[\x00\x80]\x11[\s\S]?\x00\x03(?P=id)"
    matches = list(re.finditer(pattern, data))
    for index, match in enumerate(matches):
        name_index = int.from_bytes(match["id"], "little")
        if name_index < len(names) and names[name_index].startswith("EasyRPG."):
            end = matches[index + 1].start() if index + 1 < len(matches) else len(data)
            yield names[name_index], data[match.end():end]


def deep_rune_upgrades(data):
    # The native sigil upgrade records store five 64-bit fields. Find them via
    # the wide rune names in .rdata so addresses can move between game builds.
    if data[:2] != b"MZ":
        raise ValueError("Expected the Windows shipping executable")
    header = struct.unpack_from("<I", data, 0x3C)[0]
    sections = struct.unpack_from("<H", data, header + 6)[0]
    optional_size = struct.unpack_from("<H", data, header + 20)[0]
    if data[header:header + 4] != b"PE\0\0" or struct.unpack_from("<H", data, header + 24)[0] != 0x20B:
        raise ValueError("Expected a PE32+ executable")
    image_base = struct.unpack_from("<Q", data, header + 48)[0]
    offset = header + 24 + optional_size
    for index in range(sections):
        section = offset + index * 40
        if data[section:section + 8].rstrip(b"\0") == b".rdata":
            rva, length, raw_offset = struct.unpack_from("<III", data, section + 12)
            break
    else:
        raise ValueError("No read-only data section in the executable")
    rdata = data[raw_offset:raw_offset + length]
    base = image_base + rva

    def wide_string(pointer):
        start = pointer - base
        if not 0 <= start < len(rdata) - 2 or start % 2:
            return ""
        end = start
        while end < min(start + 400, len(rdata)) and rdata[end:end + 2] != b"\0\0":
            end += 2
        return rdata[start:end].decode("utf-16-le", errors="replace")

    rune_ids = ("Rune_Vein", "Rune_Delve", "Rune_Anvil")
    upgrades = {}
    for rune in rune_ids:
        encoded = (rune + "\0").encode("utf-16-le")
        for label in re.finditer(re.escape(encoded), rdata):
            pointer = struct.pack("<Q", base + label.start())
            for ref in re.finditer(re.escape(pointer), rdata):
                if ref.start() < 32 or ref.start() % 8:
                    continue
                sigil, position, modifier, kind = struct.unpack_from("<4Q", rdata, ref.start() - 32)
                sigil_id = wide_string(sigil)
                tag = wide_string(modifier)
                if not 1 <= position <= 4 or kind > 2 or not re.fullmatch(r"[A-Za-z]\w+", sigil_id):
                    continue
                if not re.fullmatch(r"EasyRPG\.Attributes\.Abilities\.\w+\.Modifier\.\w+", tag):
                    continue
                recipe = upgrades.setdefault(sigil_id, {})
                if rune in recipe and recipe[rune] != tag:
                    raise ValueError(f"Conflicting {rune} upgrades for {sigil_id}")
                recipe[rune] = tag
    if len(upgrades) < 20 or any(set(recipe) != set(rune_ids) for recipe in upgrades.values()):
        raise ValueError("Unexpected Deep Rune lookup in the executable")
    return upgrades


def catalog(content, game_exe):
    loc = localization((content / "Localization/Game/en/Game.locres").read_bytes())
    asset = content / "DwarvenRealms/Data/LocalizedDataTables/DT_Attributes"
    names = asset_names(asset.with_suffix(".uasset").read_bytes())
    rows = dict(attribute_rows(asset.with_suffix(".uexp").read_bytes(), names))
    if len(rows) < 700:
        raise ValueError("Unexpected DT_Attributes row layout")

    text = {}
    for namespace in ("DRItems", "DT_Attributes", "DRMonograms", "DRAttributes", "ST_Attributes"):
        text.update(loc.get(namespace, {}))
    items = {key.removesuffix(".InGameName"): value for key, value in loc["DT_Items"].items()
             if key.endswith(".InGameName") and value}
    attributes = {}
    for tag in (name for name in names if name.startswith("EasyRPG.")):
        name = text.get(tag + "_Name")
        description = text.get(tag + "_Description")
        parts = re.findall(rb"[A-Za-z0-9_%.]+_(?:Name|Desc(?:ription)?)(?=\x00)", rows.get(tag, b""))
        for part in parts:
            key = part.decode("ascii")
            label = text.get(key)
            if not label:
                continue
            if key.endswith("_Name"):
                name = name or label
            else:
                description = description or label
        if name:
            entry = [name]
            if tag.startswith("EasyRPG.Items.Modifiers.") and description:
                entry.append(re.sub(r"</?[\w.]+>", "", description))
            attributes[tag.removeprefix("EasyRPG.")] = entry
    oaths = {key.removesuffix("_DisplayName"): value for key, value in loc["DT_SubclassTrees"].items()
             if key.endswith("_DisplayName") and value}
    rune_upgrades = deep_rune_upgrades(game_exe.read_bytes())
    modifiers = {key.removesuffix("_Description"): value for key, value in text.items()
                 if key.startswith("EasyRPG.Attributes.Abilities.") and ".Modifier." in key
                 and key.endswith("_Description") and value}
    sigils = {}
    for sigil, runes in rune_upgrades.items():
        tag = next(iter(runes.values())).split(".Modifier.")[0]
        name = text.get(tag + ".DamageMultiplier_Name", "").removesuffix(" Damage")
        if name:
            sigils[sigil] = name
    card_text = loc["DRRuptureCards"]
    card_asset = content / "DwarvenRealms/UI/Data/DT_RuptureCards.uasset"
    cards = {}
    for row in asset_names(card_asset.read_bytes()):
        if not re.fullmatch(r"[CLMR]-[A-Z0-9-]+", row):
            continue
        name = card_text.get(row + ".Name") or card_text.get(row + ".Title")
        if not name:
            continue
        effect, _, completion = card_text.get(row + ".Text", "").partition(" With all 4: ")
        cards[row] = {"name": name, "effect": effect}
        if completion:
            cards[row]["completion"] = completion[0].upper() + completion[1:]
    return {"items": items, "attributes": attributes, "oaths": oaths, "races": loc["ST_Races"], "cards": cards,
            "sigils": sigils, "sigilModifiers": modifiers, "deepRuneUpgrades": rune_upgrades}


def update_share_ids(data, output):
    # Existing positions are part of published links, including retired keys.
    ids = json.loads(output.read_text(encoding="utf-8")) if output.exists() else []
    known = set(ids)
    groups = ("attributes", "sigilModifiers", "cards", "sigils", "races", "oaths", "items")
    enums = ("Axe", "Bow", "Fists", "Maul", "Scythe", "Spear", "Sword", "Wand",
             "Normal", "Legendary", "Flawless", "Unique")
    for entries in (enums, *(sorted(data[group]) for group in groups)):
        for key in entries:
            if key not in known:
                known.add(key)
                ids.append(key)
    output.write_text(json.dumps(ids, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    data_dir = Path(__file__).resolve().parents[1] / "src/data"
    output = data_dir / "buildCatalog.generated.json"
    if sys.argv[1:] == ["--share-ids"]:
        data = json.loads(output.read_text(encoding="utf-8"))
    else:
        data = catalog(Path(sys.argv[1]), Path(sys.argv[2]))
        output.write_text(json.dumps(data, ensure_ascii=False, indent=2, sort_keys=True) + "\n", encoding="utf-8")
    update_share_ids(data, data_dir / "buildShareIds.generated.json")
