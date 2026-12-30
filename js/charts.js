/* ============================================================================
   ZoomNeXt Project Page — Pure Self-Contained Interactive SVG Charts
   Minimalist academic palette; zero external CDN libraries.
   ============================================================================ */

(function (global) {
  "use strict";

  const MODEL_COLORS = {
    EffB1_ZoomNeXt: "#64748b",
    EffB4_ZoomNeXt: "#c27803",
    PvtV2B2_ZoomNeXt: "#0066cc",
  };

  function escHtml(str) {
    return String(str).replace(/[&<>"']/g, (ch) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
    }[ch]));
  }

  function el(tag, attrs, text) {
    const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
    if (attrs) {
      Object.entries(attrs).forEach(([k, v]) => node.setAttribute(k, String(v)));
    }
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function ensureTooltip(container) {
    let tip = container.querySelector(".chart-tooltip");
    if (!tip) {
      tip = document.createElement("div");
      tip.className = "chart-tooltip hidden";
      container.appendChild(tip);
    }
    return tip;
  }

  /* --------------------------------------------------------------------------
     1. Multi-Scale Intervention: Target-Size Stratified Grouped Bar Chart
     -------------------------------------------------------------------------- */
  function renderStratifiedBarChart(container, exp1Data, modelKey, dsKey) {
    container.innerHTML = "";
    const tip = ensureTooltip(container);
    const condMap = exp1Data.results?.[modelKey]?.[dsKey];
    if (!condMap) return;

    const conds = exp1Data.conditions;
    const W = 940, H = 305;
    const pad = { top: 28, right: 24, bottom: 52, left: 54 };
    const plotW = W - pad.left - pad.right;
    const plotH = H - pad.top - pad.bottom;

    const buckets = [
      { key: "small_lt2pct", label: "Small <2%", color: "#0066cc" },
      { key: "medium_2to15pct", label: "Medium 2–15%", color: "#475569" },
      { key: "large_gt15pct", label: "Large >15%", color: "#c27803" },
    ];
    const baseSz = condMap[conds[0].id].size_stratified;

    const svg = el("svg", { viewBox: `0 0 ${W} ${H}`, class: "chart-svg" });
    svg.appendChild(el("rect", { x: 0, y: 0, width: W, height: H, rx: 8, fill: "#ffffff", stroke: "#e6e8ec" }));

    for (let t = 0; t <= 5; t++) {
      const val = t * 0.2;
      const y = pad.top + plotH * (1 - val);
      svg.appendChild(el("line", { x1: pad.left, y1: y, x2: W - pad.right, y2: y, stroke: t === 0 ? "#cbd5e1" : "#f1f3f5", "stroke-width": 1 }));
      svg.appendChild(el("text", { x: pad.left - 8, y: y + 4, "text-anchor": "end", fill: "#6b7280", "font-size": 10.5, "font-family": "var(--font-mono)" }, val.toFixed(1)));
    }
    svg.appendChild(el("text", { x: 14, y: pad.top + plotH / 2, transform: `rotate(-90 14 ${pad.top + plotH / 2})`, "text-anchor": "middle", fill: "#3d424d", "font-size": 10.5, "font-weight": 600 }, "IoU@0.5 (uint8≥128)"));

    const groupW = plotW / conds.length;
    const barW = Math.min(28, (groupW - 24) / 3);

    conds.forEach((c, ci) => {
      const gx = pad.left + ci * groupW + groupW / 2;
      const sz = condMap[c.id].size_stratified;

      buckets.forEach((b, bi) => {
        const val = sz[b.key]?.mean_iou_05_raw ?? 0;
        const bval = baseSz[b.key]?.mean_iou_05_raw ?? 0;
        const diff = val - bval;
        const cnt = sz[b.key]?.count ?? 0;
        const bh = Math.max(2, val * plotH);
        const bx = gx + (bi - 1.5) * (barW + 4) + 2;
        const by = pad.top + plotH - bh;

        const rect = el("rect", {
          x: bx, y: by, width: barW, height: bh, rx: 3,
          fill: b.color, opacity: ci === 0 ? "0.95" : "0.80", style: "cursor:pointer;",
        });
        const showBarTip = (ev) => {
          const box = container.getBoundingClientRect();
          const relStr = bval > 0 ? ` / rel ${diff >= 0 ? "+" : ""}${((diff / bval) * 100).toFixed(1)}%` : "";
          tip.classList.remove("hidden");
          tip.innerHTML = `<strong>${escHtml(c.short_label)}</strong><br>${escHtml(b.label)} (N=${cnt})<br>IoU@0.5 = ${val.toFixed(4)} (${diff >= 0 ? "+" : ""}${(diff * 100).toFixed(2)} pp${ci === 0 ? "" : relStr})`;
          tip.style.left = `${Math.min(box.width - 230, Math.max(8, ev.clientX - box.left + 12))}px`;
          tip.style.top = `${Math.max(8, ev.clientY - box.top - 52)}px`;
        };
        rect.addEventListener("pointermove", showBarTip);
        rect.addEventListener("pointerdown", showBarTip);
        rect.addEventListener("mouseleave", () => tip.classList.add("hidden"));
        svg.appendChild(rect);

        svg.appendChild(el("text", {
          x: bx + barW / 2, y: by - 4, "text-anchor": "middle",
          fill: "#3d424d", "font-size": 9.5, "font-family": "var(--font-mono)",
        }, val.toFixed(2)));
      });

      svg.appendChild(el("text", {
        x: gx, y: H - 24, "text-anchor": "middle",
        fill: ci === 0 ? "#16181d" : "#4b5563", "font-size": 10.8, "font-weight": ci === 0 ? 700 : 500,
      }, c.short_label));
    });

    buckets.forEach((b, bi) => {
      const cnt = baseSz[b.key]?.count ?? 0;
      const lx = W - pad.right - (3 - bi) * 155 + 10;
      svg.appendChild(el("rect", { x: lx, y: 8, width: 10, height: 10, rx: 2, fill: b.color }));
      svg.appendChild(el("text", { x: lx + 15, y: 16, fill: "#3d424d", "font-size": 10.5, "font-weight": 600 }, `${b.label} (N=${cnt})`));
    });

    container.appendChild(svg);
  }

  /* --------------------------------------------------------------------------
     2. Cross-Stage MHSIU L1 Diff & Normalized Entropy (Two Separate Panels)
     -------------------------------------------------------------------------- */
  function renderMhsiuStageChart(container, stageStats) {
    container.innerHTML = "";
    const stages = ["siu_5", "siu_4", "siu_3", "siu_2"].filter((s) => stageStats[s]);
    const W = 380, H = 248;
    const padL = 42, padR = 14;
    const xStart = padL + 24;
    const xEnd = W - padR - 28;
    const xs = stages.map((_, i) => xStart + ((xEnd - xStart) * i) / Math.max(stages.length - 1, 1));
    const resMap = { siu_5: "siu_5 (12²)", siu_4: "siu_4 (24²)", siu_3: "siu_3 (48²)", siu_2: "siu_2 (96²)" };

    const svg = el("svg", { viewBox: `0 0 ${W} ${H}`, class: "chart-svg" });
    svg.appendChild(el("rect", { x: 0, y: 0, width: W, height: H, rx: 6, fill: "#ffffff", stroke: "#e6e8ec" }));

    // Top Panel: 4-Head Mean L1 Diff (0.00 - 0.22)
    const topY = 24, topH = 82;
    svg.appendChild(el("text", { x: padL, y: 15, fill: "#0066cc", "font-size": 9.8, "font-weight": 650 }, "4-Head Mean L1 Diff (0.00–0.22)"));
    [0, 0.11, 0.22].forEach((val) => {
      const y = topY + topH * (1 - val / 0.22);
      svg.appendChild(el("line", { x1: padL, y1: y, x2: W - padR, y2: y, stroke: val === 0 ? "#cbd5e1" : "#f1f3f5" }));
      svg.appendChild(el("text", { x: padL - 6, y: y + 3, "text-anchor": "end", fill: "#6b7280", "font-size": 8.8, "font-family": "var(--font-mono)" }, val.toFixed(2)));
    });
    const divPts = stages.map((s, i) => {
      const v = stageStats[s].mean_head_diversity_l1;
      return { x: xs[i], y: topY + topH * (1 - v / 0.22), v };
    });
    svg.appendChild(el("polyline", { points: divPts.map((p) => `${p.x},${p.y}`).join(" "), fill: "none", stroke: "#0066cc", "stroke-width": 2.3 }));
    divPts.forEach((p) => {
      svg.appendChild(el("circle", { cx: p.x, cy: p.y, r: 3.8, fill: "#0066cc", stroke: "#fff", "stroke-width": 1.4 }));
      svg.appendChild(el("text", { x: p.x, y: p.y - 7, "text-anchor": "middle", fill: "#0066cc", "font-size": 9.2, "font-family": "var(--font-mono)", "font-weight": 700 }, p.v.toFixed(4)));
    });

    // Bottom Panel: Normalized Entropy (0.85 - 1.00)
    const botY = 140, botH = 74;
    svg.appendChild(el("text", { x: padL, y: 131, fill: "#475569", "font-size": 9.8, "font-weight": 650 }, "3-Branch Normalized Entropy (0.85–1.00)"));
    [0.85, 0.925, 1.0].forEach((val) => {
      const y = botY + botH * (1 - (val - 0.85) / 0.15);
      svg.appendChild(el("line", { x1: padL, y1: y, x2: W - padR, y2: y, stroke: val === 0.85 ? "#cbd5e1" : "#f1f3f5" }));
      svg.appendChild(el("text", { x: padL - 6, y: y + 3, "text-anchor": "end", fill: "#6b7280", "font-size": 8.8, "font-family": "var(--font-mono)" }, val.toFixed(2)));
    });
    const entPts = stages.map((s, i) => {
      const v = stageStats[s].mean_normalized_entropy;
      return { x: xs[i], y: botY + botH * (1 - (v - 0.85) / 0.15), v };
    });
    svg.appendChild(el("polyline", { points: entPts.map((p) => `${p.x},${p.y}`).join(" "), fill: "none", stroke: "#475569", "stroke-width": 2.1, "stroke-dasharray": "4 3" }));
    entPts.forEach((p) => {
      svg.appendChild(el("circle", { cx: p.x, cy: p.y, r: 3.6, fill: "#475569", stroke: "#fff", "stroke-width": 1.4 }));
      const lblY = p.y < botY + 18 ? p.y + 13 : p.y - 7;
      svg.appendChild(el("text", { x: p.x, y: lblY, "text-anchor": "middle", fill: "#475569", "font-size": 9.0, "font-family": "var(--font-mono)", "font-weight": 600 }, p.v.toFixed(3)));
    });

    // Shared X-axis labels
    stages.forEach((s, i) => {
      svg.appendChild(el("text", { x: xs[i], y: H - 9, "text-anchor": "middle", fill: "#4b5563", "font-size": 9.5, "font-family": "var(--font-mono)" }, resMap[s] || s));
    });

    container.appendChild(svg);
  }

  /* --------------------------------------------------------------------------
     3. Fig. 6 Interactive Multi-Backbone Threshold Curves (Honest [0, 1] Y-axis)
     -------------------------------------------------------------------------- */
  function renderFig6Curves(container, icodData, dsId, curveType) {
    container.innerHTML = "";
    const tip = ensureTooltip(container);
    const W = 520, H = 310;
    const pad = { top: 20, right: 18, bottom: 42, left: 48 };
    const plotW = W - pad.left - pad.right;
    const plotH = H - pad.top - pad.bottom;

    const svg = el("svg", { viewBox: `0 0 ${W} ${H}`, class: "chart-svg" });
    svg.appendChild(el("rect", { x: 0, y: 0, width: W, height: H, rx: 6, fill: "#ffffff" }));

    const isPR = curveType === "pr";
    const yMin = 0.0;
    const yMax = 1.0;

    for (let i = 0; i <= 5; i++) {
      const frac = i / 5;
      const y = pad.top + plotH * (1 - frac);
      const yVal = yMin + (yMax - yMin) * frac;
      svg.appendChild(el("line", { x1: pad.left, y1: y, x2: W - pad.right, y2: y, stroke: i === 0 ? "#cbd5e1" : "#f1f3f5" }));
      svg.appendChild(el("text", { x: pad.left - 8, y: y + 4, "text-anchor": "end", fill: "#6b7280", "font-size": 10.2, "font-family": "var(--font-mono)" }, yVal.toFixed(2)));

      const x = pad.left + plotW * frac;
      svg.appendChild(el("line", { x1: x, y1: pad.top, x2: x, y2: pad.top + plotH, stroke: i === 0 ? "#cbd5e1" : "#f5f6f8" }));
      svg.appendChild(el("text", { x, y: H - 22, "text-anchor": "middle", fill: "#6b7280", "font-size": 10.2, "font-family": "var(--font-mono)" }, frac.toFixed(1)));
    }

    const xLabel = isPR ? "Recall" : "Normalized Threshold τ";
    const yLabel = isPR ? "Precision" : (curveType === "em" ? "E-measure (Eₘ)" : "F-measure (Fᵦ)");
    svg.appendChild(el("text", { x: pad.left + plotW / 2, y: H - 5, "text-anchor": "middle", fill: "#3d424d", "font-size": 10.8, "font-weight": 600 }, xLabel));
    svg.appendChild(el("text", { x: 13, y: pad.top + plotH / 2, transform: `rotate(-90 13 ${pad.top + plotH / 2})`, "text-anchor": "middle", fill: "#3d424d", "font-size": 10.8, "font-weight": 600 }, yLabel));

    const models = icodData.models;
    const series = models.map((m) => {
      const res = icodData.results[m.model_name][dsId];
      const c = res.curves_65pt;
      const pts = c.thresholds.map((thr, idx) => {
        const xv = isPR ? c.recall[idx] : thr;
        const yv = isPR ? c.precision[idx] : c[curveType][idx];
        return {
          thr, xv, yv,
          px: pad.left + Math.max(0, Math.min(1, xv)) * plotW,
          py: pad.top + plotH * (1 - Math.max(0, Math.min(1, (yv - yMin) / (yMax - yMin)))),
        };
      });
      const exactSummary = curveType === "em"
        ? `max ${res.metrics_3dp.maxem.toFixed(3)}`
        : (curveType === "fmeasure" ? `avg ${res.metrics_3dp.avgfmeasure.toFixed(3)}` : `wFᵦ ${res.metrics_3dp.wfm.toFixed(3)}`);
      return { model: m, color: MODEL_COLORS[m.model_name] || "#0066cc", pts, exactSummary };
    });

    series.forEach((s, si) => {
      svg.appendChild(el("polyline", {
        points: s.pts.map((p) => `${p.px.toFixed(1)},${p.py.toFixed(1)}`).join(" "),
        fill: "none",
        stroke: s.color,
        "stroke-width": s.model.model_name === "PvtV2B2_ZoomNeXt" ? 2.6 : 1.9,
        "stroke-dasharray": s.model.model_name === "EffB1_ZoomNeXt" ? "5 4" : "none",
      }));
      const lx = isPR ? pad.left + 14 : pad.left + plotW * 0.28;
      const ly = pad.top + plotH - 14 - (series.length - 1 - si) * 18;
      svg.appendChild(el("line", { x1: lx, y1: ly - 3, x2: lx + 18, y2: ly - 3, stroke: s.color, "stroke-width": 2.4, "stroke-dasharray": s.model.model_name === "EffB1_ZoomNeXt" ? "4 3" : "none" }));
      svg.appendChild(el("text", { x: lx + 24, y: ly, fill: "#16181d", "font-size": 10.4, "font-weight": 600 }, `${s.model.short_label} (${s.exactSummary})`));
    });

    const vline = el("line", { x1: 0, y1: pad.top, x2: 0, y2: pad.top + plotH, stroke: "#9ca3af", "stroke-width": 1.1, "stroke-dasharray": "3 3", visibility: "hidden" });
    svg.appendChild(vline);
    const hoverDots = series.map((s) => {
      const dot = el("circle", { cx: 0, cy: 0, r: 4.2, fill: s.color, stroke: "#ffffff", "stroke-width": 1.6, visibility: "hidden" });
      svg.appendChild(dot);
      return dot;
    });

    const overlay = el("rect", { x: pad.left, y: pad.top, width: plotW, height: plotH, fill: "transparent", style: "cursor:crosshair;" });
    const updateCurveHover = (ev) => {
      const srect = svg.getBoundingClientRect();
      const crect = container.getBoundingClientRect();
      const mx = ((ev.clientX - srect.left) / srect.width) * W;
      const frac = Math.max(0, Math.min(1, (mx - pad.left) / plotW));
      let idx;
      if (isPR) {
        const pts = series[series.length - 1].pts;
        let best = 0, bestD = 999;
        pts.forEach((p, i) => {
          const d = Math.abs(p.xv - frac);
          if (d < bestD) { bestD = d; best = i; }
        });
        idx = best;
        vline.setAttribute("visibility", "hidden");
      } else {
        idx = Math.round(frac * (series[0].pts.length - 1));
        const xPos = series[series.length - 1].pts[idx].px;
        vline.setAttribute("x1", xPos);
        vline.setAttribute("x2", xPos);
        vline.setAttribute("visibility", "visible");
      }

      series.forEach((s, si) => {
        const pt = s.pts[idx];
        hoverDots[si].setAttribute("cx", pt.px);
        hoverDots[si].setAttribute("cy", pt.py);
        hoverDots[si].setAttribute("visibility", "visible");
      });

      const hdr = isPR ? `Same Threshold τ = ${series[0].pts[idx].thr.toFixed(2)}` : `Threshold τ = ${series[0].pts[idx].thr.toFixed(2)}`;
      const rows = series.map((s) => {
        const pt = s.pts[idx];
        const lbl = escHtml(s.model.short_label);
        return isPR
          ? `<span style="color:${s.color}">●</span> ${lbl}: P=${pt.yv.toFixed(3)}, R=${pt.xv.toFixed(3)}`
          : `<span style="color:${s.color}">●</span> ${lbl}: ${pt.yv.toFixed(4)}`;
      }).join("<br>");

      tip.classList.remove("hidden");
      tip.innerHTML = `<strong>${hdr}</strong><br>${rows}`;
      tip.style.left = `${Math.min(crect.width - 205, Math.max(8, ev.clientX - crect.left + 12))}px`;
      tip.style.top = `${Math.max(8, ev.clientY - crect.top - 58)}px`;
    };
    overlay.addEventListener("pointermove", updateCurveHover);
    overlay.addEventListener("pointerdown", updateCurveHover);
    overlay.addEventListener("mouseleave", () => {
      vline.setAttribute("visibility", "hidden");
      hoverDots.forEach((d) => d.setAttribute("visibility", "hidden"));
      tip.classList.add("hidden");
    });
    svg.appendChild(overlay);
    container.appendChild(svg);
  }

  /* --------------------------------------------------------------------------
     5. Accuracy vs Efficiency Scatter & True Pareto Frontier (LoopViM style)
     -------------------------------------------------------------------------- */
  function renderParetoChart(container, siteData, xMetric, yMetric) {
    container.innerHTML = "";
    const tip = ensureTooltip(container);
    const W = 520, H = 310;
    const pad = { top: 24, right: 26, bottom: 42, left: 54 };
    const plotW = W - pad.left - pad.right;
    const plotH = H - pad.top - pad.bottom;

    const svg = el("svg", { viewBox: `0 0 ${W} ${H}`, class: "chart-svg" });
    svg.appendChild(el("rect", { x: 0, y: 0, width: W, height: H, rx: 6, fill: "#ffffff" }));

    const points = siteData.icod.models.map((m) => {
      const eff = siteData.efficiency.models[m.model_name];
      const cod = siteData.icod.results[m.model_name].cod10k_te.metrics_raw;
      const nc4 = siteData.icod.results[m.model_name].nc4k.metrics_raw;
      const xv = xMetric === "latency" ? eff.fp32.latency_median_ms : (xMetric === "gflops" ? eff.gflops_flop_counter : eff.params_decimal_m);
      const yv = yMetric === "cod10k_sm" ? cod.sm : (yMetric === "cod10k_wfm" ? cod.wfm : nc4.sm);
      return { model: m, eff, xv, yv, color: MODEL_COLORS[m.model_name] };
    });

    const xVals = points.map((p) => p.xv);
    const yVals = points.map((p) => p.yv);
    const maxParams = Math.max(...points.map((p) => p.eff.params_decimal_m), 1);
    const xPad = (Math.max(...xVals) - Math.min(...xVals)) * 0.28 || 5;
    const ySpan = Math.max(...yVals) - Math.min(...yVals) || 0.02;
    const xMin = Math.max(0, Math.min(...xVals) - xPad);
    const xMax = Math.max(...xVals) + xPad;
    const yMin = Math.max(0, Math.min(...yVals) - ySpan * 0.36);
    const yMax = Math.min(1.0, Math.max(...yVals) + ySpan * 0.65);

    for (let i = 0; i <= 4; i++) {
      const f = i / 4;
      const y = pad.top + plotH * (1 - f);
      const yv = yMin + (yMax - yMin) * f;
      svg.appendChild(el("line", { x1: pad.left, y1: y, x2: W - pad.right, y2: y, stroke: i === 0 ? "#cbd5e1" : "#f1f3f5" }));
      svg.appendChild(el("text", { x: pad.left - 8, y: y + 4, "text-anchor": "end", fill: "#6b7280", "font-size": 10.2, "font-family": "var(--font-mono)" }, yv.toFixed(3)));

      const x = pad.left + plotW * f;
      const xv = xMin + (xMax - xMin) * f;
      svg.appendChild(el("line", { x1: x, y1: pad.top, x2: x, y2: pad.top + plotH, stroke: i === 0 ? "#cbd5e1" : "#f5f6f8" }));
      svg.appendChild(el("text", { x, y: H - 22, "text-anchor": "middle", fill: "#6b7280", "font-size": 10.2, "font-family": "var(--font-mono)" }, xv.toFixed(1)));
    }

    const xTitle = xMetric === "latency" ? "FP32 Median Latency (ms) ↓" : (xMetric === "gflops" ? "PyTorch FlopCounterMode GFLOPs ↓" : "Parameters (M) ↓");
    const idealHint = xMetric === "latency" ? "↖ Lower latency, higher accuracy" : (xMetric === "gflops" ? "↖ Lower GFLOPs, higher accuracy" : "↖ Fewer params, higher accuracy");
    const yTitle = yMetric === "cod10k_sm" ? "COD10K-TE Sₘ ↑" : (yMetric === "cod10k_wfm" ? "COD10K-TE wFᵦ ↑" : "NC4K Sₘ ↑");
    svg.appendChild(el("text", { x: pad.left + plotW / 2, y: H - 5, "text-anchor": "middle", fill: "#3d424d", "font-size": 10.8, "font-weight": 600 }, xTitle));
    svg.appendChild(el("text", { x: 14, y: pad.top + plotH / 2, transform: `rotate(-90 14 ${pad.top + plotH / 2})`, "text-anchor": "middle", fill: "#3d424d", "font-size": 10.8, "font-weight": 600 }, yTitle));

    const sorted = [...points].sort((a, b) => a.xv - b.xv).map((p) => {
      const dominated = points.some((q) => q !== p && q.xv <= p.xv && q.yv >= p.yv && (q.xv < p.xv || q.yv > p.yv));
      return {
        ...p,
        pareto: !dominated,
        px: pad.left + ((p.xv - xMin) / (xMax - xMin)) * plotW,
        py: pad.top + plotH * (1 - (p.yv - yMin) / (yMax - yMin)),
      };
    });
    const frontier = sorted.filter((p) => p.pareto);

    svg.appendChild(el("text", { x: pad.left + 8, y: pad.top + 13, "text-anchor": "start", fill: "#6b7280", "font-size": 10, "font-weight": 600 }, idealHint));

    if (frontier.length >= 2) {
      svg.appendChild(el("polyline", {
        points: frontier.map((p) => `${p.px.toFixed(1)},${p.py.toFixed(1)}`).join(" "),
        fill: "none", stroke: "#0066cc", "stroke-width": 1.8, "stroke-dasharray": "4 3", opacity: "0.75",
      }));
      svg.appendChild(el("text", { x: W - pad.right - 4, y: pad.top + 13, "text-anchor": "end", fill: "#4b5563", "font-size": 9.8 }, `Pareto frontier (${frontier.length} pts)`));
    } else if (frontier.length === 1) {
      const best = frontier[0];
      svg.appendChild(el("line", { x1: best.px, y1: best.py, x2: W - pad.right, y2: best.py, stroke: "#bfdbfe", "stroke-width": 1.2, "stroke-dasharray": "4 3" }));
      svg.appendChild(el("line", { x1: best.px, y1: best.py, x2: best.px, y2: pad.top + plotH, stroke: "#bfdbfe", "stroke-width": 1.2, "stroke-dasharray": "4 3" }));
      svg.appendChild(el("text", { x: W - pad.right - 4, y: pad.top + 13, "text-anchor": "end", fill: "#0066cc", "font-size": 9.8, "font-weight": 600 }, `${best.model.short_label} dominates (shown axes)`));
    }

    sorted.forEach((p) => {
      const r = 6.5 + (p.eff.params_decimal_m / maxParams) * 6;
      if (p.pareto) {
        svg.appendChild(el("circle", {
          cx: p.px, cy: p.py, r: (r + 4.5).toFixed(1),
          fill: "none", stroke: p.color, "stroke-width": 1.4, "stroke-dasharray": "3 2", opacity: "0.65",
        }));
      }
      const circle = el("circle", {
        cx: p.px, cy: p.py, r: r.toFixed(1),
        fill: p.color, opacity: p.pareto ? "0.95" : "0.70", stroke: "#ffffff", "stroke-width": 2.2, style: "cursor:pointer;",
      });
      const showParetoTip = (ev) => {
        const crect = container.getBoundingClientRect();
        const paretoStatus = p.pareto ? "Non-dominated on shown axes" : "Dominated on shown axes";
        tip.classList.remove("hidden");
        tip.innerHTML =
          `<strong>${escHtml(p.model.display_label)}</strong><br>` +
          `<span style="color:${p.pareto ? "#93c5fd" : "#cbd5e1"}">${paretoStatus}</span><br>` +
          `FP32 (pure fwd): ${p.eff.fp32.latency_median_ms.toFixed(2)} ms (${p.eff.fp32.fps_median.toFixed(1)} FPS)<br>` +
          `Compute / Params: ${p.eff.gflops_flop_counter.toFixed(2)} GFLOPs / ${p.eff.params_decimal_m.toFixed(3)}M<br>` +
          `${escHtml(yTitle.replace(" ↑", ""))}: ${p.yv.toFixed(4)}`;
        tip.style.left = `${Math.min(crect.width - 235, Math.max(8, ev.clientX - crect.left + 12))}px`;
        tip.style.top = `${Math.max(8, ev.clientY - crect.top - 84)}px`;
      };
      circle.addEventListener("pointermove", showParetoTip);
      circle.addEventListener("pointerdown", showParetoTip);
      circle.addEventListener("mouseleave", () => tip.classList.add("hidden"));
      svg.appendChild(circle);

      const placeBelow = p.py < pad.top + 74;
      const haloGap = p.pareto ? 5 : 0;
      const titleY = placeBelow ? p.py + r + haloGap + 15 : p.py - r - haloGap - 21;
      const coordY = placeBelow ? p.py + r + haloGap + 28 : p.py - r - haloGap - 8;
      svg.appendChild(el("text", { x: p.px, y: titleY, "text-anchor": "middle", fill: "#16181d", "font-size": 11, "font-weight": 650 }, p.model.short_label));
      svg.appendChild(el("text", { x: p.px, y: coordY, "text-anchor": "middle", fill: "#6b7280", "font-size": 9.5, "font-family": "var(--font-mono)" }, `(${p.xv.toFixed(1)}, ${p.yv.toFixed(3)})`));
    });

    container.appendChild(svg);
  }

  global.ZoomCharts = {
    renderStratifiedBarChart,
    renderMhsiuStageChart,
    renderFig6Curves,
    renderParetoChart,
  };
})(window);
