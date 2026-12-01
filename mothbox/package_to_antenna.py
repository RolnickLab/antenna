#!/usr/bin/env python3
"""Turn a Mothbot Classify package (an unzipped "Export zip for a collaborator") into
one JSON file that `import_into_antenna.py` loads into Antenna.

    python3 mothbox/package_to_antenna.py <unzipped-package-folder> [out.json]

Standard library only. Reads the package in either field-name style (snake_case up to
format 3, camelCase from format 4). For each photo it writes the detections with:

- an upright box in pixels (Antenna has no rotated boxes yet; the box around the corners),
- the machine identification (taxon, rank, score, algorithm), if any,
- the determination when a person made it (taxon or Non-Target, who, when).
"""

import json
import os
import re
import sys

RENAMED_BACK = {
    "identifierType": "classifier_type",
    "identifierID": "classifier_id",
    "identificationScore": "confidence",
    "taxaList": "species_list",
    "taxaListExclusions": "species_list_exclusions",
    "identifiedAt": "classified_at",
    "isNonTarget": "is_error",
}
VALUES_BACK = {"classifier_type": {"machine": "bot"}, "classification_type": {"nonTarget": "error"}}
RANKS = ["kingdom", "phylum", "class", "order", "family", "genus", "species"]
NO_MACHINE_ID = {"No Machine ID", "mothbot"}


def snake(key):
    if key in RENAMED_BACK:
        return RENAMED_BACK[key]
    if "_" in key or not re.search(r"[A-Z]", key):
        return key
    key = re.sub(r"ID(?=[A-Z]|$)", "Id", key)
    key = re.sub(r"DOI(?=[A-Z]|$)", "Doi", key)
    return re.sub(r"([a-z0-9])([A-Z])", r"\1_\2", key).lower()


def normalize(row):
    out = {}
    for key, value in row.items():
        k = snake(key)
        out[k] = VALUES_BACK.get(k, {}).get(value, value) if isinstance(value, str) else value
    return out


def read_ndjson(path):
    rows = []
    if not os.path.exists(path):
        return rows
    with open(path, encoding="utf-8") as f:
        for line in f:
            line = line.strip()
            if not line:
                continue
            try:
                value = json.loads(line)
            except ValueError:
                continue
            if isinstance(value, dict):
                rows.append(normalize(value))
    return rows


def taxon_name_and_rank(row):
    """(name, RANK) of a row's taxon; None for rows without one."""
    taxon = row.get("taxon") or {}
    if isinstance(taxon, dict):
        name = (taxon.get("scientificName") or "").strip()
        rank = (taxon.get("taxonRank") or "").strip().upper()
        if not name:
            for r in reversed(RANKS):
                value = (taxon.get(r) or "").strip()
                if value:
                    name, rank = (f"{taxon.get('genus', '').strip()} {value}".strip() if r == "species" else value), r.upper()
                    break
        if name:
            return name, rank or "UNKNOWN"
    label = (row.get("label") or "").strip()
    m = re.match(r"^([A-Z]+)_(.+)$", label)
    if m and m.group(1).lower() in RANKS:
        return m.group(2).strip(), m.group(1)
    return (label, "UNKNOWN") if label else None


# Labels the detector gives every detection before anything identifies it: not an identification.
PLACEHOLDER_LABELS = {"creature", "unknown", ""}


def is_placeholder(row):
    """A row whose only "identification" is the detector's placeholder label (no taxon)."""
    taxon = row.get("taxon")
    has_taxon = isinstance(taxon, dict) and any(str(v or "").strip() for v in taxon.values())
    return not has_taxon and (row.get("label") or "").strip().lower() in PLACEHOLDER_LABELS


def is_non_target(row):
    label = (row.get("label") or "").upper()
    return row.get("classification_type") == "error" or row.get("is_error") is True or label.startswith(("NON_TARGET", "ERROR"))


def time_of(row):
    t = row.get("classified_at")
    return t if isinstance(t, (int, float)) else float("-inf")


