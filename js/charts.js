/* ============================================================================
   ZoomNeXt Project Page — Pure Self-Contained Interactive SVG Charts
   Zero external CDN libraries; all coordinates driven strictly by site_data.json.
   ============================================================================ */

(function (global) {
  "use strict";

  const MODEL_COLORS = {
    EffB1_ZoomNeXt: "#64748b",
    EffB4_ZoomNeXt: "#d97706",
    PvtV2B2_ZoomNeXt: "#0f766e",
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
     1. Experiment 3.1: Target-Size Stratified Grouped Bar Chart
     -------------------------------------------------------------------------- */
  function renderStratifiedBarChart(container, exp1Data, modelKey, dsKey) {
    container.innerHTML = "";
    const tip = ensureTooltip(container);
    const condMap = exp1Data.results?.[modelKey]?.[dsKey];
    if (!condMap) return;

    const conds = exp1Data.conditions;
    const W = 940, H = 310;
    const pad = { top: 28, right: 24, bottom: 56, left: 54 };
    const plotW = W - pad.left - pad.right;
    const plotH = H - pad.top - pad.bottom;

    const buckets = [
      { key: "small_lt2pct", label: "小目标 <2%", color: "#0f766e" },
      { key: "medium_2to15pct", label: "中目标 2–15%", color: "#2563eb" },
      { key: "large_gt15pct", label: "大目标 >15%", color: "#d97706" },
    ];
    const baseSz = condMap[conds[0].id].size_stratified;

    const svg = el("svg", { viewBox: `0 0 ${W} ${H}`, class: "chart-svg" });
    svg.appendChild(el("rect", { x: 0, y: 0, width: W, height: H, rx: 10, fill: "#fafbfd" }));

    // Horizontal grid lines 0.0 -> 1.0
    for (let t = 0; t <= 5; t++) {
      const val = t * 0.2;
      const y = pad.top + plotH * (1 - val);
      svg.appendChild(el("line", { x1: pad.left, y1: y, x2: W - pad.right, y2: y, stroke: "#e2e8f0", "stroke-width": 1 }));
      svg.appendChild(el("text", { x: pad.left - 8, y: y + 4, "text-anchor": "end", fill: "#64748b", "font-size": 11, "font-family": "var(--font-mono)" }, val.toFixed(1)));
    }
    svg.appendChild(el("text", { x: 14, y: pad.top + plotH / 2, transform: `rotate(-90 14 ${pad.top + plotH / 2})`, "text-anchor": "middle", fill: "#475569", "font-size": 11.5, "font-weight": 600 }, "IoU@0.5"));

    const groupW = plotW / conds.length;
    const barW = Math.min(30, (groupW - 22) / 3);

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
          x: bx, y: by, width: barW, height: bh, rx: 4,
          fill: b.color, opacity: ci === 0 ? "0.95" : "0.82", style: "cursor:pointer;",
        });
        rect.addEventListener("mousemove", (ev) => {
          const box = container.getBoundingClientRect();
          const relStr = bval > 0 ? ` / 相对 ${diff >= 0 ? "+" : ""}${((diff / bval) * 100).toFixed(1)}%` : "";
          tip.classList.remove("hidden");
          tip.innerHTML = `<strong>${escHtml(c.short_label)}</strong><br>${escHtml(b.label)} (N=${cnt})<br>IoU@0.5 = ${val.toFixed(4)} (${diff >= 0 ? "+" : ""}${(diff * 100).toFixed(2)} pp${ci === 0 ? "" : relStr})`;
          tip.style.left = `${Math.min(box.width - 230, Math.max(8, ev.clientX - box.left + 12))}px`;
          tip.style.top = `${Math.max(8, ev.clientY - box.top - 52)}px`;
        });
        rect.addEventListener("mouseleave", () => tip.classList.add("hidden"));
        svg.appendChild(rect);

        svg.appendChild(el("text", {
          x: bx + barW / 2, y: by - 4, "text-anchor": "middle",
          fill: "#334155", "font-size": 9.5, "font-family": "var(--font-mono)",
        }, val.toFixed(2)));
      });

      // X-axis label
      svg.appendChild(el("text", {
        x: gx, y: H - 28, "text-anchor": "middle",
        fill: ci === 0 ? "#0f766e" : "#334155", "font-size": 11, "font-weight": ci === 0 ? 700 : 500,
      }, c.short_label));
    });

    // Legend top-right
    buckets.forEach((b, bi) => {
      const cnt = baseSz[b.key]?.count ?? 0;
      const lx = W - pad.right - (3 - bi) * 148 + 12;
      svg.appendChild(el("rect", { x: lx, y: 7, width: 11, height: 11, rx: 3, fill: b.color }));
      svg.appendChild(el("text", { x: lx + 16, y: 16, fill: "#334155", "font-size": 11, "font-weight": 600 }, `${b.label} (N=${cnt})`));
    });

    container.appendChild(svg);
  }

  /* --------------------------------------------------------------------------
     2. Experiment 3.2: Cross-Stage MHSIU Head Specialization Trend SVG
     -------------------------------------------------------------------------- */
  function renderMhsiuStageChart(container, stageStats) {
    container.innerHTML = "";
    const stages = ["siu_5", "siu_4", "siu_3", "siu_2"].filter((s) => stageStats[s]);
    const W = 380, H = 205;
    const pad = { top: 26, right: 44, bottom: 34, left: 46 };
    const plotW = W - pad.left - pad.right;
    const plotH = H - pad.top - pad.bottom;

    const svg = el("svg", { viewBox: `0 0 ${W} ${H}`, class: "chart-svg" });
    svg.appendChild(el("rect", { x: 0, y: 0, width: W, height: H, rx: 8, fill: "#ffffff", stroke: "#e2e8f0" }));

    // Grid
    for (let i = 0; i <= 4; i++) {
      const y = pad.top + (plotH * i) / 4;
      svg.appendChild(el("line", { x1: pad.left, y1: y, x2: W - pad.right, y2: y, stroke: "#f1f5f9" }));
    }

    const xs = stages.map((_, i) => pad.left + (plotW * i) / Math.max(stages.length - 1, 1));
    // Left axis: L1 diversity 0.0 -> 0.22
    const divPts = stages.map((s, i) => {
      const v = stageStats[s].mean_head_diversity_l1;
      const y = pad.top + plotH * (1 - v / 0.22);
      return { x: xs[i], y, v, s };
    });
    // Right axis: Normalized Entropy 0.80 -> 1.00
    const entPts = stages.map((s, i) => {
      const v = stageStats[s].mean_normalized_entropy;
      const y = pad.top + plotH * (1 - (v - 0.80) / 0.20);
      return { x: xs[i], y, v, s };
    });

    // Lines
    svg.appendChild(el("polyline", {
      points: divPts.map((p) => `${p.x},${p.y}`).join(" "),
      fill: "none", stroke: "#0f766e", "stroke-width": 2.6,
    }));
    svg.appendChild(el("polyline", {
      points: entPts.map((p) => `${p.x},${p.y}`).join(" "),
      fill: "none", stroke: "#d97706", "stroke-width": 2.2, "stroke-dasharray": "5 4",
    }));

    divPts.forEach((p) => {
      svg.appendChild(el("circle", { cx: p.x, cy: p.y, r: 4.5, fill: "#0f766e", stroke: "#fff", "stroke-width": 1.5 }));
      svg.appendChild(el("text", { x: p.x, y: p.y - 8, "text-anchor": "middle", fill: "#0f766e", "font-size": 10, "font-family": "var(--font-mono)", "font-weight": 700 }, p.v.toFixed(4)));
    });
    entPts.forEach((p) => {
      svg.appendChild(el("circle", { cx: p.x, cy: p.y, r: 4, fill: "#d97706", stroke: "#fff", "stroke-width": 1.4 }));
      svg.appendChild(el("text", { x: p.x, y: p.y + 14, "text-anchor": "middle", fill: "#b45309", "font-size": 9.5, "font-family": "var(--font-mono)" }, p.v.toFixed(3)));
    });

    stages.forEach((s, i) => {
      const resMap = { siu_5: "siu_5 (12²)", siu_4: "siu_4 (24²)", siu_3: "siu_3 (48²)", siu_2: "siu_2 (96²)" };
      svg.appendChild(el("text", { x: xs[i], y: H - 11, "text-anchor": "middle", fill: "#475569", "font-size": 10, "font-family": "var(--font-mono)" }, resMap[s] || s));
    });

    // Axis legends
    svg.appendChild(el("rect", { x: pad.left, y: 7, width: 10, height: 3, fill: "#0f766e" }));
    svg.appendChild(el("text", { x: pad.left + 14, y: 12, fill: "#0f766e", "font-size": 10, "font-weight": 700 }, "4头 L1 差异↑"));
    svg.appendChild(el("rect", { x: pad.left + 115, y: 7, width: 10, height: 3, fill: "#d97706" }));
    svg.appendChild(el("text", { x: pad.left + 129, y: 12, fill: "#b45309", "font-size": 10, "font-weight": 700 }, "归一化熵 (右轴)"));

    // Left / right min-max ticks
    svg.appendChild(el("text", { x: pad.left - 6, y: pad.top + 4, "text-anchor": "end", fill: "#0f766e", "font-size": 9.5, "font-family": "var(--font-mono)" }, "0.22"));
    svg.appendChild(el("text", { x: pad.left - 6, y: pad.top + plotH + 3, "text-anchor": "end", fill: "#0f766e", "font-size": 9.5, "font-family": "var(--font-mono)" }, "0.00"));
    svg.appendChild(el("text", { x: W - pad.right + 6, y: pad.top + 4, "text-anchor": "start", fill: "#b45309", "font-size": 9.5, "font-family": "var(--font-mono)" }, "1.00"));
    svg.appendChild(el("text", { x: W - pad.right + 6, y: pad.top + plotH + 3, "text-anchor": "start", fill: "#b45309", "font-size": 9.5, "font-family": "var(--font-mono)" }, "0.80"));

    container.appendChild(svg);
  }

  /* --------------------------------------------------------------------------
     3. Live Client-Side Sample Threshold Curve (IoU & F1 vs tau in [0..255])
     -------------------------------------------------------------------------- */
  function renderLiveThresholdCurve(container, iouArr, f1Arr, currentThr) {
    container.innerHTML = "";
    const W = 900, H = 165;
    const pad = { top: 16, right: 20, bottom: 28, left: 46 };
    const plotW = W - pad.left - pad.right;
    const plotH = H - pad.top - pad.bottom;

    const svg = el("svg", { viewBox: `0 0 ${W} ${H}`, class: "chart-svg" });
    svg.appendChild(el("rect", { x: 0, y: 0, width: W, height: H, rx: 8, fill: "#ffffff", stroke: "#e2e8f0" }));

    for (let i = 0; i <= 4; i++) {
      const val = i * 0.25;
      const y = pad.top + plotH * (1 - val);
      svg.appendChild(el("line", { x1: pad.left, y1: y, x2: W - pad.right, y2: y, stroke: "#f1f5f9" }));
      svg.appendChild(el("text", { x: pad.left - 6, y: y + 3, "text-anchor": "end", fill: "#64748b", "font-size": 10, "font-family": "var(--font-mono)" }, val.toFixed(2)));
    }
    for (let i = 0; i <= 5; i++) {
      const frac = i * 0.2;
      const x = pad.left + plotW * frac;
      svg.appendChild(el("text", { x, y: H - 8, "text-anchor": "middle", fill: "#64748b", "font-size": 10, "font-family": "var(--font-mono)" }, `τ=${frac.toFixed(1)}`));
    }

    const toPts = (arr) => {
      const pts = [];
      for (let t = 0; t <= 255; t++) {
        const x = pad.left + (t / 255) * plotW;
        const y = pad.top + plotH * (1 - Math.max(0, Math.min(1, arr[t])));
        pts.push(`${x.toFixed(1)},${y.toFixed(1)}`);
      }
      return pts.join(" ");
    };

    svg.appendChild(el("polyline", { points: toPts(f1Arr), fill: "none", stroke: "#2563eb", "stroke-width": 2, opacity: "0.85" }));
    svg.appendChild(el("polyline", { points: toPts(iouArr), fill: "none", stroke: "#0f766e", "stroke-width": 2.5 }));

    // Moving cursor line
    const cx = pad.left + (currentThr / 255) * plotW;
    const cyIou = pad.top + plotH * (1 - iouArr[currentThr]);
    const cyF1 = pad.top + plotH * (1 - f1Arr[currentThr]);
    svg.appendChild(el("line", { x1: cx, y1: pad.top, x2: cx, y2: pad.top + plotH, stroke: "#dc2626", "stroke-width": 1.8, "stroke-dasharray": "4 3" }));
    svg.appendChild(el("circle", { cx, cy: cyIou, r: 4.5, fill: "#0f766e", stroke: "#ffffff", "stroke-width": 1.6 }));
    svg.appendChild(el("circle", { cx, cy: cyF1, r: 4, fill: "#2563eb", stroke: "#ffffff", "stroke-width": 1.5 }));

    // Legend
    svg.appendChild(el("rect", { x: W - 180, y: 6, width: 10, height: 3, fill: "#0f766e" }));
    svg.appendChild(el("text", { x: W - 166, y: 11, fill: "#0f766e", "font-size": 10, "font-weight": 700 }, "IoU(τ)"));
    svg.appendChild(el("rect", { x: W - 105, y: 6, width: 10, height: 3, fill: "#2563eb" }));
    svg.appendChild(el("text", { x: W - 91, y: 11, fill: "#2563eb", "font-size": 10, "font-weight": 700 }, "F1 / Dice(τ)"));

    container.appendChild(svg);
  }

  /* --------------------------------------------------------------------------
     4. Fig. 6 Interactive Multi-Backbone Threshold Curves (Em / Fbeta / PR)
     -------------------------------------------------------------------------- */
  function renderFig6Curves(container, icodData, dsId, curveType) {
    container.innerHTML = "";
    const tip = ensureTooltip(container);
    const W = 520, H = 315;
    const pad = { top: 24, right: 20, bottom: 42, left: 48 };
    const plotW = W - pad.left - pad.right;
    const plotH = H - pad.top - pad.bottom;

    const svg = el("svg", { viewBox: `0 0 ${W} ${H}`, class: "chart-svg" });
    svg.appendChild(el("rect", { x: 0, y: 0, width: W, height: H, rx: 10, fill: "#fafbfd" }));

    const isPR = curveType === "pr";
    // Always plot the full honest [0.00, 1.00] Y-axis so no endpoint is clamped or visually flattened
    const yMin = 0.0;
    const yMax = 1.0;

    // Gridlines
    for (let i = 0; i <= 5; i++) {
      const frac = i / 5;
      const y = pad.top + plotH * (1 - frac);
      const yVal = yMin + (yMax - yMin) * frac;
      svg.appendChild(el("line", { x1: pad.left, y1: y, x2: W - pad.right, y2: y, stroke: "#e2e8f0" }));
      svg.appendChild(el("text", { x: pad.left - 8, y: y + 4, "text-anchor": "end", fill: "#64748b", "font-size": 10.5, "font-family": "var(--font-mono)" }, yVal.toFixed(2)));

      const x = pad.left + plotW * frac;
      svg.appendChild(el("line", { x1: x, y1: pad.top, x2: x, y2: pad.top + plotH, stroke: "#f1f5f9" }));
      svg.appendChild(el("text", { x, y: H - 22, "text-anchor": "middle", fill: "#64748b", "font-size": 10.5, "font-family": "var(--font-mono)" }, frac.toFixed(1)));
    }

    const xLabel = isPR ? "Recall" : "Normalized Threshold τ";
    const yLabel = isPR ? "Precision" : (curveType === "em" ? "E-measure (Eₘ)" : "F-measure (Fᵦ)");
    svg.appendChild(el("text", { x: pad.left + plotW / 2, y: H - 5, "text-anchor": "middle", fill: "#475569", "font-size": 11, "font-weight": 600 }, xLabel));
    svg.appendChild(el("text", { x: 13, y: pad.top + plotH / 2, transform: `rotate(-90 13 ${pad.top + plotH / 2})`, "text-anchor": "middle", fill: "#475569", "font-size": 11, "font-weight": 600 }, yLabel));

    const models = icodData.models;
    const series = models.map((m) => {
      const c = icodData.results[m.model_name][dsId].curves_65pt;
      const pts = c.thresholds.map((thr, idx) => {
        const xv = isPR ? c.recall[idx] : thr;
        const yv = isPR ? c.precision[idx] : c[curveType][idx];
        return {
          thr, xv, yv,
          px: pad.left + Math.max(0, Math.min(1, xv)) * plotW,
          py: pad.top + plotH * (1 - Math.max(0, Math.min(1, (yv - yMin) / (yMax - yMin)))),
        };
      });
      return { model: m, color: MODEL_COLORS[m.model_name] || "#0f766e", pts };
    });

    series.forEach((s, si) => {
      svg.appendChild(el("polyline", {
        points: s.pts.map((p) => `${p.px.toFixed(1)},${p.py.toFixed(1)}`).join(" "),
        fill: "none",
        stroke: s.color,
        "stroke-width": s.model.model_name === "PvtV2B2_ZoomNeXt" ? 2.8 : 2,
        "stroke-dasharray": s.model.model_name === "EffB1_ZoomNeXt" ? "5 4" : "none",
      }));
      // Legend cleanly inside open region (bottom-center for Em/Fbeta to clear low-tau drop, bottom-left for PR)
      const lx = isPR ? pad.left + 14 : pad.left + plotW * 0.36;
      const ly = pad.top + plotH - 14 - (series.length - 1 - si) * 18;
      svg.appendChild(el("line", { x1: lx, y1: ly - 3, x2: lx + 18, y2: ly - 3, stroke: s.color, "stroke-width": 2.6, "stroke-dasharray": s.model.model_name === "EffB1_ZoomNeXt" ? "4 3" : "none" }));
      svg.appendChild(el("text", { x: lx + 24, y: ly, fill: "#1e293b", "font-size": 11, "font-weight": 600 }, s.model.short_label));
    });

    // Interactive hover crosshair
    const vline = el("line", { x1: 0, y1: pad.top, x2: 0, y2: pad.top + plotH, stroke: "#94a3b8", "stroke-width": 1.2, "stroke-dasharray": "3 3", visibility: "hidden" });
    svg.appendChild(vline);

    const overlay = el("rect", { x: pad.left, y: pad.top, width: plotW, height: plotH, fill: "transparent", style: "cursor:crosshair;" });
    overlay.addEventListener("mousemove", (ev) => {
      const srect = svg.getBoundingClientRect();
      const crect = container.getBoundingClientRect();
      const mx = ((ev.clientX - srect.left) / srect.width) * W;
      const frac = Math.max(0, Math.min(1, (mx - pad.left) / plotW));
      let idx;
      if (isPR) {
        // Find closest recall index on PVTv2-B2
        const pts = series[series.length - 1].pts;
        let best = 0, bestD = 999;
        pts.forEach((p, i) => {
          const d = Math.abs(p.xv - frac);
          if (d < bestD) { bestD = d; best = i; }
        });
        idx = best;
      } else {
        idx = Math.round(frac * (series[0].pts.length - 1));
      }

      const xPos = series[series.length - 1].pts[idx].px;
      vline.setAttribute("x1", xPos);
      vline.setAttribute("x2", xPos);
      vline.setAttribute("visibility", "visible");

      const hdr = isPR ? `τ = ${series[0].pts[idx].thr.toFixed(2)}` : `Threshold τ = ${series[0].pts[idx].thr.toFixed(2)}`;
      const rows = series.map((s) => {
        const pt = s.pts[idx];
        const lbl = escHtml(s.model.short_label);
        return isPR
          ? `<span style="color:${s.color}">●</span> ${lbl}: P=${pt.yv.toFixed(3)}, R=${pt.xv.toFixed(3)}`
          : `<span style="color:${s.color}">●</span> ${lbl}: ${pt.yv.toFixed(4)}`;
      }).join("<br>");

      tip.classList.remove("hidden");
      tip.innerHTML = `<strong>${hdr}</strong><br>${rows}`;
      tip.style.left = `${Math.min(crect.width - 195, Math.max(8, ev.clientX - crect.left + 12))}px`;
      tip.style.top = `${Math.max(8, ev.clientY - crect.top - 58)}px`;
    });
    overlay.addEventListener("mouseleave", () => {
      vline.setAttribute("visibility", "hidden");
      tip.classList.add("hidden");
    });
    svg.appendChild(overlay);
    container.appendChild(svg);
  }

  /* --------------------------------------------------------------------------
     5. Accuracy vs Efficiency Pareto Scatter Chart (RTX 4060)
     -------------------------------------------------------------------------- */
  function renderParetoChart(container, siteData, xMetric, yMetric) {
    container.innerHTML = "";
    const tip = ensureTooltip(container);
    const W = 520, H = 315;
    const pad = { top: 26, right: 28, bottom: 44, left: 54 };
    const plotW = W - pad.left - pad.right;
    const plotH = H - pad.top - pad.bottom;

    const svg = el("svg", { viewBox: `0 0 ${W} ${H}`, class: "chart-svg" });
    svg.appendChild(el("rect", { x: 0, y: 0, width: W, height: H, rx: 10, fill: "#fafbfd" }));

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
    const yMax = Math.min(1.0, Math.max(...yVals) + ySpan * 0.62);

    for (let i = 0; i <= 4; i++) {
      const f = i / 4;
      const y = pad.top + plotH * (1 - f);
      const yv = yMin + (yMax - yMin) * f;
      svg.appendChild(el("line", { x1: pad.left, y1: y, x2: W - pad.right, y2: y, stroke: "#e2e8f0" }));
      svg.appendChild(el("text", { x: pad.left - 8, y: y + 4, "text-anchor": "end", fill: "#64748b", "font-size": 10.5, "font-family": "var(--font-mono)" }, yv.toFixed(3)));

      const x = pad.left + plotW * f;
      const xv = xMin + (xMax - xMin) * f;
      svg.appendChild(el("line", { x1: x, y1: pad.top, x2: x, y2: pad.top + plotH, stroke: "#f1f5f9" }));
      svg.appendChild(el("text", { x, y: H - 22, "text-anchor": "middle", fill: "#64748b", "font-size": 10.5, "font-family": "var(--font-mono)" }, xv.toFixed(1)));
    }

    const xTitle = xMetric === "latency" ? "RTX 4060 FP32 中位延迟 (ms) ↓" : (xMetric === "gflops" ? "PyTorch FlopCounterMode GFLOPs ↓" : "模型参数量 (M) ↓");
    const idealHint = xMetric === "latency" ? "↖ 左上更优（更低延迟、更高精度）" : (xMetric === "gflops" ? "↖ 左上更优（更低算力、更高精度）" : "↖ 左上更优（更少参数、更高精度）");
    const yTitle = yMetric === "cod10k_sm" ? "COD10K-TE Sₘ ↑" : (yMetric === "cod10k_wfm" ? "COD10K-TE wFᵦ ↑" : "NC4K Sₘ ↑");
    svg.appendChild(el("text", { x: pad.left + plotW / 2, y: H - 5, "text-anchor": "middle", fill: "#475569", "font-size": 11, "font-weight": 600 }, xTitle));
    svg.appendChild(el("text", { x: 14, y: pad.top + plotH / 2, transform: `rotate(-90 14 ${pad.top + plotH / 2})`, "text-anchor": "middle", fill: "#475569", "font-size": 11, "font-weight": 600 }, yTitle));

    // Compute true Pareto non-dominated set (minimize x, maximize y)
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

    // Ideal corner badge positioned cleanly in top-left open margin
    svg.appendChild(el("text", { x: pad.left + 8, y: pad.top + 14, "text-anchor": "start", fill: "#0f766e", "font-size": 10.5, "font-weight": 700 }, idealHint));

    if (frontier.length >= 2) {
      svg.appendChild(el("polyline", {
        points: frontier.map((p) => `${p.px.toFixed(1)},${p.py.toFixed(1)}`).join(" "),
        fill: "none", stroke: "#0f766e", "stroke-width": 2, "stroke-dasharray": "5 4", opacity: "0.75",
      }));
      svg.appendChild(el("text", { x: W - pad.right - 4, y: pad.top + 14, "text-anchor": "end", fill: "#475569", "font-size": 10 }, `实线/虚线连结 ${frontier.length} 个 Pareto 前沿点`));
    } else if (frontier.length === 1) {
      const best = frontier[0];
      svg.appendChild(el("line", { x1: best.px, y1: best.py, x2: W - pad.right, y2: best.py, stroke: "#99f6e4", "stroke-width": 1.3, "stroke-dasharray": "4 3" }));
      svg.appendChild(el("line", { x1: best.px, y1: best.py, x2: best.px, y2: pad.top + plotH, stroke: "#99f6e4", "stroke-width": 1.3, "stroke-dasharray": "4 3" }));
      svg.appendChild(el("text", { x: W - pad.right - 4, y: pad.top + 14, "text-anchor": "end", fill: "#0f766e", "font-size": 10, "font-weight": 600 }, `★ ${best.model.short_label} 支配其余两骨干`));
    }

    sorted.forEach((p) => {
      const r = 7 + (p.eff.params_decimal_m / maxParams) * 6.5;
      if (p.pareto) {
        svg.appendChild(el("circle", {
          cx: p.px, cy: p.py, r: (r + 4.5).toFixed(1),
          fill: "none", stroke: p.color, "stroke-width": 1.6, "stroke-dasharray": "3 2", opacity: "0.65",
        }));
      }
      const circle = el("circle", {
        cx: p.px, cy: p.py, r: r.toFixed(1),
        fill: p.color, opacity: p.pareto ? "0.95" : "0.72", stroke: "#ffffff", "stroke-width": 2.4, style: "cursor:pointer;",
      });
      circle.addEventListener("mousemove", (ev) => {
        const crect = container.getBoundingClientRect();
        const paretoStatus = p.pareto ? "★ Pareto 非支配前沿点" : "被支配点（存在更优候选）";
        tip.classList.remove("hidden");
        tip.innerHTML =
          `<strong>${escHtml(p.model.display_label)}</strong><br>` +
          `<span style="color:${p.pareto ? "#5eead4" : "#cbd5e1"}">${paretoStatus}</span><br>` +
          `FP32 中位延迟: ${p.eff.fp32.latency_median_ms.toFixed(2)} ms (${p.eff.fp32.fps_median.toFixed(1)} FPS)<br>` +
          `算力 / 参数: ${p.eff.gflops_flop_counter.toFixed(2)} GFLOPs / ${p.eff.params_decimal_m.toFixed(3)}M<br>` +
          `${escHtml(yTitle.replace(" ↑", ""))}: ${p.yv.toFixed(4)}`;
        tip.style.left = `${Math.min(crect.width - 235, Math.max(8, ev.clientX - crect.left + 12))}px`;
        tip.style.top = `${Math.max(8, ev.clientY - crect.top - 84)}px`;
      });
      circle.addEventListener("mouseleave", () => tip.classList.add("hidden"));
      svg.appendChild(circle);

      const placeBelow = p.py < pad.top + 74;
      const haloGap = p.pareto ? 5 : 0;
      const titleY = placeBelow ? p.py + r + haloGap + 16 : p.py - r - haloGap - 21;
      const coordY = placeBelow ? p.py + r + haloGap + 29 : p.py - r - haloGap - 8;
      const tag = p.pareto && frontier.length === 1 ? `★ ${p.model.short_label}` : p.model.short_label;
      svg.appendChild(el("text", { x: p.px, y: titleY, "text-anchor": "middle", fill: "#0f172a", "font-size": 11.5, "font-weight": 700 }, tag));
      svg.appendChild(el("text", { x: p.px, y: coordY, "text-anchor": "middle", fill: "#475569", "font-size": 9.8, "font-family": "var(--font-mono)" }, `(${p.xv.toFixed(1)}, ${p.yv.toFixed(3)})`));
    });

    container.appendChild(svg);
  }

  global.ZoomCharts = {
    renderStratifiedBarChart,
    renderMhsiuStageChart,
    renderLiveThresholdCurve,
    renderFig6Curves,
    renderParetoChart,
  };
})(window);
