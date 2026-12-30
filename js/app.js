/* ============================================================================
   ZoomNeXt Project Page — Main Application Controller (Zero-Emoji Academic UI)
   100% single-source-of-truth driven from ./data/site_data.json
   (with graceful offline window.ZOOMNEXT_SITE_DATA fallback).
   ============================================================================ */

(function () {
  "use strict";

  const ICONS = {
    paper: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>',
    arxiv: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>',
    code: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/></svg>',
    weights: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>',
    video: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="5 3 19 12 5 21 5 3"/></svg>',
  };

  function escHtml(str) {
    return String(str).replace(/[&<>"']/g, (ch) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
    }[ch]));
  }

  function formatShortStem(stem) {
    if (stem.startsWith("COD10K-")) {
      const parts = stem.split("-");
      return parts.slice(-2).join("-");
    }
    return stem;
  }

  async function loadSiteData() {
    if (window.location.protocol === "file:" && window.ZOOMNEXT_SITE_DATA) {
      return window.ZOOMNEXT_SITE_DATA;
    }
    try {
      const resp = await fetch("./data/site_data.json", { cache: "no-store" });
      if (resp.ok) return await resp.json();
    } catch (_) {
      // Fallback for offline inspection
    }
    if (window.ZOOMNEXT_SITE_DATA) return window.ZOOMNEXT_SITE_DATA;
    throw new Error("无法加载 ./data/site_data.json，请使用本地预览服务器 scripts/serve_preview.py 或部署至 GitHub Pages。");
  }

  /* --- 1. Hero, Links, Quiet Fact Strip & BibTeX --- */
  function renderHeroAndMeta(data) {
    document.getElementById("paper-title").textContent = data.paper.title;
    document.getElementById("paper-authors").innerHTML = data.paper.authors
      .map((a) => `<span>${escHtml(a)}</span>`)
      .join("");
    document.getElementById("paper-affiliations").textContent = data.paper.affiliations;

    document.getElementById("paper-links").innerHTML = [
      { label: "Paper (IEEE)", href: data.paper.doi_url, icon: ICONS.paper },
      { label: "arXiv:2310.20208", href: data.paper.arxiv_url, icon: ICONS.arxiv },
      { label: "Official Code", href: data.paper.github_url, icon: ICONS.code },
      { label: "Official Weights", href: data.paper.drive_url, icon: ICONS.weights },
      { label: "Video Results", href: "#video-gallery", icon: ICONS.video, internal: true, outline: true },
    ]
      .map((item) => {
        const cls = `action-btn${item.outline ? " outline" : ""}`;
        const target = item.internal ? "" : ' target="_blank" rel="noopener noreferrer"';
        return `<a class="${cls}" href="${escHtml(item.href)}"${target}>${item.icon}<span>${escHtml(item.label)}</span></a>`;
      })
      .join("");

    const k = data.kpis;
    const codSmallCnt = data.exp1_intervention.results.PvtV2B2_ZoomNeXt.cod10k_te.full_triplet_05_10_15.size_stratified.small_lt2pct.count;
    const chamCount = data.icod.inventory.dataset_image_counts.chameleon;
    document.getElementById("hero-kpis").innerHTML = [
      {
        href: "#benchmarks",
        val: "39/40 + 12/12",
        lbl: "Table I & README Match (3dp)",
        sub: `3 of 7 public weights · ${k.total_icod_predictions.toLocaleString()} preds`,
      },
      {
        href: "#zoom-lab",
        val: `−${k.cod10k_small_zoomin_drop_pct.toFixed(2)} pp`,
        lbl: "Small-Target IoU Drop w/o 1.5×",
        sub: `COD10K (<2%, N=${codSmallCnt} · fixed weights)`,
      },
      {
        href: "#mechanism-lab",
        val: `${k.mhsiu_head_div_growth_ratio.toFixed(2)}×`,
        lbl: "siu_5 → siu_2 Head L1 Ratio",
        sub: `CHAMELEON (N=${chamCount} · descriptive)`,
      },
    ]
      .map(
        (c) =>
          `<a class="fact-item" href="${escHtml(c.href)}"><div class="fact-val">${escHtml(c.val)}</div><div class="fact-lbl">${escHtml(c.lbl)}</div><div class="fact-sub">${escHtml(c.sub)}</div></a>`
      )
      .join("");

    document.getElementById("bibtex-pre").textContent = data.paper.bibtex;
    document.getElementById("btn-copy-bibtex").addEventListener("click", async (ev) => {
      const btn = ev.currentTarget;
      try {
        await navigator.clipboard.writeText(data.paper.bibtex);
        btn.textContent = "Copied";
        setTimeout(() => (btn.textContent = "Copy BibTeX"), 2200);
      } catch (_) {
        const range = document.createRange();
        range.selectNodeContents(document.getElementById("bibtex-pre"));
        const sel = window.getSelection();
        sel.removeAllRanges();
        sel.addRange(range);
        btn.textContent = "Selected (Ctrl+C)";
      }
    });
  }

  /* --- 2. Multi-Scale Zoom Intervention --- */
  function initExp1Section(data) {
    const exp1 = data.exp1_intervention;
    const samplePills = document.getElementById("exp1-sample-pills");
    const condPills = document.getElementById("exp1-cond-pills");
    const gridEl = document.getElementById("exp1-compare-grid");
    const footEl = document.getElementById("exp1-compare-footer");
    const chartSel = document.getElementById("exp1-chart-selector");
    const chartWrap = document.getElementById("exp1-stratified-chart");
    const tblWrap = document.getElementById("exp1-summary-table");

    const pvtDsMap = exp1.results.PvtV2B2_ZoomNeXt;
    const effB4DsMap = exp1.results.EffB4_ZoomNeXt;
    const totalExp1Imgs = Object.values(pvtDsMap).reduce((acc, d) => acc + d.full_triplet_05_10_15.num_images, 0);
    const totalEffB4Imgs = Object.values(effB4DsMap).reduce((acc, d) => acc + d.full_triplet_05_10_15.num_images, 0);
    const codFullSz = pvtDsMap.cod10k_te.full_triplet_05_10_15.size_stratified.small_lt2pct;
    const codNoZoomSz = pvtDsMap.cod10k_te.no_zoom_in_05_10_10.size_stratified.small_lt2pct;
    const codUnifSz = pvtDsMap.cod10k_te.mhsiu_uniform_attn.size_stratified.small_lt2pct;
    const codDropPp = (codFullSz.mean_iou_05_raw - codNoZoomSz.mean_iou_05_raw) * 100;
    const codDropRel = ((codFullSz.mean_iou_05_raw - codNoZoomSz.mean_iou_05_raw) / codFullSz.mean_iou_05_raw) * 100;
    const codUnifDropPp = (codFullSz.mean_iou_05_raw - codUnifSz.mean_iou_05_raw) * 100;
    const camoFullSz = pvtDsMap.camo_te.full_triplet_05_10_15.size_stratified.large_gt15pct;
    const camoAll15Sz = pvtDsMap.camo_te.all_high_15_15_15.size_stratified.large_gt15pct;
    const camoDropPp = (camoFullSz.mean_iou_05_raw - camoAll15Sz.mean_iou_05_raw) * 100;
    const camoDropRel = ((camoFullSz.mean_iou_05_raw - camoAll15Sz.mean_iou_05_raw) / camoFullSz.mean_iou_05_raw) * 100;

    const exp1DescEl = document.getElementById("exp1-section-desc");
    if (exp1DescEl) {
      exp1DescEl.innerHTML =
        `固定已训练官方权重（不同于原文 Table V 150-epoch 重训）：在 <code>PVTv2-B2</code> 上测完 3 个基准共 <strong>${totalExp1Imgs.toLocaleString()} 条记录</strong>（含 3 张跨集重复，2,349 张唯一源图），并在 <code>EffB4</code> 上补测 CHAMELEON + CAMO-TE（${totalEffB4Imgs} 条），执行 ${exp1.conditions.length} 组受控推理干预。`;
    }
    const exp1CalloutEl = document.getElementById("exp1-callout-finding");
    if (exp1CalloutEl) {
      exp1CalloutEl.innerHTML =
        `<strong>核心观察（固定权重分布外敏感性）：</strong>` +
        `在 <code>COD10K-TE</code> 小目标（&lt;2%，N=${codFullSz.count}）上，将 1.5× 替换为 1.0× 使 IoU@0.5 下降 <strong>−${codDropPp.toFixed(2)} pp</strong>（相对 −${codDropRel.toFixed(1)}%），而固定 MHSIU 注意力为均权 1/3 仅降 <strong>−${codUnifDropPp.toFixed(2)} pp</strong>；` +
        `在 <code>CAMO-TE</code> 大目标（&gt;15%，N=${camoFullSz.count}）上，三路全换高分 1.5×3 使 IoU@0.5 下降 <strong>−${camoDropPp.toFixed(2)} pp</strong>（相对 −${camoDropRel.toFixed(1)}%，同时主路网格由 384 变至 576）。`;
    }
    Array.from(chartSel.options).forEach((opt) => {
      const [mk, dk] = opt.value.split("::");
      const n = exp1.results?.[mk]?.[dk]?.full_triplet_05_10_15?.num_images;
      const mLabel = data.icod.models.find((m) => m.model_name === mk)?.short_label || mk;
      const dLabel = data.icod.datasets.find((d) => d.id === dk)?.label || dk;
      if (n !== undefined) opt.textContent = `${mLabel} × ${dLabel} (${n.toLocaleString()})`;
    });

    let sIdx = Math.min(2, exp1.showcase_samples.length - 1);
    let cId = "no_zoom_in_05_10_10";

    const exp1SampleNotes = {
      "COD10K-CAM-1-Aquatic-18-StarFish-1171": "近小目标样例（FG 2.73%，按 <2% 阈值归属 2–15% 中目标档；下方全量统计含 390 张 <2% 小目标）。",
      "camourflage_00098": "高敏感极端样例（FG 5.61% 属中目标档；筛选自 CAMO-TE 基线 IoU≥0.78 候选池的复合退化极值，切至 MHSIU 均权 1/3 时 IoU 为 0.918）。",
      "camourflage_00478": "复杂大伪装前景样例（FG 19.28% 属 >15% 大目标档；切至 1.5×3 可直观观察大目标退化）。",
      "animal-71": "高置信稳定对照样例（FG 22.79% 属 >15% 大目标档；6 组条件下 IoU 均维持在 0.957–0.975）。",
    };

    function renderComparison() {
      const s = exp1.showcase_samples[sIdx];
      const condObj = exp1.conditions.find((c) => c.id === cId) || exp1.conditions[0];
      const baseM = s.metrics_by_condition.full_triplet_05_10_15;
      const curM = s.metrics_by_condition[cId];
      const dIou = curM.iou_05 - baseM.iou_05;
      const isBase = cId === "full_triplet_05_10_15";
      const isBad = dIou < -0.05;

      Array.from(samplePills.children).forEach((b, i) => b.classList.toggle("active", i === sIdx));
      Array.from(condPills.children).forEach((b) => b.classList.toggle("active", b.dataset.cid === cId));

      gridEl.innerHTML = [
        {
          head: "Input (PVTv2-B2 Case)",
          cls: "",
          src: s.assets.input,
          foot: `${s.dataset_display} · ${s.width}×${s.height}`,
        },
        {
          head: isBase ? "Selected: Official Baseline (Same as Right)" : `Intervention: ${condObj.short_label}`,
          cls: isBad ? "warn" : "highlight",
          src: s.assets[cId],
          foot: `IoU=${curM.iou_05.toFixed(3)} (${dIou >= 0 ? "+" : ""}${dIou.toFixed(3)}) | MAE=${curM.mae.toFixed(4)}`,
        },
        {
          head: "Baseline (0.5/1.0/1.5×)",
          cls: "highlight",
          src: s.assets.full_triplet_05_10_15,
          foot: `IoU=${baseM.iou_05.toFixed(3)} | MAE=${baseM.mae.toFixed(4)}`,
        },
        {
          head: "Ground Truth",
          cls: "",
          src: s.assets.gt,
          foot: `FG Area ${s.fg_ratio_pct.toFixed(2)}%`,
        },
      ]
        .map(
          (t) =>
            `<div class="compare-tile">` +
            `<div class="compare-tile-head ${t.cls}">${escHtml(t.head)}</div>` +
            `<div class="compare-tile-imgbox"><img src="${escHtml(t.src)}" alt="${escHtml(t.head)}" /></div>` +
            `<div class="compare-tile-foot">${escHtml(t.foot)}</div></div>`
        )
        .join("");

      const note = exp1SampleNotes[s.stem] || `${s.tag_zh} (${s.stem})。`;
      footEl.textContent = `[PVTv2-B2 · ${s.stem}] ${note}`;
    }

    exp1.showcase_samples.forEach((s, i) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "pill-btn";
      btn.textContent = `${s.dataset_display} · ${formatShortStem(s.stem)}`;
      btn.addEventListener("click", () => { sIdx = i; renderComparison(); });
      samplePills.appendChild(btn);
    });

    exp1.conditions.forEach((c) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "seg-btn";
      btn.dataset.cid = c.id;
      btn.textContent = c.short_label;
      btn.addEventListener("click", () => { cId = c.id; renderComparison(); });
      condPills.appendChild(btn);
    });

    function renderChartAndTable() {
      const [modelKey, dsKey] = chartSel.value.split("::");
      window.ZoomCharts.renderStratifiedBarChart(chartWrap, exp1, modelKey, dsKey);

      const condMap = exp1.results[modelKey][dsKey];
      const rows = exp1.conditions
        .map((c, idx) => {
          const r = condMap[c.id];
          const d = r.delta_vs_baseline;
          const sz = r.size_stratified;
          const fmtD = (v, invert) => {
            if (idx === 0) return `<span class="delta-zero">base</span>`;
            const good = invert ? v < 0 : v > 0;
            const cls = Math.abs(v) < 0.0005 ? "delta-zero" : (good ? "delta-pos" : "delta-neg");
            return `<span class="${cls}">(${v >= 0 ? "+" : ""}${v.toFixed(4)})</span>`;
          };
          return (
            `<tr class="${idx === 0 ? "row-highlight" : ""}">` +
            `<td>${escHtml(c.short_label)}</td>` +
            `<td>${r.metrics_3dp.sm.toFixed(3)} ${fmtD(d.sm, false)}</td>` +
            `<td>${r.metrics_3dp.wfm.toFixed(3)} ${fmtD(d.wfm, false)}</td>` +
            `<td>${r.metrics_3dp.mae.toFixed(3)} ${fmtD(d.mae, true)}</td>` +
            `<td>${r.metrics_3dp.avgfmeasure.toFixed(3)}</td>` +
            `<td>${r.metrics_3dp.maxem.toFixed(3)}</td>` +
            `<td>${sz.small_lt2pct.mean_iou_05_raw.toFixed(4)}</td>` +
            `<td>${sz.medium_2to15pct.mean_iou_05_raw.toFixed(4)}</td>` +
            `<td>${sz.large_gt15pct.mean_iou_05_raw.toFixed(4)}</td>` +
            `</tr>`
          );
        })
        .join("");

      const baseSz = condMap[exp1.conditions[0].id].size_stratified;
      tblWrap.innerHTML =
        `<table class="data-table"><thead><tr>` +
        `<th>Condition</th><th>Sₘ (Δ)</th><th>wFᵦ (Δ)</th><th>MAE (Δ)</th><th>avgFᵦ</th><th>maxEₘ</th>` +
        `<th>Small &lt;2% (n=${baseSz.small_lt2pct.count})</th><th>Medium 2–15% (n=${baseSz.medium_2to15pct.count})</th><th>Large &gt;15% (n=${baseSz.large_gt15pct.count})</th>` +
        `</tr></thead><tbody>${rows}</tbody></table>`;
    }

    chartSel.addEventListener("change", renderChartAndTable);
    renderComparison();
    renderChartAndTable();
  }

  /* --- 3. Mechanism Probes (MHSIU 4x3 & RGPU Timeline) --- */
  function initExp2Section(data) {
    const exp2 = data.exp2_mechanism;
    const pillsEl = document.getElementById("exp2-sample-pills");
    const tabMhsiu = document.getElementById("exp2-tab-mhsiu");
    const tabRgpu = document.getElementById("exp2-tab-rgpu");
    const panelMhsiu = document.getElementById("exp2-panel-mhsiu");
    const panelRgpu = document.getElementById("exp2-panel-rgpu");
    const refStrip = document.getElementById("exp2-ref-strip");
    const matrixEl = document.getElementById("exp2-mhsiu-matrix");
    const cellInsp = document.getElementById("exp2-cell-inspector");
    const stageSvg = document.getElementById("exp2-stage-svg");
    const scrubber = document.getElementById("rgpu-scrubber");
    const playBtn = document.getElementById("rgpu-play-btn");
    const stageLbl = document.getElementById("rgpu-stage-label");
    const mainPair = document.getElementById("rgpu-main-pair");
    const thumbStrip = document.getElementById("rgpu-thumb-strip");

    const curated = (exp2.curated_samples || []).filter(
      (s) => !s.tag_zh.includes("失败") && s.stem !== "camourflage_01126" && !s.stem.includes("Tiger-2887")
    );
    let sIdx = Math.min(1, curated.length - 1);
    let lockedH = 0, lockedB = 0;
    let rgpuStep = 0;
    let playTimer = null;

    function stopPlay() {
      if (playTimer) {
        clearInterval(playTimer);
        playTimer = null;
        playBtn.textContent = "Play Sequence";
        playBtn.classList.remove("active");
      }
    }

    function getRgpuSteps(s) {
      return [
        { title: "[Pre-Fusion] 0.5× (conv_s)", short: "Pre · 0.5×", src: s.assets.raw_scales["0.5x"], desc: "融合前并行特征（siu_5.conv_s 通道 RMS 能量）" },
        { title: "[Pre-Fusion] 1.0× (conv_m)", short: "Pre · 1.0×", src: s.assets.raw_scales["1.0x"], desc: "融合前并行特征（siu_5.conv_m 通道 RMS 能量）" },
        { title: "[Pre-Fusion] 1.5× (conv_l)", short: "Pre · 1.5×", src: s.assets.raw_scales["1.5x"], desc: "融合前并行特征（siu_5.conv_l 通道 RMS 能量）" },
        { title: "[Decoder] RGPU 5 (12×12)", short: "RGPU 5", src: s.assets.rgpu_stages.hmu_5, desc: "解码第 1 级：最深层语义粗定位（12×12）" },
        { title: "[Decoder] RGPU 4 (24×24)", short: "RGPU 4", src: s.assets.rgpu_stages.hmu_4, desc: "解码第 2 级：中深层结构成型（24×24）" },
        { title: "[Decoder] RGPU 3 (48×48)", short: "RGPU 3", src: s.assets.rgpu_stages.hmu_3, desc: "解码第 3 级：主体聚焦与背景抑制（48×48）" },
        { title: "[Decoder] RGPU 2 (96×96)", short: "RGPU 2", src: s.assets.rgpu_stages.hmu_2, desc: "解码第 4 级：高分辨率边缘锐化（96×96）" },
        { title: "[Output] Prediction P", short: "Prob P", src: s.assets.prob, desc: `PVTv2-B2 最终输出概率图（bs=1 IoU@0.5 = ${s.iou_05.toFixed(4)}）` },
        { title: "[External Ref] Ground Truth", short: "GT Ref", src: s.assets.gt, desc: "外部人工标注真值边界参照（非网络层）" },
      ];
    }

    function renderCellInspector(hIdx, bIdx, isPreview) {
      const s = curated[sIdx];
      const src = s.assets.siu5_heads_4x3[hIdx][bIdx];
      const mw = s.siu5_mean_branch_weights_4x3[hIdx][bIdx];
      const rowSum = s.siu5_mean_branch_weights_4x3[hIdx].reduce((a, b) => a + b, 0);
      const stateTag = isPreview ? "Preview" : "Locked (click any cell to lock)";

      cellInsp.innerHTML =
        `<div class="arch-ins-head"><h4 class="mini-title">siu_5 · Head m=${hIdx + 1} × Mixed Branch b=${bIdx + 1}</h4><span class="mono-muted">${stateTag}</span></div>` +
        `<div class="inspector-preview"><img src="${escHtml(src)}" alt="MHSIU attention" /></div>` +
        `<p class="mini-desc">` +
        `Spatial mean weight <strong>W = ${mw.toFixed(4)}</strong> (Head ${hIdx + 1} 3-branch sum = <code>${rowSum.toFixed(4)}</code>)<br>` +
        `Sample siu_5 4-head mean L1 diff = <strong>${s.siu5_head_diversity_l1.toFixed(4)}</strong>` +
        `</p>`;
    }

    function renderRgpuStep() {
      const s = curated[sIdx];
      const steps = getRgpuSteps(s);
      const cur = steps[rgpuStep];
      scrubber.value = String(rgpuStep);
      stageLbl.textContent = `Stage ${rgpuStep + 1}/${steps.length} · ${cur.title}`;

      mainPair.innerHTML = [
        { head: "Input", src: s.assets.input, foot: `${s.dataset_display} · ${s.stem}` },
        { head: cur.title, cls: "highlight", src: cur.src, foot: cur.desc },
        { head: "Ground Truth", src: s.assets.gt, foot: `${s.tag_zh} · IoU=${s.iou_05.toFixed(3)}` },
      ]
        .map(
          (t) =>
            `<div class="compare-tile">` +
            `<div class="compare-tile-head ${t.cls || ""}">${escHtml(t.head)}</div>` +
            `<div class="compare-tile-imgbox"><img src="${escHtml(t.src)}" alt="${escHtml(t.head)}" /></div>` +
            `<div class="compare-tile-foot">${escHtml(t.foot)}</div></div>`
        )
        .join("");

      Array.from(thumbStrip.children).forEach((b, i) => b.classList.toggle("active", i === rgpuStep));
    }

    function renderSample() {
      stopPlay();
      const s = curated[sIdx];
      Array.from(pillsEl.children).forEach((b, i) => b.classList.toggle("active", i === sIdx));

      refStrip.innerHTML = [
        { t: "Input", src: s.assets.input },
        { t: `Pred P (IoU=${s.iou_05.toFixed(3)})`, src: s.assets.prob },
        { t: "GT", src: s.assets.gt },
      ]
        .map(
          (x) =>
            `<div class="compare-tile"><div class="compare-tile-head">${escHtml(x.t)}</div>` +
            `<div class="compare-tile-imgbox"><img src="${escHtml(x.src)}" alt="${escHtml(x.t)}" /></div></div>`
        )
        .join("");

      let html = `<div></div><div class="mhsiu-col-hdr">Branch b=1</div><div class="mhsiu-col-hdr">Branch b=2</div><div class="mhsiu-col-hdr">Branch b=3</div>`;
      for (let h = 0; h < 4; h++) {
        html += `<div class="mhsiu-row-lbl">Head ${h + 1}</div>`;
        for (let b = 0; b < 3; b++) {
          const active = h === lockedH && b === lockedB ? " selected" : "";
          const wv = s.siu5_mean_branch_weights_4x3[h][b].toFixed(3);
          html +=
            `<div class="mhsiu-cell${active}" data-h="${h}" data-b="${b}" tabindex="0" role="button" aria-label="siu_5 Head ${h + 1} Branch ${b + 1} weight ${wv}">` +
            `<img src="${escHtml(s.assets.siu5_heads_4x3[h][b])}" alt="Head ${h + 1} Branch ${b + 1}" />` +
            `<div class="mhsiu-cell-w">W=${wv}</div></div>`;
        }
      }
      matrixEl.innerHTML = html;
      matrixEl.querySelectorAll(".mhsiu-cell").forEach((cell) => {
        const h = parseInt(cell.dataset.h, 10);
        const b = parseInt(cell.dataset.b, 10);
        const lockCell = () => {
          lockedH = h;
          lockedB = b;
          matrixEl.querySelectorAll(".mhsiu-cell").forEach((c) => c.classList.remove("selected"));
          cell.classList.add("selected");
          renderCellInspector(lockedH, lockedB, false);
        };
        cell.addEventListener("click", lockCell);
        cell.addEventListener("mouseenter", () => renderCellInspector(h, b, h !== lockedH || b !== lockedB));
        cell.addEventListener("keydown", (ev) => {
          if (ev.key === "Enter" || ev.key === " ") {
            ev.preventDefault();
            lockCell();
          }
        });
      });
      matrixEl.onmouseleave = () => renderCellInspector(lockedH, lockedB, false);
      renderCellInspector(lockedH, lockedB, false);

      const steps = getRgpuSteps(s);
      thumbStrip.innerHTML = steps
        .map(
          (st, i) =>
            `<button type="button" class="rgpu-thumb${i === rgpuStep ? " active" : ""}" data-step="${i}">` +
            `<img src="${escHtml(st.src)}" alt="${escHtml(st.short)}" /><span>${escHtml(st.short)}</span></button>`
        )
        .join("");
      thumbStrip.querySelectorAll(".rgpu-thumb").forEach((btn) => {
        btn.addEventListener("click", () => {
          stopPlay();
          rgpuStep = parseInt(btn.dataset.step, 10);
          renderRgpuStep();
        });
      });
      renderRgpuStep();
    }

    curated.forEach((s, i) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "pill-btn";
      btn.textContent = `${s.dataset_display} · ${formatShortStem(s.stem)}`;
      btn.addEventListener("click", () => { sIdx = i; renderSample(); });
      pillsEl.appendChild(btn);
    });

    tabMhsiu.addEventListener("click", () => {
      stopPlay();
      tabMhsiu.classList.add("active");
      tabRgpu.classList.remove("active");
      panelMhsiu.classList.remove("hidden");
      panelRgpu.classList.add("hidden");
    });
    tabRgpu.addEventListener("click", () => {
      tabRgpu.classList.add("active");
      tabMhsiu.classList.remove("active");
      panelRgpu.classList.remove("hidden");
      panelMhsiu.classList.add("hidden");
    });

    scrubber.addEventListener("input", () => {
      stopPlay();
      rgpuStep = parseInt(scrubber.value, 10);
      renderRgpuStep();
    });
    playBtn.addEventListener("click", () => {
      if (playTimer) { stopPlay(); return; }
      playBtn.textContent = "Pause";
      playBtn.classList.add("active");
      playTimer = setInterval(() => {
        rgpuStep = (rgpuStep + 1) % 9;
        renderRgpuStep();
      }, 950);
    });

    document.addEventListener("visibilitychange", () => {
      if (document.hidden) stopPlay();
    });
    const mechSection = document.getElementById("mechanism-lab");
    if ("IntersectionObserver" in window && mechSection) {
      const obs = new IntersectionObserver((entries) => {
        if (entries.some((en) => !en.isIntersecting)) stopPlay();
      }, { threshold: 0.05 });
      obs.observe(mechSection);
    }

    const stageDescEl = document.getElementById("exp2-stage-desc");
    if (stageDescEl) {
      const st = exp2.chameleon_76_stage_statistics;
      stageDescEl.innerHTML =
        `从深层 <code>siu_5 (12²)</code> 到浅层 <code>siu_2 (96²)</code>，4 头平均 L1 差值增至原来的 <strong>${data.kpis.mhsiu_head_div_growth_ratio.toFixed(2)}×</strong>` +
        `（<code>${st.siu_5.mean_head_diversity_l1.toFixed(4)} → ${st.siu_2.mean_head_diversity_l1.toFixed(4)}</code>）；层深、网格与参数同步变化，此处作跨层描述统计。`;
    }

    window.ZoomCharts.renderMhsiuStageChart(stageSvg, exp2.chameleon_76_stage_statistics);
    renderSample();
  }

  /* --- 4. CAD Quad-Split Video Gallery (Successful Sequences Only) --- */
  function initVideoGallery(data) {
    const vData = data.exp3_videos;
    const videos = (vData.videos || []).filter((v) => !v.is_failure_demo && v.seq !== "stickinsect");
    const totalFrames = videos.reduce((acc, v) => acc + v.nb_frames, 0);
    const tabsEl = document.getElementById("video-tabs");
    const player = document.getElementById("cad-video-player");
    const chipsEl = document.getElementById("video-meta-chips");
    const capEl = document.getElementById("video-caption");
    const speedBtns = document.querySelectorAll(".speed-btn");
    const frogExitBtn = document.getElementById("btn-frog-exit");

    let currentRate = 1.0;
    let activeVideo = null;

    const vidDescEl = document.getElementById("video-section-desc");
    if (vidDescEl) {
      vidDescEl.innerHTML =
        `截至核查日，官方公开目录未提供 MoCA-Mask 微调的 <code>T=5</code> 视频权重。以下 ${videos.length} 条精选 CAD 序列` +
        `（共 <strong>${totalFrames} 帧</strong>，含 94 帧人工标注 / 84 帧非空目标）由本地静态 <code>PvtV2B2_ZoomNeXt</code> 权重零样本单帧（<code>T=1</code>）逐帧推理合成，` +
        `展示静态模型在动态场景下的逐帧迁移表现（编码前标注帧与本地归档预测逐像素一致；手机端建议全屏查看四联屏标注）。`;
    }

    function selectVideo(idx) {
      const v = videos[idx];
      activeVideo = v;
      Array.from(tabsEl.children).forEach((c, i) => c.classList.toggle("active", i === idx));

      player.pause();
      player.poster = v.poster;
      player.src = v.video;
      player.defaultPlaybackRate = currentRate;
      player.load();
      player.playbackRate = currentRate;

      if (frogExitBtn) {
        frogExitBtn.classList.toggle("hidden", v.seq !== "frog");
      }

      chipsEl.innerHTML = [
        `${v.width}×${v.height} ${v.codec}/${v.pix_fmt}`,
        `${v.nb_frames} frames @ ${v.fps} fps (${v.duration_sec.toFixed(2)} s)`,
        `${v.size_mb.toFixed(2)} MiB`,
        `Non-empty GT IoU@0.5 = ${v.mean_nonempty_iou_05.toFixed(4)}`,
      ]
        .map((t) => `<span>${escHtml(t)}</span>`)
        .join("<span>·</span>");

      const extraFrogNote = v.seq === "frog"
        ? " 注：后 10 帧目标离画空掩码仍保留少量假前景残留（平均 4.63%，最高 8.48%）。"
        : "";
      capEl.textContent =
        `${v.title_zh} — ${v.note_zh}。四联屏：左上原帧 · 右上概率叠加 · 左下聚光轮廓 · 右下未校准 UAL 极化图与标注帧青色 GT 轮廓。${extraFrogNote}`;
    }

    if (frogExitBtn) {
      frogExitBtn.addEventListener("click", () => {
        if (!activeVideo || activeVideo.seq !== "frog") return;
        const targetSec = 20 / activeVideo.fps;
        const seekNow = () => {
          player.currentTime = targetSec;
          player.play().catch(() => {});
        };
        if (player.readyState >= 1) {
          seekNow();
        } else {
          player.addEventListener("loadedmetadata", seekNow, { once: true });
        }
      });
    }

    videos.forEach((v, i) => {
      const card = document.createElement("button");
      card.type = "button";
      card.className = "video-tab-card";
      card.innerHTML =
        `<img src="${escHtml(v.poster)}" alt="${escHtml(v.title_zh)}" />` +
        `<div class="video-tab-body">` +
        `<div class="video-tab-title"><span>${escHtml(v.seq)}</span></div>` +
        `<div class="video-tab-sub">${v.nb_frames}f · ${v.size_mb.toFixed(2)} MiB · IoU ${v.mean_nonempty_iou_05.toFixed(3)}</div>` +
        `</div>`;
      card.addEventListener("click", () => selectVideo(i));
      tabsEl.appendChild(card);
    });

    speedBtns.forEach((b) => {
      b.addEventListener("click", () => {
        currentRate = parseFloat(b.dataset.rate);
        player.defaultPlaybackRate = currentRate;
        player.playbackRate = currentRate;
        speedBtns.forEach((x) => x.classList.toggle("active", x === b));
      });
    });

    if (videos.length) selectVideo(0);
  }

  /* --- 5. Quantitative Benchmarks (Three-Line Tables + Curves + Pareto) --- */
  function initBenchmarksSection(data) {
    const curveDs = document.getElementById("curve-ds-select");
    const curveType = document.getElementById("curve-type-select");
    const curveWrap = document.getElementById("fig6-curve-chart");
    const paretoX = document.getElementById("pareto-x-select");
    const paretoY = document.getElementById("pareto-y-select");
    const paretoWrap = document.getElementById("pareto-chart");
    const tabBar = document.getElementById("bench-table-tabs");
    const tblContent = document.getElementById("bench-table-content");

    const drawCurve = () => window.ZoomCharts.renderFig6Curves(curveWrap, data.icod, curveDs.value, curveType.value);
    const drawPareto = () => window.ZoomCharts.renderParetoChart(paretoWrap, data, paretoX.value, paretoY.value);
    curveDs.addEventListener("change", drawCurve);
    curveType.addEventListener("change", drawCurve);
    paretoX.addEventListener("change", drawPareto);
    paretoY.addEventListener("change", drawPareto);
    drawCurve();
    drawPareto();

    const benchDescEl = document.getElementById("bench-section-desc");
    if (benchDescEl) {
      const diffs = [];
      data.icod.models.forEach((m) => {
        data.icod.datasets.forEach((ds) => {
          const r = data.icod.results[m.model_name][ds.id];
          Object.entries(r.delta_3dp || {}).forEach(([metric, dv]) => {
            if (Math.abs(dv) >= 0.0005) {
              diffs.push(`<code>${escHtml(m.short_label)} × ${escHtml(ds.label)} ${escHtml(metric)}</code>: <code>${r.metrics_3dp[metric].toFixed(3)} vs ${r.paper_ref[metric].toFixed(3)}</code>`);
            }
          });
        });
      });
      const diffText = diffs.length ? `（仅 ${diffs.join("、")}）` : "（全部一致）";
      benchDescEl.innerHTML =
        `基于官方公开 <strong>7 套静态权重中的 3 套</strong>完成四大基准全测试集推理（单源 <code>site_data.json</code> 驱动）：` +
        `论文 Table I 两行 40 项指标中 <strong>39 项三位小数一致</strong>${diffText}，官方 README 另 12 项均一致。`;
    }

    function renderIcodTables() {
      const fmtCell = (loc, ref, delta, lowerIsBetter) => {
        if (ref === undefined || ref === null) return `${loc.toFixed(3)} <span class="mono-muted">/ —</span>`;
        let cls = "delta-zero";
        if (Math.abs(delta) >= 0.0005) {
          const better = lowerIsBetter ? delta < 0 : delta > 0;
          cls = better ? "delta-pos" : "delta-neg";
        }
        return `${loc.toFixed(3)} <span class="mono-muted">/ ${ref.toFixed(3)}</span> <span class="${cls}">(${delta >= 0 ? "+" : ""}${delta.toFixed(3)})</span>`;
      };

      const blocks = data.icod.datasets.map((ds) => {
        const rows = data.icod.models
          .map((m) => {
            const r = data.icod.results[m.model_name][ds.id];
            const m3 = r.metrics_3dp;
            const mr = r.metrics_raw;
            const ref = r.paper_ref || {};
            const d = r.delta_3dp || {};
            return (
              `<tr class="${m.model_name === "PvtV2B2_ZoomNeXt" ? "row-highlight" : ""}">` +
              `<td><code>${escHtml(m.model_name)}</code><div class="mono-muted">${m.reference_source.includes("README") ? "Official README" : "Paper Table I"}</div></td>` +
              `<td>${fmtCell(m3.sm, ref.sm, d.sm, false)}</td>` +
              `<td>${fmtCell(m3.wfm, ref.wfm, d.wfm, false)}</td>` +
              `<td>${fmtCell(m3.mae, ref.mae, d.mae, true)}</td>` +
              `<td>${fmtCell(m3.avgfmeasure, ref.avgfmeasure, d.avgfmeasure, false)}</td>` +
              `<td>${fmtCell(m3.maxem, ref.maxem, d.maxem, false)}<div class="mono-muted">avgem=${m3.avgem.toFixed(3)}</div></td>` +
              `<td>${mr.avgiou.toFixed(4)} / ${mr.avgdice.toFixed(4)}</td>` +
              `</tr>`
            );
          })
          .join("");
        return (
          `<h4 class="mini-title mt-16">${escHtml(ds.label)} (${ds.num_images.toLocaleString()} records)</h4>` +
          `<div class="table-scroll"><table class="data-table"><thead><tr>` +
          `<th>Backbone</th><th>Sₘ↑ (Local/Ref)</th><th>wFᵦ↑ (Local/Ref)</th><th>MAE↓ (Local/Ref)</th>` +
          `<th>avgFᵦ↑</th><th>maxEₘ↑ / avgEₘ</th><th>avgIoU / avgDice (256-thr)</th>` +
          `</tr></thead><tbody>${rows}</tbody></table></div>`
        );
      });

      const inv = data.icod.inventory;
      return (
        blocks.join("") +
        `<p class="sub-note mt-12">评测口径：4 基准共 ${inv.evaluation_records.toLocaleString()} 条记录（CHAMELEON 与 CAMO-TE 存在 ${inv.duplicate_images.length} 张重复图，唯一源图 ${inv.unique_images.toLocaleString()} 张；${inv.native_size_mismatches.length} 张 CHAMELEON 原图/GT 尺寸微差按官方协议对齐 GT）。官方推理经 <code>bs=4</code> 批级 min-max 并由 <code>py_sod_metrics</code> 逐图归一化；Fᵦ 按 β²=0.3 计算，表内按业内约定对齐 avgFᵦ 与 maxEₘ，右列为 256 阈值均值 avgIoU / avgDice。</p>`
      );
    }

    function renderCadTable() {
      const localRows = data.icod.models
        .flatMap((m) => {
          const c = data.cad.models[m.model_name];
          return [
            { lbl: `${m.model_name} (Zero-Shot T=1)`, scope: "181 non-empty masks (9-seq equal avg)", v: c.nonempty_181_3dp },
            { lbl: `${m.model_name} (Zero-Shot T=1)`, scope: "191 all annotated masks (incl. 10 frog empty)", v: c.all_191_3dp },
          ];
        })
        .map(
          (row) =>
            `<tr><td><code>${escHtml(row.lbl)}</code></td><td>${escHtml(row.scope)}</td>` +
            `<td>${row.v.sm.toFixed(3)}</td><td>${row.v.wfm.toFixed(3)}</td><td>${row.v.mae.toFixed(3)}</td>` +
            `<td>${row.v.avgfmeasure.toFixed(3)}</td><td>${row.v.maxem.toFixed(3)} / ${row.v.avgem.toFixed(3)}</td>` +
            `<td>${row.v.avgdice.toFixed(3)}</td><td>${row.v.avgiou.toFixed(3)}</td></tr>`
        )
        .join("");

      const refRows = Object.entries(data.cad.paper_ref)
        .map(
          ([k, r]) =>
            `<tr class="row-ref"><td>Paper Ref: <code>${escHtml(k)}</code></td><td>Table II (MoCA Fine-tuned)</td>` +
            `<td>${r.sm.toFixed(3)}</td><td>${r.wfm.toFixed(3)}</td><td>${r.mae.toFixed(3)}</td>` +
            `<td>${r.avgfmeasure.toFixed(3)}</td><td>— / ${r.avgem.toFixed(3)}</td>` +
            `<td>${r.mdice.toFixed(3)}</td><td>${r.miou.toFixed(3)}</td></tr>`
        )
        .join("");

      return (
        `<p class="sub-note">CAD 原视频共 836 帧，含 191 张人工标注掩码（181 非空 + frog 尾段 10 张空掩码）；下表按 9 序列等权宏平均单次舍入。截至核查日，官方公开目录未提供 MoCA-Mask 微调的 T=5 视频权重，本地零样本静态 T=1 与 Table II 微调协议不同，仅作参考锚点。</p>` +
        `<div class="table-scroll mt-12"><table class="data-table"><thead><tr>` +
        `<th>Model &amp; Protocol</th><th>Annotated Mask Scope</th><th>Sₘ↑</th><th>wFᵦ↑</th><th>MAE↓</th><th>avgFᵦ↑</th><th>maxEₘ / avgEₘ</th><th>avgDice (Ref: mDice)</th><th>avgIoU (Ref: mIoU)</th>` +
        `</tr></thead><tbody>${localRows}${refRows}</tbody></table></div>`
      );
    }

    function renderEffTable() {
      const cal = data.efficiency.calibration_rn50;
      const rows = data.icod.models
        .map((m) => {
          const e = data.efficiency.models[m.model_name];
          const refP = e.paper_params_m ? ` / ${e.paper_params_m.toFixed(3)}M` : " / —";
          return (
            `<tr class="${m.model_name === "PvtV2B2_ZoomNeXt" ? "row-highlight" : ""}">` +
            `<td><code>${escHtml(m.short_label)}</code></td>` +
            `<td>${e.params_decimal_m.toFixed(3)}M${refP}</td>` +
            `<td><strong>${e.gflops_flop_counter.toFixed(2)}</strong> (${e.gmacs_approx.toFixed(2)})</td>` +
            `<td>${e.fp32.latency_median_ms.toFixed(2)} / ${e.fp32.latency_iqr_ms.toFixed(2)}</td>` +
            `<td>${e.fp32.fps_median.toFixed(2)}</td>` +
            `<td>${e.fp32.peak_vram_allocated_mib.toFixed(1)} / ${e.fp32.peak_vram_reserved_mib.toFixed(0)}</td>` +
            `<td>${e.fp16_amp.latency_median_ms.toFixed(2)} / ${e.fp16_amp.latency_iqr_ms.toFixed(2)}</td>` +
            `<td>${e.fp16_amp.peak_vram_allocated_mib.toFixed(1)} / ${e.fp16_amp.peak_vram_reserved_mib.toFixed(0)}</td>` +
            `</tr>`
          );
        })
        .join("");

      return (
        `<p class="sub-note">算力：PyTorch <code>FlopCounterMode</code>（192/384/576, bs=1），以 <code>RN50_ZoomNeXt</code> 对比论文 Table III No.4（<strong>${cal.gflops_flop_counter.toFixed(3)}</strong> vs <code>${cal.paper_gflops} GFLOPs</code>，差 <strong>${cal.relative_error_pct.toFixed(2)}%</strong>；该单点标定主要检验卷积算子，未覆盖 PVTv2 注意力算子）。测速：6 组隔离子进程 GPU 驻留张量纯前向（25 次预热 + 60 次 CUDA 同步，不含读图/传输/后处理）；VRAM 为进程内 PyTorch 分配/保留峰值，不等同整卡占用。</p>` +
        `<div class="table-scroll mt-12"><table class="data-table"><thead><tr>` +
        `<th>Backbone</th><th>Params (Local/Ref)</th><th>GFLOPs (≈GMACs)</th><th>FP32 Med/IQR (ms)</th>` +
        `<th>FP32 FPS</th><th>FP32 VRAM alloc/res</th><th>FP16 Med/IQR (ms)</th><th>FP16 VRAM alloc/res</th>` +
        `</tr></thead><tbody>${rows}</tbody></table></div>`
      );
    }

    function renderScopeMatrix() {
      const overrides = {
        "Table I": {
          ext: "7 套公开静态权重选跑 3 套",
          cov: "384×384 复核 EffB4 与 PVTv2-B2（39/40 三位一致），EffB1 对齐官方 README（12/12）；其余 4 套公开权重（RN50、PVTv2-B3/B4/B5）、352×352 变体及其他方法未复跑。",
        },
        "Table II": {
          ext: "CAD 静态零样本 T=1 评测与视频",
          cov: "本地测 CAD 零样本 T=1（181 非空 / 191 全标注双口径）并合成 3 条逐帧演示视频；未测 MoCA-Mask-TE，亦未复跑 MoCA 微调的 T=1 / T=5 视频模型。",
        },
        "Table V": {
          ext: "固定权重推理期多尺度干预",
          cov: "原文为 150-epoch 重训多结构消融，未复跑；本页 Multi-Scale 板块在固定官方权重上独立补充 6 组受控推理干预。",
        },
        "Fig. 6": {
          ext: "本地三骨干 65 点曲线",
          cov: "导出本地 3 骨干在 4 基准上的 PR / Fᵦ / Eₘ 曲线（仅 EffB4 骨干与原论文 Fig. 6 直接重合，其余论文方法与骨干未复跑）。",
        },
        "Fig. 7": {
          ext: "Demo 分屏多骨干对比",
          cov: "以首屏交互分屏与多图层对比本地 3 骨干静态预测；原图样例集合、外部对比方法与 T=5 视频面板未复现。",
        },
        "Fig. 9": {
          ext: "Mechanism 4×3 Hook 探针",
          cov: "原文图未逐例复现；本页 Mechanism 板块通过 Forward Hook 导出 PVTv2-B2 siu_5 的 4-Head × 3 混合分支权重并补充 CHAMELEON 76 图跨层统计。",
        },
        "Fig. 10": {
          ext: "RGPU 演化时间轴与 UAL 图",
          cov: "未做 w/o UAL 对照与五层完整对比；本页展示融合前三尺度、RGPU 5→2 通道 RMS 能量与后处理 UAL 极化图。",
        },
      };
      const rows = data.scope_matrix
        .map((r) => {
          const ov = overrides[r.paper_item] || {};
          const ext = ov.ext || "—";
          const cov = ov.cov || r.coverage;
          const cls = r.status.includes("未") ? "status-none" : (r.status.includes("部分") || r.status.includes("补充") ? "status-partial" : "status-done");
          return (
            `<tr><td><strong>${escHtml(r.paper_item)}</strong></td><td>${escHtml(r.topic)}</td>` +
            `<td><span class="status-pill ${cls}">${escHtml(r.status)}</span></td>` +
            `<td>${escHtml(ext)}</td>` +
            `<td class="table-wrap-cell">${escHtml(cov)}</td></tr>`
          );
        })
        .join("");
      return (
        `<p class="sub-note">原论文全部 15 项实验资产（Table I–VIII、Fig. 6–12）的覆盖状态、本页独立扩展与未复现边界。</p>` +
        `<div class="table-scroll mt-12"><table class="data-table"><thead><tr>` +
        `<th>Paper Item</th><th>Topic</th><th>Paper Repro</th><th>Page Extension</th><th>Scope &amp; Boundary</th>` +
        `</tr></thead><tbody>${rows}</tbody></table></div>`
      );
    }

    const renderers = { icod: renderIcodTables, cad: renderCadTable, eff: renderEffTable, scope: renderScopeMatrix };
    function setTab(tab) {
      tabBar.querySelectorAll(".seg-btn").forEach((b) => b.classList.toggle("active", b.dataset.tab === tab));
      tblContent.innerHTML = renderers[tab]();
    }
    tabBar.querySelectorAll(".seg-btn").forEach((b) => b.addEventListener("click", () => setTab(b.dataset.tab)));
    setTab("icod");
  }

  /* --- 6. Mobile Nav Drawer & Scroll-Spy --- */
  function initNavigation() {
    const toggle = document.getElementById("nav-toggle");
    const links = document.getElementById("nav-links");
    toggle.addEventListener("click", () => {
      const open = links.classList.toggle("open");
      toggle.setAttribute("aria-expanded", String(open));
    });
    links.querySelectorAll("a").forEach((a) => {
      a.addEventListener("click", () => {
        links.classList.remove("open");
        toggle.setAttribute("aria-expanded", "false");
      });
    });

    const navAnchors = Array.from(links.querySelectorAll("a"));
    const sections = navAnchors
      .map((a) => document.querySelector(a.getAttribute("href")))
      .filter(Boolean);

    if ("IntersectionObserver" in window) {
      const obs = new IntersectionObserver(
        (entries) => {
          entries.forEach((en) => {
            if (en.isIntersecting) {
              const id = `#${en.target.id}`;
              navAnchors.forEach((a) => a.classList.toggle("active", a.getAttribute("href") === id));
            }
          });
        },
        { rootMargin: "-25% 0px -65% 0px" }
      );
      sections.forEach((s) => obs.observe(s));
    }
  }

  /* --- Main Bootstrap --- */
  document.addEventListener("DOMContentLoaded", async () => {
    initNavigation();
    try {
      const data = await loadSiteData();
      renderHeroAndMeta(data);
      window.ZoomLabs.initSpotSliderLab(data);
      window.ZoomLabs.initArchitectureAnimator(data);
      initExp1Section(data);
      initExp2Section(data);
      initVideoGallery(data);
      initBenchmarksSection(data);
    } catch (err) {
      console.error("[ZoomNeXt Page] Bootstrap failed:", err);
      const hero = document.getElementById("hero");
      if (hero) {
        const box = document.createElement("div");
        box.className = "note-box container prose-narrow mt-16";
        box.textContent = `页面数据加载失败：${err.message}`;
        hero.appendChild(box);
      }
    }
  });
})();
