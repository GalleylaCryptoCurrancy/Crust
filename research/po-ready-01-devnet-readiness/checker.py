#!/usr/bin/env python3
"""Fail-closed checker for the PO-READY-01 release-gate dossier (offline, stdlib only)."""
import hashlib, json, pathlib, sys
ROOT = pathlib.Path(__file__).resolve().parents[2]
MANIFEST = pathlib.Path(__file__).with_name("manifest.json")
READY = {"GO", "READY", "PASS"}
VERDICTS = READY | {"PARTIAL", "NO-GO", "NOT_RUN"}
EXPECTED_COMMIT = "cbdb1c9cf36d051d00bddeafb47f3a57ec149231"
# Evidence that can actually support each gate; a ready verdict needs at
# least one relevant pinned path, not merely any pinned file.
RELEVANT = {
    "local_fixture_persistence": {
        "research/percolator-oracle/m14/market.json",
        "research/percolator-oracle/m14/owner-linux-arm64-dec29/market.json",
        "research/percolator-oracle/m14/local_market.py",
    },
    "source_authentication": {
        "research/percolator-oracle/m15/README.md",
        "research/percolator-oracle/m14/owner-linux-arm64-dec29/README.md",
        "research/percolator-oracle/m14/README.md",
    },
    "independent_runtime_replay": {
        "research/percolator-oracle/m15/README.md",
        "research/percolator-oracle/m14/owner-linux-arm64-dec29/README.md",
        "research/percolator-oracle/m14/owner-linux-arm64-dec29/verify_archive.py",
    },
    "ci": {
        "research/percolator-oracle/m15/README.md",
        "research/percolator-oracle/m15/test_manifest.py",
    },
    "devnet_readiness": {
        "research/percolator-oracle/m15/README.md",
        "research/percolator-oracle/m15/manifest.json",
    },
}
EXPECTED_GATES = set(RELEVANT)

def check(doc, root=ROOT):
    errors = []
    if doc.get("pinned_commit") != EXPECTED_COMMIT:
        errors.append(f"pinned_commit changed: {doc.get('pinned_commit')!r} != {EXPECTED_COMMIT}")
    pin_paths = [p.get("path") for p in doc.get("pins", [])]
    if len(pin_paths) != len(set(pin_paths)):
        errors.append("duplicate pin paths")
    pins = {p["path"]: p for p in doc.get("pins", [])}
    for path, pin in pins.items():
        f = root / path
        if not f.exists():
            errors.append(f"missing pinned file: {path}"); continue
        data = f.read_bytes()
        if len(data) != pin["bytes"] or hashlib.sha256(data).hexdigest() != pin["sha256"]:
            errors.append(f"pin mismatch: {path}")
    gates = doc.get("gates", [])
    gate_ids = [g.get("gate") for g in gates]
    if len(gate_ids) != len(set(gate_ids)):
        errors.append(f"duplicate gate identities: {gate_ids}")
    missing = EXPECTED_GATES - set(gate_ids)
    unknown_gates = set(gate_ids) - EXPECTED_GATES
    if missing:
        errors.append(f"missing gate identities: {sorted(missing)}")
    if unknown_gates:
        errors.append(f"unknown gate identities: {sorted(map(str, unknown_gates))}")
    for g in gates:
        ev = g.get("evidence", [])
        if not ev:
            errors.append(f"gate {g.get('gate')}: no evidence")
        for e in ev:
            if e not in pins:
                errors.append(f"gate {g.get('gate')}: evidence not pinned: {e}")
        verdict = g.get("verdict")
        if verdict not in VERDICTS:
            errors.append(f"gate {g.get('gate')}: unknown verdict: {verdict!r}")
        if verdict in READY:
            if not ev or g.get("blockers"):
                errors.append(f"gate {g.get('gate')}: marked ready but unsupported/blocked")
            relevant = RELEVANT.get(g.get("gate"), set())
            if ev and not (set(ev) & relevant):
                errors.append(f"gate {g.get('gate')}: ready supported only by irrelevant pinned evidence")
        elif verdict in VERDICTS and not g.get("blockers"):
            errors.append(f"gate {g.get('gate')}: non-ready verdict without blockers")
    overall = doc.get("overall", "")
    if not (overall.startswith("GO") or overall.startswith("NO-GO")):
        errors.append(f"unknown overall verdict: {overall!r}")
    elif overall.startswith("GO") and not overall.startswith("NO-GO"):
        blocked = [g.get("gate") for g in gates
                   if g.get("verdict") not in READY or g.get("blockers")]
        if blocked or missing or unknown_gates:
            errors.append(f"overall GO inconsistent with blocked gates: {blocked}")
    return errors

def main():
    doc = json.loads(MANIFEST.read_text())
    errors = check(doc)
    if errors:
        print("FAIL"); [print("-", e) for e in errors]; return 1
    print(f"OK: {len(doc['pins'])} pins, {len(doc['gates'])} gates, overall={doc['overall']}")
    return 0

if __name__ == "__main__":
    sys.exit(main())
