"use strict";
const MAX = (1n << 64n) - 1n;
const SHA256_RE = /^[a-f0-9]{64}$/;
const PINNED_URL_RE = /^https:\/\/github\.com\/Solizardking\/Crust\/blob\/[a-f0-9]{40}\/[A-Za-z0-9_./-]+$/;

function u64(value) {
  if (typeof value !== "string" || !/^[0-9]{1,20}$/.test(value)) {
    throw Error("Enter an unsigned 64-bit integer.");
  }
  const n = BigInt(value);
  if (n > MAX) throw Error("Input exceeds u64 maximum.");
  return n;
}

function quote(x, y, tag, a, minimum) {
  const refused = (code, message, fee = null, out = null) => ({
    code, message, fee, out, x, y, changed: false,
  });
  if ([x, y, a, minimum].some(v => typeof v !== "bigint" || v < 0n || v > MAX) || ![1, 2].includes(tag)) {
    throw Error("Invalid u64 or direction.");
  }
  if (a === 0n) return refused(6, "Zero input refused (code 6).");
  const rin = tag === 1 ? x : y;
  const rout = tag === 1 ? y : x;
  const fee = (a / 1000n) * 3n + ((a % 1000n) * 3n) / 1000n;
  const net = a - fee;
  const denominator = rin + net;
  if (denominator === 0n || denominator > MAX) {
    return refused("abort", "Checked denominator overflow; no state change.", fee);
  }
  const out = (rout * net) / denominator;
  if (out === 0n || out >= rout) {
    return refused(7, "Insufficient virtual liquidity (code 7).", fee, out);
  }
  if (out < minimum) {
    return refused(5, "Minimum output not met (code 5).", fee, out);
  }
  if (rin + a > MAX) {
    return refused("abort", "Checked reserve overflow; no state change.", fee, out);
  }
  return {
    code: 0,
    message: "Local integer model accepted; no transaction created.",
    fee,
    out,
    x: tag === 1 ? rin + a : rout - out,
    y: tag === 1 ? rout - out : rin + a,
    changed: true,
  };
}

function validateEvidence(d) {
  if (!d || typeof d !== "object") throw Error("Evidence payload is not an object.");
  if (d.schema !== "crust/amm-preview-evidence/v1") throw Error("Unexpected evidence schema.");
  if (d.status !== "author_reported_local_draft") throw Error("Unexpected evidence status.");
  if (d.deployed !== false || d.independent_review !== false || d.devnet_qualified !== false || d.mainnet_ready !== false) {
    throw Error("Evidence flags must stay false for unreviewed local draft.");
  }
  if (!d.baseline || !d.candidate || !d.linked || !d.proof || !Array.isArray(d.sources) || d.sources.length === 0) {
    throw Error("Missing required evidence sections.");
  }
  const nums = [
    d.baseline.nolog, d.baseline.logged, d.baseline.bytes,
    d.candidate.nolog, d.candidate.logged, d.candidate.bytes,
    d.linked.calls, d.proof.checked, d.proof.total,
  ];
  if (!nums.every(v => typeof v === "number" && Number.isFinite(v))) {
    throw Error("Non-finite evidence number.");
  }
  if (d.baseline.nolog <= 0 || d.candidate.nolog < 0 || d.candidate.nolog > d.baseline.nolog) {
    throw Error("Invalid CU bounds.");
  }
  if (d.proof.checked < 0 || d.proof.total <= 0 || d.proof.checked > d.proof.total) {
    throw Error("Invalid proof path bounds.");
  }
  if (typeof d.manifest_sha256 !== "string" || !SHA256_RE.test(d.manifest_sha256)) {
    throw Error("Invalid manifest SHA-256.");
  }
  for (const s of d.sources) {
    if (!s || typeof s.url !== "string" || !PINNED_URL_RE.test(s.url)) {
      throw Error("Unpinned source URL.");
    }
    if (typeof s.sha256 !== "string" || !SHA256_RE.test(s.sha256)) {
      throw Error("Invalid source SHA-256.");
    }
  }
  return d;
}

if (typeof module !== "undefined") {
  module.exports = { quote, u64, validateEvidence };
}