def main():
    if len(sys.argv) < 2:
        print(__doc__)
        sys.exit(1)
    root = sys.argv[1]
    out_path = sys.argv[2] if len(sys.argv) > 2 else os.path.join(root, "antenna-import.json")

    with open(os.path.join(root, "dataset.json"), encoding="utf-8") as f:
        manifest = {snake(k): v for k, v in json.load(f).items()}
    records = {snake(k): v for k, v in (manifest.get("records") or {}).items()}
    classifications_dir = (manifest.get("folders") or {}).get("classifications", "03_classifications/")

    patches = read_ndjson(os.path.join(root, records.get("patches", "02_records/patches.ndjson")))
    sources = {s["patch_id"]: s for s in read_ndjson(os.path.join(root, records.get("patch_sources", "02_records/patch-sources.ndjson")))}
    current = {c["patch_id"]: c for c in read_ndjson(os.path.join(root, records.get("current_classifications", "02_records/current-classifications.ndjson")))}

    bot_by_patch = {}
    cdir = os.path.join(root, classifications_dir)
    for name in sorted(os.listdir(cdir)) if os.path.isdir(cdir) else []:
        if not name.endswith(".ndjson"):
            continue
        for row in read_ndjson(os.path.join(cdir, name)):
            if row.get("classifier_type") != "bot" or row.get("classifier_id") in NO_MACHINE_ID:
                continue
            best = bot_by_patch.get(row["patch_id"])
            # Latest timestamp wins; on a tie the first row (Classify's rule for machine rows).
            if best is None or time_of(row) > time_of(best):
                bot_by_patch[row["patch_id"]] = row

    photos = {}
    skipped_no_box = 0
    for patch in patches:
        pid = patch["patch_id"]
        source = sources.get(pid, {})
        points = source.get("crop_points")
        if not (isinstance(points, list) and len(points) >= 2):
            skipped_no_box += 1
            continue
        xs = [p[0] for p in points]
        ys = [p[1] for p in points]
        photo_path = source.get("source_photo_asset_path") or ""
        file_name = os.path.basename(photo_path) or (source.get("source_photo_id") or "")
        if not file_name:
            skipped_no_box += 1
            continue

        # The upright box around the corners, as it is: an oriented box can stick out past the
        # photo's edge, and Mothbot Process keeps such boxes whole (filling the outside with
        # black) rather than shrinking them, which would change how they fit the creature.
        detection = {
            "patchId": pid,
            "bbox": [round(min(xs), 2), round(min(ys), 2), round(max(xs), 2), round(max(ys), 2)],
            "detector": patch.get("detector_id") or "Mothbot",
        }
        bot = bot_by_patch.get(pid)
        if bot and not is_non_target(bot) and not is_placeholder(bot):
            named = taxon_name_and_rank(bot)
            if named:
                detection["machine"] = {
                    "taxon": named[0],
                    "rank": named[1],
                    "score": bot.get("confidence") if isinstance(bot.get("confidence"), (int, float)) else 1.0,
                    "algorithm": bot.get("classifier_id") or "Mothbot",
                }
        det = current.get(pid)
        if det and det.get("classifier_type") != "bot" and det.get("classification_type") != "withdrawn":
            who = det.get("identifier_name") or det.get("classifier_id") or "unknown"
            if is_placeholder(det):
                pass
            elif is_non_target(det):
                detection["human"] = {"taxon": "Non-Target", "rank": "UNKNOWN", "who": who, "note": det.get("label") or "NON_TARGET"}
            else:
                named = taxon_name_and_rank(det)
                if named:
                    human = {"taxon": named[0], "rank": named[1], "who": who}
                    if det.get("morphospecies"):
                        human["note"] = f"morphospecies: {det['morphospecies']}"
                    detection["human"] = human
        photos.setdefault(file_name, []).append(detection)

    out = {
        "format": "mothbox-antenna-import",
        "formatVersion": 1,
        "datasetID": manifest.get("dataset_id"),
        "photos": [{"fileName": name, "detections": dets} for name, dets in sorted(photos.items())],
    }
    with open(out_path, "w", encoding="utf-8") as f:
        json.dump(out, f)
    n_det = sum(len(p["detections"]) for p in out["photos"])
    n_machine = sum(1 for p in out["photos"] for d in p["detections"] if "machine" in d)
    n_human = sum(1 for p in out["photos"] for d in p["detections"] if "human" in d)
    print(f"Wrote {out_path}: {len(out['photos'])} photos, {n_det} detections, "
          f"{n_machine} machine IDs, {n_human} human IDs, {skipped_no_box} patches without a box skipped.")


if __name__ == "__main__":
    main()
