import copy, json, pathlib, unittest
import checker
DOC = json.loads(pathlib.Path(__file__).with_name("manifest.json").read_text())
class CheckerTest(unittest.TestCase):
    def test_dossier_holds(self):
        self.assertEqual(checker.check(copy.deepcopy(DOC)), [])
    def test_ready_without_evidence_flagged(self):  # negative control
        d = copy.deepcopy(DOC); d["gates"][0]["verdict"] = "READY"; d["gates"][0]["evidence"] = []
        self.assertTrue(any("unsupported" in e or "no evidence" in e for e in checker.check(d)))
    def test_tampered_pin_flagged(self):  # negative control
        d = copy.deepcopy(DOC); d["pins"][0]["sha256"] = "0" * 64
        self.assertTrue(any("pin mismatch" in e for e in checker.check(d)))
    def test_unpinned_evidence_flagged(self):  # negative control
        d = copy.deepcopy(DOC); d["gates"][1]["evidence"] = ["research/percolator-oracle/m17/README.md"]
        self.assertTrue(any("not pinned" in e for e in checker.check(d)))
    def test_no_gate_claims_ready(self):
        self.assertFalse(any(g["verdict"] in checker.READY for g in DOC["gates"]))
if __name__ == "__main__":
    unittest.main()
