# Crust AMM Research Preview (`amm.crust.trade`)

Read-only proof-aware AMM research console served on isolated host `amm.crust.trade` (and `crust.trade/amm` fallback).

## Scope and safety invariants
- **Read-only static surface**: `studio/gateway.py` serves only the strict `AMM_FILES` allowlist on `amm.crust.trade`.
- **POST refused**: `studio/__main__.py` returns `404` for every `POST` route on `site == "amm"`.
- **No wallet / no RPC / no funds**: CSP enforces `connect-src 'self'` and `form-action 'none'`.
- **Honest evidence lanes**: `site/amm-evidence.json` is deterministically generated and validated by `scripts/generate_amm_evidence.py` with exact 40-hex commit URLs, 64-hex SHA-256 digests, `deployed: false`, `independent_review: false`, `devnet_qualified: false`, and `mainnet_ready: false`.

## Run locally
```sh
python3 -B -m studio --host 127.0.0.1 --port 18042 --public --site amm
```

## Verify locally
```sh
python3 scripts/generate_amm_evidence.py --check
python3 -B -m unittest tests.test_amm_preview tests.test_crust_trade.HostRoutingTests tests.test_crust_trade.SiteFileTests.test_local_links_resolve
```
