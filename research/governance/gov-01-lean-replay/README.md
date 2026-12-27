# GOV-01 — Independent Lean replay of the Percolator governance advisory model

Evidence report for Crust issue #822 (GOV-01, 0.25 SOL / USDC equivalent,
deadline January 6, 2027). Activated for @GalleylaCryptoCurrancy on
2026-12-27; this is the contributor's one active assignment and all other
mutually exclusive queued requests were withdrawn the same day.

## Problem

The fictional advisory model in
[percolator-crust PR #41](https://github.com/Solizardking/percolator-crust/pull/41),
pinned at `b52ebca693586ebba8f1c7ddb6f96cde0b59176f`, makes specific claims —
six named theorem statements and 162 fictional fixture outcomes — that until
now rested on the author's own run and a maintainer-side replay
(`REPLAY.md` in the pinned tree, which itself states it is "not an
independent third-party review"). For a governance-adjacent model, the
boundary between community recommendations and human-managed Squads multisig
approvals also has to read unambiguously to a fresh reviewer.

## Solution / method

A fresh, offline replay from the exact pin, plus an independent fixture
oracle and a documentation boundary review:

1. Fetched only `research/governance-lean/Governance.lean` and `Review.lean`
   at the pinned commit into a clean directory; verified SHA-256 against the
   values published in the pinned `README.md` / `REPLAY.md`.
2. Compiled both modules with Lean 4.36.0 and ran `leanchecker` (kernel
   re-check of the produced `.olean`s) — see `replay.sh`.
3. Recomputed all 162 fixture outcomes from the stated specification with a
   separate Python oracle using pairwise agreement instead of a vote sum
   (`verify_fixtures.py`, stdlib only), including the full display-status
   distribution and negative-control variants.
4. Negative control in Lean itself: raising the endorsement threshold
   2 → 3 must break the sample example.
5. Read the pinned README boundary claims against the official Squads
   documentation (documentation only — no real accounts, transactions, keys,
   signatures, or authority changes).

## Results

Toolchain: `Lean (version 4.36.0, x86_64-unknown-linux-gnu, commit
611c117bfaf7b7ae1cfcf246ce6fba31e8f509e9, Release)` — the same Lean commit
the pinned README records.

Source hashes match the published values exactly:

| File | SHA-256 |
|---|---|
| `Governance.lean` | `35a0458538a1c00762b6b141ce6e737b3bf3de92da8f49ac9487da9ccd50c764` |
| `Review.lean` | `5d6650ee97a2a3e54375901dd6d15fe7fd4d38e0ffa8257715c2c10548628f6a` |

Complete replay log (exit codes all 0):

```text
$ lean -o Governance.olean Governance.lean
'CrustGovernance.yesCount_bounded' does not depend on any axioms
'CrustGovernance.ready_requires_endorsement' depends on axioms: [propext]
'CrustGovernance.ready_requires_review_window' depends on axioms: [propext]
'CrustGovernance.withdrawn_not_ready' depends on axioms: [propext]
'CrustGovernance.single_yes_not_endorsed' depends on axioms: [propext, Quot.sound]
governance_exit=0
$ LEAN_PATH=. lean -o Review.olean Review.lean
162
14
true
'CrustGovernance.ready_iff_display' depends on axioms: [propext, Quot.sound]
review_exit=0
$ LEAN_PATH=. leanchecker Review
leanchecker_exit=0
```

All six named theorems confirmed, with the same axiom profile the pinned
README/REPLAY publish (five in `Governance.lean`, plus `ready_iff_display`
in `Review.lean`): `yesCount_bounded` (axiom-free),
`ready_requires_endorsement`, `ready_requires_review_window`,
`withdrawn_not_ready` (propext), `single_yes_not_endorsed` and
`ready_iff_display` (propext, Quot.sound). No `sorryAx`, no extra axioms.
The six `example`s in `Governance.lean` and two in `Review.lean`
(`cases.length = 162`, `allAgree = true`) also check.

Fixture outcomes — Lean `#eval` output `162 / 14 / true` and the independent
Python oracle agree on every case (`results.json`):

- 162 fictional ballot/time/withdrawal combinations
  (3³ ballots × withdrawn ∈ {false, true} × now ∈ {9, 10, 11},
  reviewAfter = 10);
- 14 ready-for-human-review;
- display-status distribution: withdrawn 81, pendingEndorsement 60,
  pendingReviewWindow 7, readyForHumanReview 14 (sums to 162);
- pairwise-agreement oracle and the `status = readyForHumanReview`
  equivalence agree with `reviewReady` on all 162.

Negative controls (the checks can actually fail):

- Lean mutation, endorsement threshold 2 → 3: compilation is rejected —
  `error: Tactic 'decide' proved that the proposition
  reviewReady sample 10 = true is false` (exit 1).
- Oracle variants: threshold 3 → 2 ready (not 14); ignoring `withdrawn` →
  28 ready; ignoring the review window → 21 ready. Each stated guard
  changes the outcome, so none of the three is decorative.

No differences from the published claims were found.

## Boundary review (README vs official Squads documentation)

The pinned README separates the layers clearly: community proposals are
"non-binding recommendations", the 2-of-3 threshold is "illustrative" and
applies "only to this toy model", "a community vote is never sufficient
authority for a real treasury operation", and no transfer, custody, signing,
CPI, live account reading, or authority change is implemented. The model
code matches: `reviewReady`/`status` return a Bool / display enum only;
there is no transaction, key, or account type anywhere in the two modules.
That separation is unambiguous to a fresh reviewer.

Checked against the official Squads docs on 2026-12-27:

- Approval thresholds: supported. Squads describes an M-of-N threshold of
  member approvals required before a proposal can execute, recommends
  2-of-3 or 3-of-5, and warns against threshold 1
  (https://docs.squads.xyz/getting-started/how-squads-works.md).
- Separate approval/execution stages: supported. The documented lifecycle
  is create → approve/reject → execute by a member with execute permission;
  the advanced security guide advises approving and executing in separate
  steps and splitting Voter/Executor permissions
  (https://docs.squads.xyz/security/best-practices.md).
- Delayed execution: supported as an *optional* time lock — a waiting
  period between reaching threshold and execution eligibility, during
  which members can cancel
  (https://docs.squads.xyz/app-guide/settings/time-locks.md).

Three documentation gaps worth fixing in the model README (none affects the
replay result):

1. **Stale citation URL.** The README links
   `https://docs.squads.so/main/additional-resources/advanced-security-best-practices`;
   docs.squads.so now redirects to docs.squads.xyz and that deep path lands
   on the docs home page, not the security guide. The current equivalent is
   https://docs.squads.xyz/security/best-practices.md.
2. **Spending-limit exception not mentioned.** Official docs note a transfer
   under a spending limit skips the proposal lifecycle and can send funds
   up to the limit without threshold approval. The README's "approval
   thresholds" framing is accurate for proposals, but a future integration
   spec should state explicitly whether spending limits are in or out of
   scope, since they are the one documented path around threshold approval.
3. **"Delayed execution" is opt-in, not inherent.** The README phrasing
   ("describes approval thresholds, delayed execution, and separate
   approval/execution stages") could be read as Squads always delaying
   execution; the time lock only applies if configured. One word —
   "optional delayed execution (time lock)" — removes the ambiguity.
   Likewise "Approve + Execute" can combine the two stages in one action
   for non-high-value transactions, so the separation is a recommended
   practice, not a protocol guarantee.

## Limitations

- This verifies the abstract fictional model at the exact pin only. It is
  not evidence about real wallets, deployed programs, Squads configuration,
  or any live governance process, and no live protocol inspection, account
  reading, signing, or transaction was performed.
- The 162 fixtures cover the full ballot/withdrawal space but only three
  time points around one `reviewAfter` value and a fixed proposal
  reference; the universal theorems (not the fixtures) are what cover
  arbitrary `now`/`reviewAfter`.
- Squads documentation was read as published on 2026-12-27; docs move
  (as the .so → .xyz redirect shows), so citations should be re-checked
  before any future integration decision.
- Payment/acceptance is not automatic; award handling follows the bounty
  board and the universal claims portal.

## Reproduce

```sh
# Lean 4.36.0 on PATH (or LEAN_BIN=/path/to/lean/bin)
./replay.sh
python3 verify_fixtures.py   # exits 0 only if 162/14 and controls match
```

## Disclosure

AI-assisted work with human review, disclosed as such. Original evidence
report; the pinned model sources remain under their repository's licensing
and are fetched, not vendored, by `replay.sh`. DCO sign-off on the commit.
