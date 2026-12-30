"""Read-only AMM preview and integer reference parity."""
from pathlib import Path
import importlib.util
import json
import random
import shutil
import subprocess
import unittest


ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location("arena_oracle", ROOT / "benchmarks/amm-arena/oracle.py")
oracle = importlib.util.module_from_spec(spec)
spec.loader.exec_module(oracle)


class AMMModelTests(unittest.TestCase):
    @unittest.skipUnless(shutil.which("node"), "Node needed for browser model parity")
    def test_integer_model_against_python_reference(self):
        rng = random.Random(42)
        m = (1 << 64) - 1
        rows = [[10**12, 5*10**12, 1, 10**6, 0], [100, 200, 2, 10, m],
                [m, 200, 1, 1, 0], [0, 200, 1, 10, 0], [10, 10, 1, 0, 0]]
        vals = [0, 1, 999, 1000, 1001, 10**12, m, m-1]
        for _ in range(500):
            rows.append([rng.choice(vals),rng.choice(vals),rng.choice([1,2]),rng.choice(vals),rng.choice(vals)])
        for _ in range(500):
            rows.append([rng.randrange(1,m),rng.randrange(1,m),rng.choice([1,2]),rng.randrange(1,m),rng.randrange(0,m)])
        program = '''
const fs=require("node:fs"), {quote,u64}=require("./site/amm.js");
const rows=JSON.parse(fs.readFileSync(0,"utf8"));
const out=rows.map(([x,y,t,a,b])=>quote(u64(x),u64(y),t,u64(a),u64(b)));
console.log(JSON.stringify(out,(_,v)=>typeof v==="bigint"?String(v):v));
'''
        data = [[str(x),str(y),t,str(a),str(b)] for x,y,t,a,b in rows]
        run = subprocess.run(["node","-e",program],input=json.dumps(data),text=True,
                             capture_output=True,check=True,cwd=ROOT)
        results = json.loads(run.stdout)
        self.assertEqual(len(rows),len(results))
        for (x,y,t,a,b), result in zip(rows,results):
            try:
                code,state,_ = oracle.process((1,x,y),t,a,b)
            except oracle.Abort:
                code,state = "abort",(1,x,y)
            self.assertEqual((result["code"],int(result["x"]),int(result["y"])),(code,state[1],state[2]))
            self.assertEqual(result["changed"],code==0)
    def test_pinned_scope(self):
        d = json.loads((ROOT / "site/amm-evidence.json").read_text())
        self.assertFalse(d["deployed"])
        self.assertFalse(d["independent_review"])
        self.assertEqual(d["linked"]["calls"],500)
        self.assertEqual((d["baseline"]["nolog"],d["candidate"]["nolog"]),(95.5,67.5))
        self.assertEqual(d["proof"]["total"]-d["proof"]["checked"],17)
        for s in d["sources"]:
            self.assertRegex(s["url"],r"/blob/[a-f0-9]{40}/")
            self.assertRegex(s["sha256"],r"^[a-f0-9]{64}$")
