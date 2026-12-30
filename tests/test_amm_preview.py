import copy
import importlib.util
import json
import random
import subprocess
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def _load(rel: str, name: str):
    spec = importlib.util.spec_from_file_location(name, ROOT / rel)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


oracle = _load("benchmarks/amm-arena/oracle.py", "amm_oracle")
gen = _load("scripts/generate_amm_evidence.py", "amm_evidence_gen")


class AmmPreviewTests(unittest.TestCase):
    def test_quote_matches_oracle_including_fee_out_and_boundaries(self):
        rng = random.Random(1269)
        m = oracle.MASK64
        # Explicit boundary & edge cases
        rows = [
            [10**12, 5 * 10**12, 1, 10**6, 0],
            [10**12, 5 * 10**12, 2, 5 * 10**9, 0],
            [10**12, 5 * 10**12, 1, 10**6, m],
            [1000, 1000, 1, 1, 0],           # small rounding
            [m, 200, 1, 1, 0],               # reserve overflow
            [m - 1, 200, 1, 2, 0],           # exact u64 overflow boundary
            [0, 200, 1, 10, 0],              # zero reserve X
            [200, 0, 1, 10, 0],              # zero reserve Y
            [0, 0, 1, 10, 0],                # both reserves zero
            [10, 10, 1, 0, 0],               # zero amount in
            [10, 10, 2, 0, 0],               # zero amount in reversed
            [1, 1, 1, 1, 0],                 # minimal reserves
            [1, 2, 1, 10**6, 0],             # out == rout - 1
            [10**9, 10**9, 1, 999, 0],       # fee boundary < 1000
            [10**9, 10**9, 1, 1000, 0],      # fee boundary == 1000
            [10**9, 10**9, 1, 1001, 0],      # fee boundary > 1000
        ]
        # Exact min_out == out (accepted) and min_out == out + 1 (slippage refusal)
        for tag in (1, 2):
            code, _, nums = oracle.process((1, 10**12, 5 * 10**12), tag, 10**7, 0)
            self.assertEqual(code, 0)
            exact_out = nums[1]
            rows.append([10**12, 5 * 10**12, tag, 10**7, exact_out])
            rows.append([10**12, 5 * 10**12, tag, 10**7, exact_out + 1])

        vals = [0, 1, 999, 1000, 1001, 10**12, m, m - 1]
        for _ in range(520):
            rows.append([rng.choice(vals), rng.choice(vals), rng.choice([1, 2]), rng.choice(vals), rng.choice(vals)])
        for _ in range(520):
            rows.append([rng.randrange(1, m), rng.randrange(1, m), rng.choice([1, 2]), rng.randrange(1, m), rng.randrange(0, m)])

        program = (
            'const fs=require("node:fs"), {quote,u64}=require("./site/amm.js");'
            'const rows=JSON.parse(fs.readFileSync(0,"utf8"));'
            'const out=rows.map(([x,y,t,a,b])=>quote(u64(x),u64(y),t,u64(a),u64(b)));'
            'console.log(JSON.stringify(out,(_,v)=>typeof v==="bigint"?String(v):v));'
        )
        data = [[str(x), str(y), t, str(a), str(b)] for x, y, t, a, b in rows]
        run = subprocess.run(["node", "-e", program], input=json.dumps(data), text=True, capture_output=True, check=True, cwd=ROOT)
        results = json.loads(run.stdout)
        self.assertEqual(len(rows), len(results))
        accepted_checked = 0
        for (x, y, t, a, b), result in zip(rows, results):
            try:
                code, state, nums = oracle.process((1, x, y), t, a, b)
            except oracle.Abort:
                code, state, nums = "abort", (1, x, y), None
            self.assertEqual((result["code"], int(result["x"]), int(result["y"])), (code, state[1], state[2]))
            self.assertEqual(result["changed"], code == 0)
            if code == 0:
                accepted_checked += 1
                expected_fee = (a // 1000) * 3 + ((a % 1000) * 3) // 1000
                self.assertEqual(int(result["out"]), nums[1])
                self.assertEqual(int(result["fee"]), expected_fee)
                self.assertGreaterEqual(int(result["x"]) * int(result["y"]), x * y)
            elif code == oracle.SLIPPAGE:
                self.assertEqual(int(result["out"]), nums[0])
        self.assertGreater(accepted_checked, 100)

    def test_pinned_evidence_matches_generator_and_rejects_tampering(self):
        committed = json.loads((ROOT / "site/amm-evidence.json").read_text(encoding="utf-8"))
        gen.validate_payload(committed)
        self.assertEqual(
            (ROOT / "site/amm-evidence.json").read_text(encoding="utf-8"),
            gen.render_json(gen.build_payload()),
        )
        self.assertFalse(committed["deployed"])
        self.assertFalse(committed["independent_review"])
        self.assertFalse(committed["devnet_qualified"])
        self.assertFalse(committed["mainnet_ready"])
        self.assertEqual(committed["linked"]["calls"], 500)
        self.assertEqual((committed["baseline"]["nolog"], committed["candidate"]["nolog"]), (95.5, 67.5))
        self.assertEqual(committed["proof"]["total"] - committed["proof"]["checked"], 17)

        # Negative generator validation cases
        bad_extra = copy.deepcopy(committed)
        bad_extra["unexpected_key"] = True
        with self.assertRaises(ValueError):
            gen.validate_payload(bad_extra)

        bad_digest = copy.deepcopy(committed)
        bad_digest["manifest_sha256"] = "0" * 64
        with self.assertRaises(ValueError):
            gen.validate_payload(bad_digest)

    def test_js_evidence_validator_fail_closed(self):
        valid = json.loads((ROOT / "site/amm-evidence.json").read_text(encoding="utf-8"))
        bad_cases = []
        for flag in ("deployed", "independent_review", "devnet_qualified", "mainnet_ready"):
            c = copy.deepcopy(valid)
            c[flag] = True
            bad_cases.append((f"flag_{flag}", c))
        c = copy.deepcopy(valid); c["schema"] = "crust/other/v1"; bad_cases.append(("bad_schema", c))
        c = copy.deepcopy(valid); c["baseline"]["nolog"] = 0; bad_cases.append(("zero_baseline", c))
        c = copy.deepcopy(valid); c["candidate"]["nolog"] = -1; bad_cases.append(("neg_candidate", c))
        c = copy.deepcopy(valid); c["candidate"]["nolog"] = 999; bad_cases.append(("cand_gt_base", c))
        c = copy.deepcopy(valid); c["proof"]["checked"] = 99; bad_cases.append(("checked_gt_total", c))
        c = copy.deepcopy(valid); c["sources"][0]["url"] = "https://github.com/Solizardking/Crust/blob/main/foo"; bad_cases.append(("unpinned_url", c))
        c = copy.deepcopy(valid); c["sources"][0]["sha256"] = "not-a-hash"; bad_cases.append(("bad_sha", c))
        c = copy.deepcopy(valid); c["manifest_sha256"] = "short"; bad_cases.append(("bad_manifest", c))

        program = (
            'const fs=require("node:fs"), {validateEvidence}=require("./site/amm.js");'
            'const {valid, bad}=JSON.parse(fs.readFileSync(0,"utf8"));'
            'validateEvidence(valid);'
            'const passedBad=[];'
            'for (const [name, payload] of bad) {'
            '  try { validateEvidence(payload); passedBad.push(name); } catch {}'
            '}'
            'console.log(JSON.stringify({passedBad}));'
        )
        run = subprocess.run(
            ["node", "-e", program],
            input=json.dumps({"valid": valid, "bad": bad_cases}),
            text=True,
            capture_output=True,
            check=True,
            cwd=ROOT,
        )
        out = json.loads(run.stdout)
        self.assertEqual(out["passedBad"], [])
