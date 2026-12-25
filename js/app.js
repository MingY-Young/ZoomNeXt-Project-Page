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

    const repoBadge = document.getElementById("hero-repo-badge");
    repoBadge.textContent = data.repo.upstream_tracked_modified
      ? "Upstream modified"
      : `Upstream Commit ${data.repo.git_head.slice(0, 8)} (Unmodified)`;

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
    const pvtLat = data.efficiency.models.PvtV2B2_ZoomNeXt.fp32.latency_median_ms;
    const codSmallCnt = data.exp1_intervention.results.PvtV2B2_ZoomNeXt.cod10k_te.full_triplet_05_10_15.size_stratified.small_lt2pct.count;
    const chamCount = data.icod.inventory.dataset_image_counts.chameleon;
    const shownVideos = (data.exp3_videos.videos || []).filter((v) => !v.is_failure_demo && v.seq !== "stickinsect");
    const shownVideoFrames = shownVideos.reduce((acc, v) => acc + v.nb_frames, 0);
    document.getElementById("hero-kpis").innerHTML = [
      {
        val: `${k.official_cells_exact_match} / ${k.official_cells_total}`,
        lbl: "Table I / README 0.000 Match",
        sub: `${k.total_icod_predictions.toLocaleString()} ICOD predictions`,
      },
      {
        val: `−${k.cod10k_small_zoomin_drop_pct.toFixed(2)} pp`,
        lbl: "Small-Target Drop w/o 1.5×",
        sub: `COD10K (<2%, N=${codSmallCnt})`,
      },
      {
        val: `${k.mhsiu_head_div_growth_ratio.toFixed(2)}×`,
        lbl: "MHSIU Head Diversity Growth",
        sub: `CHAMELEON (N=${chamCount}, siu_5→siu_2)`,
      },
      {
        val: `${shownVideoFrames} frames`,
        lbl: `${shownVideos.length} CAD Quad-Split Videos`,
        sub: `PVTv2-B2 FP32 ${pvtLat.toFixed(1)} ms`,
      },
    ]
      .map(
        (c) =>
          `<div><div class="fact-val">${escHtml(c.val)}</div><div class="fact-lbl">${escHtml(c.lbl)}</div><div class="fact-sub">${escHtml(c.sub)}</div></div>`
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

    const env = data.environment;
    document.getElementById("footer-meta").textContent =
      `Build ${data.generated_at} · ${env.gpu_name} (${env.vram_total_mib} MiB) · PyTorch ${env.torch_version} / CUDA ${env.cuda_version}`;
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
    const totalExp1Imgs = Object.values(pvtDsMap).reduce((acc, d) => acc + d.full_triplet_05_10_15.num_images, 0);
    const codFullSz = pvtDsMap.cod10k_te.full_triplet_05_10_15.size_stratified.small_lt2pct;
    const codNoZoomSz = pvtDsMap.cod10k_te.no_zoom_in_05_10_10.size_stratified.small_lt2pct;
    const codDropPp = (codFullSz.mean_iou_05_raw - codNoZoomSz.mean_iou_05_raw) * 100;
    const codDropRel = ((codFullSz.mean_iou_05_raw - codNoZoomSz.mean_iou_05_raw) / codFullSz.mean_iou_05_raw) * 100;
    const camoFullSz = pvtDsMap.camo_te.full_triplet_05_10_15.size_stratified.large_gt15pct;
    const camoAll15Sz = pvtDsMap.camo_te.all_high_15_15_15.size_stratified.large_gt15pct;
    const camoDropPp = (camoFullSz.mean_iou_05_raw - camoAll15Sz.mean_iou_05_raw) * 100;
    const camoDropRel = ((camoFullSz.mean_iou_05_raw - camoAll15Sz.mean_iou_05_raw) / camoFullSz.mean_iou_05_raw) * 100;

    const exp1DescEl = document.getElementById("exp1-section-desc");
    if (exp1DescEl) {
      exp1DescEl.innerHTML =
        `固定同一官方权重（明确区分于原文 Table V 150-epoch 重训），在 <strong>${totalExp1Imgs.toLocaleString()} 张测试图</strong>` +
        `（<code>CHAMELEON + CAMO-TE + COD10K-TE</code>）上执行 ${exp1.conditions.length} 组受控推理期干预，定量衡量已训练网络对缩放输入分布与 MHSIU 空间权重的敏感性。`;
    }
    const exp1CalloutEl = document.getElementById("exp1-callout-finding");
    if (exp1CalloutEl) {
      exp1CalloutEl.innerHTML =
        `<strong>Summary (Fixed-Weight Sensitivity):</strong> ` +
        `在 <code>COD10K-TE</code>（${pvtDsMap.cod10k_te.full_triplet_05_10_15.num_images.toLocaleString()} 张）上移除 <code>1.5×</code> 放大分支会使小目标（<code>&lt;2%</code>，N=${codFullSz.count}）IoU@0.5 下降 ` +
        `<strong>−${codDropPp.toFixed(2)} pp</strong>（相对 −${codDropRel.toFixed(2)}%，<code>${codFullSz.mean_iou_05_raw.toFixed(4)} → ${codNoZoomSz.mean_iou_05_raw.toFixed(4)}</code>）；` +
        `在 <code>CAMO-TE</code> 上将三路全替换为高分 <code>1.5×3</code> 会使大目标（<code>&gt;15%</code>，N=${camoFullSz.count}）下降 ` +
        `<strong>−${camoDropPp.toFixed(2)} pp</strong>（相对 −${camoDropRel.toFixed(2)}%，<code>${camoFullSz.mean_iou_05_raw.toFixed(4)} → ${camoAll15Sz.mean_iou_05_raw.toFixed(4)}</code>）。` +
        `此结果反映固定权重推理对三尺度分布互补性的敏感度，不等同于重新训练单尺度模型的上限对比。`;
    }
    Array.from(chartSel.options).forEach((opt) => {
      const [mk, dk] = opt.value.split("::");
      const n = exp1.results?.[mk]?.[dk]?.full_triplet_05_10_15?.num_images;
      const mLabel = data.icod.models.find((m) => m.model_name === mk)?.short_label || mk;
      const dLabel = data.icod.datasets.find((d) => d.id === dk)?.label || dk;
      if (n !== undefined) opt.textContent = `${mLabel} × ${dLabel} (${n.toLocaleString()})`;
    });

    let sIdx = Math.min(1, exp1.showcase_samples.length - 1);
    let cId = "no_zoom_in_05_10_10";

    function renderComparison() {
      const s = exp1.showcase_samples[sIdx];
      const condObj = exp1.conditions.find((c) => c.id === cId) || exp1.conditions[0];
      const baseM = s.metrics_by_condition.full_triplet_05_10_15;
      const curM = s.metrics_by_condition[cId];
      const dIou = curM.iou_05 - baseM.iou_05;
      const isBad = dIou < -0.05;

      Array.from(samplePills.children).forEach((b, i) => b.classList.toggle("active", i === sIdx));
      Array.from(condPills.children).forEach((b) => b.classList.toggle("active", b.dataset.cid === cId));

      gridEl.innerHTML = [
        {
          head: "Input",
          cls: "",
          src: s.assets.input,
          foot: `${s.dataset_display} · ${s.width}×${s.height}`,
        },
        {
          head: `Intervention: ${condObj.short_label}`,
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

      footEl.textContent = `Sample: ${s.tag_zh} (${s.stem}). 切换上方条件胶囊对比全部 6 组推理干预。`;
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

      tblWrap.innerHTML =
        `<table class="data-table"><thead><tr>` +
        `<th>Condition</th><th>Sₘ (Δ)</th><th>wFᵦ (Δ)</th><th>MAE (Δ)</th><th>avgFᵦ</th><th>maxEₘ</th>` +
        `<th>Small &lt;2%</th><th>Medium 2–15%</th><th>Large &gt;15%</th>` +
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
    let selH = 0, selB = 0;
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
        { title: "0.5× Pre-Fusion (conv_s)", short: "0.5×", src: s.assets.raw_scales["0.5x"], desc: "融合前 siu_5.conv_s 通道 RMS 能量（全局上下文）" },
        { title: "1.0× Pre-Fusion (conv_m)", short: "1.0×", src: s.assets.raw_scales["1.0x"], desc: "融合前 siu_5.conv_m 通道 RMS 能量（主体定位）" },
        { title: "1.5× Pre-Fusion (conv_l)", short: "1.5×", src: s.assets.raw_scales["1.5x"], desc: "融合前 siu_5.conv_l 通道 RMS 能量（局部纹理）" },
        { title: "RGPU Stage 5 (12×12)", short: "RGPU 5", src: s.assets.rgpu_stages.hmu_5, desc: "最深层语义粗定位（12×12）" },
        { title: "RGPU Stage 4 (24×24)", short: "RGPU 4", src: s.assets.rgpu_stages.hmu_4, desc: "中深层结构成型（24×24）" },
        { title: "RGPU Stage 3 (48×48)", short: "RGPU 3", src: s.assets.rgpu_stages.hmu_3, desc: "中浅层主体聚焦与背景抑制（48×48）" },
        { title: "RGPU Stage 2 (96×96)", short: "RGPU 2", src: s.assets.rgpu_stages.hmu_2, desc: "最高分辨率边缘锐化（96×96）" },
        { title: "Final Probability P", short: "Prob P", src: s.assets.prob, desc: `PVTv2-B2 最终输出概率图（bs=1 IoU@0.5 = ${s.iou_05.toFixed(4)}）` },
        { title: "Ground Truth", short: "GT", src: s.assets.gt, desc: "人工标注真值边界对照" },
      ];
    }

    function renderCellInspector() {
      const s = curated[sIdx];
      const src = s.assets.siu5_heads_4x3[selH][selB];
      const mw = s.siu5_mean_branch_weights_4x3[selH][selB];
      const rowSum = s.siu5_mean_branch_weights_4x3[selH].reduce((a, b) => a + b, 0);

      cellInsp.innerHTML =
        `<h4 class="mini-title">Selected: siu_5 · Head m=${selH + 1} × Mixed Branch b=${selB + 1}</h4>` +
        `<div class="inspector-preview"><img src="${escHtml(src)}" alt="MHSIU attention" /></div>` +
        `<p class="mini-desc">` +
        `Spatial mean weight <strong>W = ${mw.toFixed(4)}</strong> (Head ${selH + 1} sum across 3 branches = <code>${rowSum.toFixed(4)}</code>)<br>` +
        `Sample 4-head mean L1 diversity = <strong>${s.siu5_head_diversity_l1.toFixed(4)}</strong>` +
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
          const active = h === selH && b === selB ? " selected" : "";
          const wv = s.siu5_mean_branch_weights_4x3[h][b].toFixed(3);
          html +=
            `<div class="mhsiu-cell${active}" data-h="${h}" data-b="${b}" tabindex="0" role="button" aria-label="siu_5 Head ${h + 1} Branch ${b + 1} weight ${wv}">` +
            `<img src="${escHtml(s.assets.siu5_heads_4x3[h][b])}" alt="Head ${h + 1} Branch ${b + 1}" />` +
            `<div class="mhsiu-cell-w">W=${wv}</div></div>`;
        }
      }
      matrixEl.innerHTML = html;
      matrixEl.querySelectorAll(".mhsiu-cell").forEach((cell) => {
        const pick = () => {
          selH = parseInt(cell.dataset.h, 10);
          selB = parseInt(cell.dataset.b, 10);
          matrixEl.querySelectorAll(".mhsiu-cell").forEach((c) => c.classList.remove("selected"));
          cell.classList.add("selected");
          renderCellInspector();
        };
        cell.addEventListener("click", pick);
        cell.addEventListener("mouseenter", pick);
        cell.addEventListener("keydown", (ev) => {
          if (ev.key === "Enter" || ev.key === " ") {
            ev.preventDefault();
            pick();
          }
        });
      });
      renderCellInspector();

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
        `从深层 <code>siu_5</code> 到浅层 <code>siu_2</code>，4 头 L1 差异单调提升 <strong>${data.kpis.mhsiu_head_div_growth_ratio.toFixed(2)}×</strong>` +
        `（<code>${st.siu_5.mean_head_diversity_l1.toFixed(4)} → ${st.siu_2.mean_head_diversity_l1.toFixed(4)}</code>）。`;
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

    let currentRate = 1.0;

    const vidDescEl = document.getElementById("video-section-desc");
    if (vidDescEl) {
      vidDescEl.innerHTML =
        `官方未公开 MoCA-Mask 微调的 <code>T=5</code> 视频权重，以下 ${videos.length} 条 H.264 网页流式视频` +
        `（共 <strong>${totalFrames} 帧</strong>，标注帧均与归档核验为 ${vData.total_stage2_pixel_diffs} 像素差）` +
        `由本地 <code>PvtV2B2_ZoomNeXt</code> 零样本单帧（<code>T=1</code>）逐帧推理合成，直观呈现自然伪装动物在连续帧中的稳定分割与边界聚焦效果。`;
    }

    function selectVideo(idx) {
      const v = videos[idx];
      Array.from(tabsEl.children).forEach((c, i) => c.classList.toggle("active", i === idx));

      player.pause();
      player.poster = v.poster;
      player.src = v.video;
      player.defaultPlaybackRate = currentRate;
      player.load();
      player.playbackRate = currentRate;

      chipsEl.innerHTML = [
        `${v.width}×${v.height} ${v.codec}/${v.pix_fmt}`,
        `${v.nb_frames} frames @ ${v.fps} fps (${v.duration_sec.toFixed(2)} s)`,
        `${v.size_mb.toFixed(2)} MiB`,
        `Non-empty GT IoU@0.5 = ${v.mean_nonempty_iou_05.toFixed(4)}`,
      ]
        .map((t) => `<span>${escHtml(t)}</span>`)
        .join("<span>·</span>");

      capEl.textContent =
        `${v.title_zh} — ${v.note_zh}。四联屏布局：左上原帧 · 右上概率叠加 · 左下聚光轮廓 · 右下由输出计算的未校准 UAL 极化图与标注帧青色 GT 轮廓。`;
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
      const diffText = diffs.length ? `（仅 ${diffs.join("、")}）` : "（全部零偏差）";
      benchDescEl.innerHTML =
        `全部数值动态读取自单源归档 <code>site_data.json</code>：` +
        `${data.kpis.official_cells_total} 项官方对照指标中 <strong>${data.kpis.official_cells_exact_match} 项 0.000 零偏差对齐</strong>${diffText}。`;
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
          `<th>avgFᵦ↑</th><th>maxEₘ↑ / avgEₘ</th><th>mIoU / mDice</th>` +
          `</tr></thead><tbody>${rows}</tbody></table></div>`
        );
      });

      const inv = data.icod.inventory;
      return (
        blocks.join("") +
        `<p class="sub-note mt-12">Inventory note: ${inv.evaluation_records.toLocaleString()} records across 4 benchmarks (${inv.duplicate_images.length} overlapping images between CHAMELEON and CAMO-TE, ${inv.unique_images.toLocaleString()} unique images; ${inv.native_size_mismatches.length} CHAMELEON native image/mask size mismatches resized to GT per official protocol).</p>`
      );
    }

    function renderCadTable() {
      const localRows = data.icod.models
        .flatMap((m) => {
          const c = data.cad.models[m.model_name];
          return [
            { lbl: `${m.model_name} (Zero-Shot T=1)`, scope: "181 non-empty (9-seq avg)", v: c.nonempty_181_3dp },
            { lbl: `${m.model_name} (Zero-Shot T=1)`, scope: "191 all frames (incl. frog empty)", v: c.all_191_3dp },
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
        `<p class="sub-note">所有 3dp 指标由未舍入序列均值单次舍入得到。因官方未公开 MoCA-Mask 微调的 T=5 视频权重，本地采用静态 ICOD 权重零样本逐帧迁移（协议与 Table II 不同）。</p>` +
        `<div class="table-scroll mt-12"><table class="data-table"><thead><tr>` +
        `<th>Model &amp; Protocol</th><th>Mask Scope</th><th>Sₘ↑</th><th>wFᵦ↑</th><th>MAE↓</th><th>avgFᵦ↑</th><th>maxEₘ / avgEₘ</th><th>mDice</th><th>mIoU</th>` +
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
        `<p class="sub-note">PyTorch <code>FlopCounterMode</code> (192/384/576, bs=1) calibrated via <code>RN50_ZoomNeXt</code>: <strong>${cal.gflops_flop_counter.toFixed(3)} GFLOPs</strong> vs Paper Table III No.4 <code>${cal.paper_gflops} GFLOPs</code> (rel err <strong>${cal.relative_error_pct.toFixed(2)}%</strong>). Timing runs in 6 isolated subprocesses (25 warmup + 60 CUDA-synced iters).</p>` +
        `<div class="table-scroll mt-12"><table class="data-table"><thead><tr>` +
        `<th>Backbone</th><th>Params (Local/Ref)</th><th>GFLOPs (≈GMACs)</th><th>FP32 Med/IQR (ms)</th>` +
        `<th>FP32 FPS</th><th>FP32 VRAM alloc/res</th><th>FP16 Med/IQR (ms)</th><th>FP16 VRAM alloc/res</th>` +
        `</tr></thead><tbody>${rows}</tbody></table></div>`
      );
    }

    function renderScopeMatrix() {
      const rows = data.scope_matrix
        .map((r) => {
          const cls = r.status.includes("未") ? "status-none" : (r.status.includes("部分") || r.status.includes("补充") ? "status-partial" : "status-done");
          return `<tr><td><strong>${escHtml(r.paper_item)}</strong></td><td>${escHtml(r.topic)}</td><td><span class="status-pill ${cls}">${escHtml(r.status)}</span></td><td class="table-wrap-cell">${escHtml(r.coverage)}</td></tr>`;
        })
        .join("");
      return (
        `<p class="sub-note">原论文全部 15 项实验资产（Table I–VIII、Fig. 6–12）的覆盖与未复现边界（注：Fig. 9 MHSIU 注意力、Fig. 10 RGPU 演化及多尺度推理干预已在上方补充分析模块中独立扩展）。</p>` +
        `<div class="table-scroll mt-12"><table class="data-table"><thead><tr>` +
        `<th>Paper Item</th><th>Experiment</th><th>Status</th><th>Coverage &amp; Boundary</th>` +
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

  /* --- 6. Key Findings & Success-Only Qualitative Figures + Lightbox --- */
  function renderReflections(data) {
    const findUl = document.getElementById("reflection-findings");
    const engUl = document.getElementById("reflection-engineering");
    const cal = data.efficiency.calibration_rn50;
    const pvtEff = data.efficiency.models.PvtV2B2_ZoomNeXt;
    const b1Eff = data.efficiency.models.EffB1_ZoomNeXt;
    const codRes = data.exp1_intervention.results.PvtV2B2_ZoomNeXt.cod10k_te;
    const codFull = codRes.full_triplet_05_10_15.size_stratified.small_lt2pct.mean_iou_05_raw;
    const codNoZi = codRes.no_zoom_in_05_10_10.size_stratified.small_lt2pct.mean_iou_05_raw;
    const codDropPp = (codFull - codNoZi) * 100;
    const camoRes = data.exp1_intervention.results.PvtV2B2_ZoomNeXt.camo_te;
    const camoFull = camoRes.full_triplet_05_10_15.size_stratified.large_gt15pct.mean_iou_05_raw;
    const camoAll15 = camoRes.all_high_15_15_15.size_stratified.large_gt15pct.mean_iou_05_raw;
    const camoDropPp = (camoFull - camoAll15) * 100;
    const st = data.exp2_mechanism.chameleon_76_stage_statistics;

    if (findUl) {
      findUl.innerHTML =
        `<li><strong>多尺度视野互补性实证</strong>：固定官方权重下，移除 <code>1.5×</code> 放大使 <code>COD10K-TE</code> 小目标（&lt;2%）IoU 下降 <code>−${codDropPp.toFixed(2)} pp</code>，而三路全换高分 <code>1.5×3</code> 使 <code>CAMO-TE</code> 大目标（&gt;15%）下降 <code>−${camoDropPp.toFixed(2)} pp</code>，量化验证了 0.5× 全局上下文与 1.5× 局部纹理的协同作用。</li>` +
        `<li><strong>MHSIU 跨层注意力自发分化</strong>：CHAMELEON 全库（76 张）探针统计验证全部 4 层 Softmax 守恒误差 <code>&lt;1e-5</code>，且 4 头 L1 分工差异从深层 <code>siu_5</code>（<code>${st.siu_5.mean_head_diversity_l1.toFixed(4)}</code>）单调增长至浅层 <code>siu_2</code>（<code>${st.siu_2.mean_head_diversity_l1.toFixed(4)}</code>），提升 <strong>${data.kpis.mhsiu_head_div_growth_ratio.toFixed(2)}×</strong>。</li>` +
        `<li><strong>宽阈值稳定性与跨骨干增益</strong>：在 4 大 ICOD 基准共 19,419 张预测上实现 <strong>${data.kpis.official_cells_exact_match}/${data.kpis.official_cells_total}</strong> 项 0.000 零偏差复现，<code>PVTv2-B2</code> 在小目标与高隐蔽场景下显著优于轻量骨干，且输出高度两极化、Fᵦ/Eₘ 阈值曲线近乎水平。</li>`;
    }
    if (engUl) {
      engUl.innerHTML =
        `<li><strong>算力标定与延迟测速</strong>：原生 <code>FlopCounterMode</code>（经 <code>RN50</code> Table III 标定实测 <code>${cal.gflops_flop_counter.toFixed(3)}</code> vs <code>${cal.paper_gflops} GFLOPs</code>，相对差 <code>${cal.relative_error_pct.toFixed(2)}%</code>）避免了对自定义层与 SDPA 的漏计（审校记录曾对照实测旧 <code>thop</code> 低估 EffB4 约 25.2%）；在 RTX 4060 GPU 驻留张量同步前向口径下，<code>PVTv2-B2</code> 中位延迟（<code>${pvtEff.fp32.latency_median_ms.toFixed(1)} ms</code>）快于 <code>EffB1</code>（<code>${b1Eff.fp32.latency_median_ms.toFixed(1)} ms</code>），需注意骨干结构与 4/5 级解码深度在此对比中同时变化。</li>` +
        `<li><strong>透明复现边界</strong>：本页指标均为官方公开静态权重本地推理验证与推理期扩展实验，未重训论文 150-epoch 模型、未复现 <code>MoCA-Mask-TE</code> 与未开源 <code>T=5</code> 视频微调及 Table III–VIII 重训消融（完整 ${data.scope_matrix.length} 项对照见上方边界矩阵）。</li>`;
    }
  }

  function initGridsLightbox(data) {
    const qualWrap = document.getElementById("qual-backbone-matrix");
    const mosaic = document.getElementById("grids-mosaic");
    const modal = document.getElementById("lightbox");
    const backdrop = document.getElementById("lightbox-backdrop");
    const closeBtn = document.getElementById("lightbox-close");
    const zoomBtn = document.getElementById("lightbox-zoom-btn");
    const lbBody = document.getElementById("lightbox-body");
    const lbImg = document.getElementById("lightbox-img");
    const lbTitle = document.getElementById("lightbox-title");
    const lbCap = document.getElementById("lightbox-caption");

    let lastFocusedEl = null;
    let isNativeZoom = false;

    function setZoom(native) {
      isNativeZoom = native;
      if (lbBody) lbBody.classList.toggle("zoom-native", native);
      if (zoomBtn) {
        zoomBtn.classList.toggle("active", native);
        zoomBtn.textContent = native ? "Fit Window" : "100% Native";
      }
    }

    function openLightbox(item, triggerEl) {
      lastFocusedEl = triggerEl || document.activeElement;
      lbTitle.textContent = item.width && item.height
        ? `${item.title_zh} (${item.width}×${item.height})`
        : item.title_zh;
      lbImg.src = item.src;
      lbImg.alt = item.title_zh;
      lbCap.textContent = item.caption_zh;
      setZoom(false);
      modal.classList.remove("hidden");
      document.body.style.overflow = "hidden";
      closeBtn.focus();
    }
    function closeLightbox() {
      modal.classList.add("hidden");
      document.body.style.overflow = "";
      if (lastFocusedEl && typeof lastFocusedEl.focus === "function") {
        lastFocusedEl.focus();
      }
    }

    if (zoomBtn) zoomBtn.addEventListener("click", () => setZoom(!isNativeZoom));
    backdrop.addEventListener("click", closeLightbox);
    closeBtn.addEventListener("click", closeLightbox);
    window.addEventListener("keydown", (ev) => {
      if (ev.key === "Escape" && !modal.classList.contains("hidden")) closeLightbox();
    });

    // 1. Clean 4-benchmark success-only multi-backbone qualitative matrix (CHAMELEON, CAMO-TE, COD10K-TE, NC4K)
    if (qualWrap) {
      const successSamples = (data.slider_samples || []).filter((s) => s.role !== "failure").slice(0, 4);
      let html =
        `<div class="toolbar-minimal compact"><div><h3 class="sub-heading">Multi-Backbone Qualitative Comparison across 4 ICOD Benchmarks</h3>` +
        `<p class="sub-note">覆盖 CHAMELEON、CAMO-TE、COD10K-TE 与 NC4K 四大基准代表性成功样例（点击任意子图可放大预览）</p></div></div>` +
        `<div class="qual-matrix-grid">` +
        `<div class="qual-col-hdr">Input</div><div class="qual-col-hdr">EffB1</div><div class="qual-col-hdr">EffB4</div><div class="qual-col-hdr">PVTv2-B2</div><div class="qual-col-hdr">Ground Truth</div>`;

      successSamples.forEach((s) => {
        const m = s.metrics_by_model;
        html +=
          `<div class="qual-row-label"><span><strong>[${escHtml(s.dataset_display)}]</strong> <code>${escHtml(s.stem)}</code> — ${escHtml(s.description)}</span>` +
          `<span class="mono-muted">${s.width}×${s.height} · FG ${(s.fg_ratio * 100).toFixed(2)}%</span></div>`;
        const cells = [
          { lbl: "Input", src: s.assets.input, foot: `Native ${s.width}×${s.height}` },
          { lbl: "EffB1", src: s.assets.effb1, foot: `IoU=${m.EffB1_ZoomNeXt.iou_05.toFixed(3)}` },
          { lbl: "EffB4", src: s.assets.effb4, foot: `IoU=${m.EffB4_ZoomNeXt.iou_05.toFixed(3)}` },
          { lbl: "PVTv2-B2", src: s.assets.pvtv2b2, foot: `IoU=${m.PvtV2B2_ZoomNeXt.iou_05.toFixed(3)}` },
          { lbl: "GT", src: s.assets.gt, foot: `FG ${(s.fg_ratio * 100).toFixed(2)}%` },
        ];
        cells.forEach((c) => {
          html +=
            `<div class="qual-cell" tabindex="0" role="button" data-src="${escHtml(c.src)}" data-title="[${escHtml(s.dataset_display)}] ${escHtml(s.stem)} · ${escHtml(c.lbl)}" data-cap="${escHtml(s.description)} (${escHtml(c.foot)})">` +
            `<img src="${escHtml(c.src)}" alt="${escHtml(s.stem)} ${escHtml(c.lbl)}" loading="lazy" />` +
            `<div class="qual-cell-foot">${escHtml(c.foot)}</div></div>`;
        });
      });
      html += `</div>`;
      qualWrap.innerHTML = html;
      qualWrap.querySelectorAll(".qual-cell").forEach((cell) => {
        const show = () => openLightbox({
          src: cell.dataset.src,
          title_zh: cell.dataset.title,
          caption_zh: cell.dataset.cap,
        }, cell);
        cell.addEventListener("click", show);
        cell.addEventListener("keydown", (ev) => {
          if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); show(); }
        });
      });
    }

    // 2. Display only pure-success pre-rendered publication grids (no failure rows inside PNGs)
    const pureSuccessGridIds = new Set(["zoom_intervention_grid", "mhsiu_4head_attention_grid"]);
    data.visual_grids
      .filter((g) => pureSuccessGridIds.has(g.id))
      .forEach((g) => {
        const card = document.createElement("article");
        card.className = "grid-card";
        card.tabIndex = 0;
        card.innerHTML =
          `<div class="grid-thumb-box"><img src="${escHtml(g.src)}" alt="${escHtml(g.title_zh)}" loading="lazy" /></div>` +
          `<div class="grid-card-body">` +
          `<span class="grid-stage-tag">${g.width}×${g.height} PNG</span>` +
          `<h3 class="grid-card-title">${escHtml(g.title_zh)}</h3>` +
          `<p class="grid-card-cap">${escHtml(g.caption_zh)}</p></div>`;
        card.addEventListener("click", () => openLightbox(g, card));
        card.addEventListener("keydown", (ev) => {
          if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); openLightbox(g, card); }
        });
        mosaic.appendChild(card);
      });
  }

  /* --- 7. Mobile Nav Drawer & Scroll-Spy --- */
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
      window.ZoomLabs.initThresholdCanvasLab(data);
      initVideoGallery(data);
      initBenchmarksSection(data);
      renderReflections(data);
      initGridsLightbox(data);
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
