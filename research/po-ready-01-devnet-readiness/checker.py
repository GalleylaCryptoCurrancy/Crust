#!/usr/bin/env python3
"""Fail-closed checker for the PO-READY-01 release-gate dossier (offline, stdlib only)."""
import hashlib, json, pathlib, sys
ROOT = pathlib.Path(__file__).resolve().parents[2]
MANIFEST = pathlib.Path(__file__).with_name("manifest.json")
READY = {"GO", "READY", "PASS"}

def check(doc, root=ROOT):
    errors = []
    pins = {p["path"]: p for p in doc.get("pins", [])}
    for path, pin in pins.items():
        f = root / path
        if not f.exists():
            errors.append(f"missing pinned file: {path}"); continue
        data = f.read_bytes()
        if len(data) != pin["bytes"] or hashlib.sha256(data).hexdigest() != pin["sha256"]:
            errors.append(f"pin mismatch: {path}")
    gates = doc.get("gates", [])
    if len(gates) != 5:
        errors.append(f"expected 5 gates, got {len(gates)}")
    for g in gates:
        ev = g.get("evidence", [])
        if not ev:
            errors.append(f"gate {g.get('gate')}: no evidence")
        for e in ev:
            if e not in pins:
                errors.append(f"gate {g.get('gate')}: evidence not pinned: {e}")
        if g.get("verdict") in READY and (not ev or g.get("blockers")):
            errors.append(f"gate {g.get('gate')}: marked ready but unsupported/blocked")
        if g.get("verdict") not in READY and not g.get("blockers"):
            errors.append(f"gate {g.get('gate')}: non-ready verdict without blockers")
    if any(g.get("verdict") in READY for g in gates) and "NO-GO" in doc.get("overall", ""):
        pass  # a single ready gate never overrides the overall NO-GO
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