if (typeof document !== "undefined") {
  const by = id => document.getElementById(id);
  const show = (id, value) => {
    const el = by(id);
    if (el) el.textContent = value === null || value === undefined ? "—" : String(value);
  };

  function fmtDecimals(v, dec) {
    if (v === null || v === undefined || dec <= 0) return "";
    const base = 10n ** BigInt(dec);
    const whole = v / base;
    const frac = (v % base).toString().padStart(dec, "0").replace(/0+$/, "");
    return frac ? `${whole.toString()}.${frac} (display ÷ 10^${dec})` : `${whole.toString()} (display ÷ 10^${dec})`;
  }

  function impactBps(rin, rout, a, out) {
    if (rin === 0n || rout === 0n || a === 0n || out === null || out === 0n) return "—";
    const ideal = (rout * a) / rin;
    if (ideal === 0n) return "—";
    const diff = ideal > out ? ideal - out : 0n;
    const bps = (diff * 10000n) / ideal;
    return `${bps.toString()} bps`;
  }

  function renderCurve(x, y, postX, postY, changed) {
    const svg = by("curve-svg");
    if (!svg) return;
    while (svg.firstChild) svg.removeChild(svg.firstChild);
    const ns = "http://www.w3.org/2000/svg";
    const el = (tag, attrs) => {
      const n = document.createElementNS(ns, tag);
      for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, String(v));
      return n;
    };
    const w = 640, h = 180, padL = 44, padR = 20, padT = 16, padB = 28;
    const pw = w - padL - padR, ph = h - padT - padB;
    svg.append(el("line", { x1: padL, y1: padT, x2: padL, y2: h - padB, stroke: "#27272a", "stroke-width": 1 }));
    svg.append(el("line", { x1: padL, y1: h - padB, x2: w - padR, y2: h - padB, stroke: "#27272a", "stroke-width": 1 }));
    const lblX = el("text", { x: w - padR, y: h - 6, "text-anchor": "end", fill: "#71717a", "font-size": 10, "font-family": "JetBrains Mono, monospace" });
    lblX.textContent = "Reserve X (relative)";
    const lblY = el("text", { x: padL + 4, y: padT + 10, fill: "#71717a", "font-size": 10, "font-family": "JetBrains Mono, monospace" });
    lblY.textContent = "Reserve Y (x·y = k)";
    svg.append(lblX, lblY);

    if (x === 0n || y === 0n) {
      const msg = el("text", { x: w / 2, y: h / 2, "text-anchor": "middle", fill: "#a1a1aa", "font-size": 12, "font-family": "JetBrains Mono, monospace" });
      msg.textContent = "Zero virtual reserve — no constant-product curve.";
      svg.append(msg);
      return;
    }

    // Plot normalized x in [0.4x, 2.2x], y = k / x
    const pts = [];
    const minM = 0.4, maxM = 2.2, steps = 40;
    const maxYRatio = 1 / minM;
    const toPxX = ratio => padL + ((ratio - minM) / (maxM - minM)) * pw;
    const toPxY = ratio => padT + ph - (Math.min(ratio, maxYRatio) / maxYRatio) * ph;

    for (let i = 0; i <= steps; i++) {
      const rxRatio = minM + (maxM - minM) * (i / steps);
      const ryRatio = 1 / rxRatio;
      pts.push(`${toPxX(rxRatio).toFixed(1)},${toPxY(ryRatio).toFixed(1)}`);
    }
    svg.append(el("polyline", { fill: "none", stroke: "#9945FF", "stroke-width": 2, points: pts.join(" ") }));

    // Current point (1.0, 1.0)
    const cx0 = toPxX(1.0), cy0 = toPxY(1.0);
    svg.append(el("circle", { cx: cx0.toFixed(1), cy: cy0.toFixed(1), r: 5, fill: "#fafafa", stroke: "#000", "stroke-width": 1.5 }));

    if (changed && postX > 0n && postY > 0n) {
      const xRatio = Number((postX * 10000n) / x) / 10000;
      const yRatio = Number((postY * 10000n) / y) / 10000;
      const clampedX = Math.max(minM, Math.min(maxM, xRatio));
      const cx1 = toPxX(clampedX), cy1 = toPxY(yRatio);
      svg.append(el("line", { x1: cx0.toFixed(1), y1: cy0.toFixed(1), x2: cx1.toFixed(1), y2: cy1.toFixed(1), stroke: "#14F195", "stroke-dasharray": "4 3", "stroke-width": 1.5 }));
      svg.append(el("circle", { cx: cx1.toFixed(1), cy: cy1.toFixed(1), r: 5, fill: "#14F195", stroke: "#000", "stroke-width": 1.5 }));
    }
  }

  function renderSampleTrades(x, y, tag) {
    const tbody = by("sample-trades");
    if (!tbody) return;
    while (tbody.firstChild) tbody.removeChild(tbody.firstChild);
    const rin = tag === 1 ? x : y;
    const rout = tag === 1 ? y : x;
    const sizes = [
      { label: "0.01% of reserve", bps: 1n },
      { label: "0.10% of reserve", bps: 10n },
      { label: "1.00% of reserve", bps: 100n },
      { label: "5.00% of reserve", bps: 500n },
      { label: "10.00% of reserve", bps: 1000n },
    ];
    for (const s of sizes) {
      const a = (rin * s.bps) / 10000n;
      const r = quote(x, y, tag, a, 0n);
      const tr = document.createElement("tr");
      const cells = [
        s.label,
        a.toString(),
        r.fee === null ? "—" : r.fee.toString(),
        r.out === null ? "—" : r.out.toString(),
        r.code === 0 ? impactBps(rin, rout, a, r.out) : "—",
        r.code === 0 ? "Accepted (0)" : `Refused (${r.code})`,
      ];
      cells.forEach((txt, idx) => {
        const td = document.createElement("td");
        if (idx >= 1 && idx <= 4) td.className = "num";
        td.textContent = txt;
        tr.append(td);
      });
      tbody.append(tr);
    }
  }

  const PRESETS = {
    standard: { rx: "1000000000000", ry: "5000000000000", direction: "1", amount: "1000000", minout: "0" },
    reverse:  { rx: "1000000000000", ry: "5000000000000", direction: "2", amount: "5000000000", minout: "900000000" },
    rounding: { rx: "1000000", ry: "1000000", direction: "1", amount: "1", minout: "0" },
    slippage: { rx: "1000000000000", ry: "5000000000000", direction: "1", amount: "1000000", minout: "18446744073709551615" },
    overflow: { rx: "18446744073709551615", ry: "5000000000000", direction: "1", amount: "1000", minout: "0" },
  };

  let receipt = null;

  function setStatusChip(text, cls) {
    const el = by("status");
    if (!el) return;
    el.textContent = text;
    el.className = cls ? `chip ${cls}` : "chip";
  }

  function run(e) {
    e?.preventDefault();
    receipt = null;
    by("copy").disabled = true;
    by("download").disabled = true;
    try {
      const x = u64(by("rx").value.trim());
      const y = u64(by("ry").value.trim());
      const a = u64(by("amount").value.trim());
      const minimum = u64(by("minout").value.trim());
      const tag = Number(by("direction").value);
      const dec = Number(by("decimals").value);
      const result = quote(x, y, tag, a, minimum);
      const rin = tag === 1 ? x : y;
      const rout = tag === 1 ? y : x;

      if (result.code === 0) {
        setStatusChip("LOCAL MODEL · ACCEPTED", "ok");
      } else {
        setStatusChip(`LOCAL MODEL · REFUSED (${result.code})`, "warn");
      }
      show("output", result.out);
      show("output-fmt", fmtDecimals(result.out, dec));
      show("fee", result.fee);
      show("fee-fmt", fmtDecimals(result.fee, dec));
      show("message", result.message);
      show("postx", result.x);
      show("posty", result.y);
      show("changed", `code ${result.code} · ${result.changed ? "Yes (simulation only)" : "No (unchanged)"}`);
      show("impact", result.code === 0 ? impactBps(rin, rout, a, result.out) : "—");

      // Liquidity invariant k = x * y
      const kBefore = x * y;
      const kAfter = result.x * result.y;
      show("k-before", kBefore.toString());
      show("k-after", kAfter.toString());
      show("k-check", kAfter >= kBefore ? `PASS (Δk = +${(kAfter - kBefore).toString()})` : "INVARIANT VIOLATION");

      renderCurve(x, y, result.x, result.y, result.changed);
      renderSampleTrades(x, y, tag);

      receipt = JSON.stringify(
        {
          schema: "crust/amm-browser-model/v1",
          scope: "fictional integer model; not on-chain execution or formal proof",
          before: { x, y },
          instruction: { tag, a, minimum },
          result,
          invariant: { k_before: kBefore, k_after: kAfter, preserved: kAfter >= kBefore },
        },
        (_, v) => (typeof v === "bigint" ? String(v) : v),
        2
      );
      by("copy").disabled = false;
      by("download").disabled = false;
    } catch (err) {
      setStatusChip("INVALID INPUT", "bad");
      show("message", err.message);
      for (const id of ["output", "output-fmt", "fee", "fee-fmt", "postx", "posty", "changed", "impact"]) {
        show(id, null);
      }
    }
  }

  // Tabs
  const tabs = Array.from(document.querySelectorAll('[role="tab"]'));
  function activateTab(tab) {
    for (const t of tabs) {
      const active = t === tab;
      t.setAttribute("aria-selected", String(active));
      t.tabIndex = active ? 0 : -1;
      const panel = by(t.getAttribute("aria-controls"));
      if (panel) panel.hidden = !active;
    }
  }
  tabs.forEach((tab, idx) => {
    tab.addEventListener("click", () => activateTab(tab));
    tab.addEventListener("keydown", e => {
      let next = null;
      if (e.key === "ArrowRight") next = tabs[(idx + 1) % tabs.length];
      else if (e.key === "ArrowLeft") next = tabs[(idx - 1 + tabs.length) % tabs.length];
      else if (e.key === "Home") next = tabs[0];
      else if (e.key === "End") next = tabs[tabs.length - 1];
      if (next) {
        e.preventDefault();
        activateTab(next);
        next.focus();
      }
    });
  });

  document.querySelectorAll("[data-tab-jump]").forEach(link => {
    link.addEventListener("click", () => {
      const target = by("tab-" + link.getAttribute("data-tab-jump"));
      if (target) activateTab(target);
    });
  });

  document.querySelectorAll("[data-preset]").forEach(btn => {
    btn.addEventListener("click", () => {
      const p = PRESETS[btn.getAttribute("data-preset")];
      if (!p) return;
      by("rx").value = p.rx;
      by("ry").value = p.ry;
      by("direction").value = p.direction;
      by("amount").value = p.amount;
      by("minout").value = p.minout;
      run();
    });
  });

  by("quote-form").addEventListener("submit", run);
  by("decimals").addEventListener("change", run);
  by("reset").addEventListener("click", () => {
    by("quote-form").reset();
    run();
  });
  by("copy").addEventListener("click", async () => {
    if (!receipt) return;
    try {
      await navigator.clipboard.writeText(receipt);
      show("copy", "Copied receipt");
      setTimeout(() => show("copy", "Copy receipt JSON"), 1800);
    } catch {
      show("copy", "Clipboard unavailable");
    }
  });
  by("download").addEventListener("click", () => {
    if (!receipt) return;
    const blob = new Blob([receipt + "\n"], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "crust-amm-model-receipt.json";
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 500);
  });
  by("quote-form").addEventListener("input", () => {
    receipt = null;
    by("copy").disabled = true;
    by("download").disabled = true;
    setStatusChip("NOT RUN", "");
    show("message", "Input changed. Click Simulate quote to update the receipt.");
    for (const id of ["output", "output-fmt", "fee", "fee-fmt", "postx", "posty", "changed", "impact"]) {
      show(id, null);
    }
  });

  run();

  // Fail-closed pinned evidence loader
  (async () => {
    const statusChip = by("evidence-status");
    try {
      const response = await fetch("/amm-evidence.json", { cache: "no-store", credentials: "omit" });
      if (!response.ok) throw Error("Evidence unavailable.");
      const d = validateEvidence(await response.json());

      // Hero metric
      show("baseline-nolog", d.baseline.nolog.toFixed(2));
      show("candidate-nolog", d.candidate.nolog.toFixed(2));
      show("bar-base-val", d.baseline.nolog.toFixed(2));
      show("bar-cand-val", d.candidate.nolog.toFixed(2));
      by("bar-cand-fill").style.width = ((d.candidate.nolog / d.baseline.nolog) * 100).toFixed(2) + "%";
      show("saving", ((1 - d.candidate.nolog / d.baseline.nolog) * 100).toFixed(1) + "% less non-log swap compute (author draft)");
      show("logged", `Logged swap: ${d.baseline.logged.toFixed(2)} → ${d.candidate.logged.toFixed(2)} CU (includes 200 CU for two required logs). Size: ${d.baseline.bytes.toLocaleString("en-US")} → ${d.candidate.bytes.toLocaleString("en-US")} B.`);

      // Ladder
      show("paths", `${d.proof.checked} / ${d.proof.total}`);
      show("calls", `${d.linked.calls} + ${d.linked.private_market_calls}`);
      show("snapshot", `Pinned draft manifest ${d.manifest_sha256.slice(0, 12)}… · ${d.as_of} · Independent review pending.`);

      // Benchmarks table
      const benchRows = by("bench-rows");
      if (benchRows && Array.isArray(d.competitors)) {
        d.competitors.forEach((row, idx) => {
          const tr = document.createElement("tr");
          if (idx === 0) tr.className = "highlight";
          [row.name, row.nolog.toFixed(2), row.logged.toFixed(2), row.bytes.toLocaleString("en-US") + " B", row.abi_note].forEach((val, ci) => {
            const td = document.createElement("td");
            if (ci >= 1 && ci <= 3) td.className = "num";
            td.textContent = val;
            tr.append(td);
          });
          benchRows.append(tr);
        });
      }

      // Tradeoffs
      const tf = by("tradeoffs-list");
      if (tf && Array.isArray(d.tradeoffs)) {
        for (const item of d.tradeoffs) {
          const li = document.createElement("li");
          li.textContent = item;
          tf.append(li);
        }
      }

      // Compiler lane
      if (d.compiler_lane) {
        show("comp-base", d.compiler_lane.baseline_ms.toFixed(1) + " ms");
        show("comp-cand", d.compiler_lane.candidate_ms.toFixed(1) + " ms");
        show("comp-note", d.compiler_lane.note);
      }

      // Proof details
      show("proof-chip", `${d.proof.checked} / ${d.proof.total} PATHS`);
      show("proof-summary", `${d.proof.toolchain} kernel check on exact compiled candidate ELF (${d.candidate.elf_sha256.slice(0, 16)}…). ${d.proof.mutants_rejected_by_theorems}/${d.proof.mutants_total} deliberate wrong versions rejected by theorem generation; 10th caught by tests.`);
      show("proof-checked", `${d.proof.checked} / ${d.proof.total} feasible paths`);
      show("proof-uncovered", `${d.proof.uncovered} paths (test-only)`);
      show("proof-breakdown", d.proof.uncovered_breakdown);
      show("proof-boundary", d.proof.trust_boundary);

      // Sources
      const srcBox = by("sources");
      if (srcBox) {
        for (const s of d.sources) {
          const card = document.createElement("div");
          card.className = "source";
          const link = document.createElement("a");
          link.href = s.url;
          link.textContent = s.label + " ↗";
          const hash = document.createElement("code");
          hash.textContent = "SHA-256 " + s.sha256;
          card.append(link, hash);
          srcBox.append(card);
        }
      }

      // Runtime lanes
      const lanesBox = by("runtime-lanes");
      if (lanesBox && Array.isArray(d.runtime_lanes)) {
        const badgeMap = {
          author_draft: ["AUTHOR DRAFT", "warn"],
          local_checked: ["LOCAL CHECKED", "ok"],
          no_go: ["NO-GO", "bad"],
        };
        for (const lane of d.runtime_lanes) {
          const card = document.createElement("div");
          card.className = "lane";
          const head = document.createElement("div");
          head.className = "lane-head";
          const title = document.createElement("span");
          title.className = "lane-title";
          title.textContent = lane.title;
          const [bTxt, bCls] = badgeMap[lane.status] || ["UNVERIFIED", "warn"];
          const chip = document.createElement("span");
          chip.className = "chip " + bCls;
          chip.textContent = bTxt;
          head.append(title, chip);
          const scope = document.createElement("div");
          scope.className = "lane-scope";
          scope.textContent = lane.scope;
          const body = document.createElement("p");
          body.className = "lane-body";
          body.textContent = lane.summary;
          card.append(head, scope, body);
          lanesBox.append(card);
        }
      }

      // Qualification gates
      const gatesBox = by("gates-rows");
      if (gatesBox && Array.isArray(d.gates)) {
        const gMap = {
          local_passed: ["LOCAL PASSED", "ok"],
          pending: ["PENDING", "warn"],
          not_qualified: ["NOT QUALIFIED", "warn"],
          no_go: ["NO-GO", "bad"],
        };
        for (const g of d.gates) {
          const tr = document.createElement("tr");
          const td1 = document.createElement("td");
          td1.textContent = g.name;
          const td2 = document.createElement("td");
          const [txt, cls] = gMap[g.state] || ["PENDING", "warn"];
          const sp = document.createElement("span");
          sp.className = "chip " + cls;
          sp.textContent = txt;
          td2.append(sp);
          tr.append(td1, td2);
          gatesBox.append(tr);
        }
      }

      statusChip.textContent = "RESEARCH PREVIEW · DRAFT";
      statusChip.className = "chip warn";
    } catch {
      statusChip.textContent = "EVIDENCE UNAVAILABLE";
      statusChip.className = "chip bad";
      show("saving", "Pinned benchmark evidence unavailable; no fallback values shown.");
      show("snapshot", "Evidence failed validation or could not be loaded.");
    }
  })();
}
