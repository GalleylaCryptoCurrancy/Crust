# AMM research preview
The static route /amm on crust.trade and dedicated host amm.crust.trade are
prepared. The dedicated host is read-only and serves only the allowlisted page,
assets, pinned public evidence snapshot, and the generic health endpoint. The
existing site Dockerfile also serves /amm.html directly. No DNS or production
deployment is part of this change.

The browser BigInt model mirrors benchmarks/amm-arena/oracle.py for initialized,
well-formed fictional virtual pool inputs; it does not run sBPF or prove a
transaction. It cannot connect a wallet or submit a transaction. Benchmark
data comes from exact author-reported draft PR heads #1258 and #1260; the baseline
comes from the pinned main revision. The snapshot is static, explicitly labeled
as such, and the UI fails closed if it cannot load the evidence. No live data is
fabricated. Future refreshes must verify original receipts and update the pinned
snapshot after review.

Before deployment: merge after genuine DCO and review, choose the existing
Crust-hosting service, attach amm.crust.trade there and add only its required DNS
record after owner approval. Check HTTPS, CSP, host isolation, GET/HEAD, health,
and all controls. Do not connect wallets or real funds before independent local
replay, devnet qualification, reviewed program identity and economic/custody
assessment. The candidate's larger ELF and uncovered paths remain visible.
