#!/usr/bin/env python3
"""GOV-01 independent fixture oracle (stdlib only, offline).

Recomputes the 162 fictional ballot/time/withdrawal outcomes from the
*stated specification* (2-of-3 yes endorsement, review window at t>=10,
withdrawn blocks readiness) using pairwise agreement rather than a sum,
and checks the negative-control variants produce different counts.
This does not import or execute any Lean code.
"""
import collections
import itertools
import json
import sys

VOTES = ("abstain", "yes", "no")
REVIEW_AFTER = 10
TIMES = (9, 10, 11)


def endorsed_pairwise(ballot):
    pairs = ((0, 1), (0, 2), (1, 2))
    return any(ballot[i] == "yes" and ballot[j] == "yes" for i, j in pairs)


def ready(ballot, withdrawn, now, threshold=2, ignore_withdrawn=False,
          ignore_window=False):
    endorsed = sum(v == "yes" for v in ballot) >= threshold
    window = ignore_window or now >= REVIEW_AFTER
    return endorsed and window and (ignore_withdrawn or not withdrawn)


def status(ballot, withdrawn, now):
    if withdrawn:
        return "withdrawn"
    if not endorsed_pairwise(ballot):
        return "pendingEndorsement"
    if now < REVIEW_AFTER:
        return "pendingReviewWindow"
    return "readyForHumanReview"


def main():
    cases = [(b, w, t) for b in itertools.product(VOTES, repeat=3)
             for w in (False, True) for t in TIMES]
    pairwise_agrees = all(
        ready(b, w, t) == (endorsed_pairwise(b) and not w and t >= REVIEW_AFTER)
        for b, w, t in cases)
    status_agrees = all(
        (status(b, w, t) == "readyForHumanReview") == ready(b, w, t)
        for b, w, t in cases)
    result = {
        "cases": len(cases),
        "ready": sum(ready(*c) for c in cases),
        "status_distribution": dict(sorted(
            collections.Counter(status(*c) for c in cases).items())),
        "pairwise_oracle_agrees_all": pairwise_agrees,
        "status_equivalence_agrees_all": status_agrees,
        "negative_controls": {
            "threshold_3_ready": sum(ready(*c, threshold=3) for c in cases),
            "ignore_withdrawn_ready": sum(
                ready(*c, ignore_withdrawn=True) for c in cases),
            "ignore_review_window_ready": sum(
                ready(*c, ignore_window=True) for c in cases),
        },
    }
    print(json.dumps(result, indent=2, sort_keys=True))
    ok = (result["cases"] == 162 and result["ready"] == 14
          and pairwise_agrees and status_agrees
          and result["negative_controls"] == {
              "threshold_3_ready": 2,
              "ignore_withdrawn_ready": 28,
              "ignore_review_window_ready": 21})
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())
