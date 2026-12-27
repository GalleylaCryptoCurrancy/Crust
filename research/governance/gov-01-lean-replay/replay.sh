#!/bin/sh
# GOV-01 fresh offline replay of the pinned fictional advisory model.
# Usage: LEAN_BIN=/path/to/lean-4.36.0/bin ./replay.sh
# Fetches only the two pinned source files from the public percolator-crust
# repository at the exact commit; no accounts, keys, or chain interaction.
set -eu
PIN=b52ebca693586ebba8f1c7ddb6f96cde0b59176f
BASE="https://raw.githubusercontent.com/Solizardking/percolator-crust/$PIN/research/governance-lean"
LEAN_BIN="${LEAN_BIN:-$(dirname "$(command -v lean)")}"
export PATH="$LEAN_BIN:$PATH"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT
cd "$WORK"
curl -fsSL -o Governance.lean "$BASE/Governance.lean"
curl -fsSL -o Review.lean "$BASE/Review.lean"
lean --version
sha256sum Governance.lean Review.lean
lean -o Governance.olean Governance.lean
echo "governance_exit=0"
LEAN_PATH=. lean -o Review.olean Review.lean
echo "review_exit=0"
LEAN_PATH=. leanchecker Review
echo "leanchecker_exit=0"
# Negative control: raising the endorsement threshold 2 -> 3 must fail
# the sample example (reviewReady sample 10 = true becomes false).
sed 's/def endorsed (b : Ballot) : Bool := 2 ≤ yesCount b/def endorsed (b : Ballot) : Bool := 3 ≤ yesCount b/' \
  Governance.lean > GovernanceMutated.lean
if lean GovernanceMutated.lean >mutation.log 2>&1; then
  echo "mutation_threshold_3=UNEXPECTEDLY_ACCEPTED"
  exit 1
else
  echo "mutation_threshold_3=rejected_as_expected"
  grep -m1 "error" mutation.log || true
fi
