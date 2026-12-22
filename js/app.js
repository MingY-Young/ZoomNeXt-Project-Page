/* ============================================================================
   ZoomNeXt Project Page — Main Application Controller
   100% single-source-of-truth driven from ./data/site_data.json
   (with graceful offline window.ZOOMNEXT_SITE_DATA fallback).
   ============================================================================ */

(function () {
  "use strict";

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
    // Under file://, avoid triggering a browser CORS error by reading the bundled JS fallback directly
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

  /* --- 1. Hero, Links, KPIs & BibTeX --- */
  function renderHeroAndMeta(data) {
    document.getElementById("paper-title").textContent = data.paper.title;
    document.getElementById("paper-authors").innerHTML = data.paper.authors
      .map((a) => `<span>${escHtml(a)}</span>`)
      .join("");
    document.getElementById("paper-affiliations").textContent = data.paper.affiliations;

    const repoBadge = document.getElementById("hero-repo-badge");
    repoBadge.textContent = data.repo.upstream_tracked_modified
      ? "仓库含本地修改"
      : `官方主干零修改 · ${data.repo.git_head.slice(0, 8)}`;

    document.getElementById("paper-links").innerHTML = [
      { label: "📄 IEEE TPAMI 原文 (DOI)", href: data.paper.doi_url, primary: true },
      { label: "📑 arXiv:2310.20208", href: data.paper.arxiv_url },
      { label: "💻 Official GitHub Code", href: data.paper.github_url },
      { label: "📦 Official Weights (Drive)", href: data.paper.drive_url },
      { label: "🎬 直达视频展厅", href: "#video-gallery", internal: true },
    ]
      .map((item) => {
        const cls = `action-btn${item.primary ? " primary" : ""}`;
        const target = item.internal ? "" : ' target="_blank" rel="noopener noreferrer"';
        return `<a class="${cls}" href="${escHtml(item.href)}"${target}>${escHtml(item.label)}</a>`;
      })
      .join("");

    const k = data.kpis;
    const pvtLat = data.efficiency.models.PvtV2B2_ZoomNeXt.fp32.latency_median_ms;
    const codSmallCnt = data.exp1_intervention.results.PvtV2B2_ZoomNeXt.cod10k_te.full_triplet_05_10_15.size_stratified.small_lt2pct.count;
    const chamCount = data.icod.inventory.dataset_image_counts.chameleon;
    document.getElementById("hero-kpis").innerHTML = [
      {
        val: `${k.official_cells_exact_match} / ${k.official_cells_total}`,
        lbl: "Table I / README 0.000 零偏差",
        sub: `${k.total_icod_predictions.toLocaleString()} 张预测图全量复现`,
      },
      {
        val: `−${k.cod10k_small_zoomin_drop_pct.toFixed(2)} pp`,
        lbl: "小目标移除 1.5× 放大退化",
        sub: `COD10K-TE (<2%, N=${codSmallCnt}) 固定权重干预`,
      },
      {
        val: `${k.mhsiu_head_div_growth_ratio.toFixed(2)}×`,
        lbl: "MHSIU 浅层 4 头分工增长",
        sub: `CHAMELEON ${chamCount} 张 siu_5 → siu_2 实测`,
      },
      {
        val: `${k.video_count} 条 · ${k.total_video_frames} 帧`,
        lbl: "CAD 实机四联屏对比视频",
        sub: `PVTv2-B2 中位延迟 ${pvtLat.toFixed(1)} ms (RTX 4060)`,
      },
    ]
      .map(
        (c) =>
          `<div class="kpi-card"><div class="kpi-val">${escHtml(c.val)}</div><div class="kpi-lbl">${escHtml(c.lbl)}</div><div class="kpi-sub">${escHtml(c.sub)}</div></div>`
      )
      .join("");

    document.getElementById("bibtex-pre").textContent = data.paper.bibtex;
    document.getElementById("btn-copy-bibtex").addEventListener("click", async (ev) => {
      const btn = ev.currentTarget;
      try {
        await navigator.clipboard.writeText(data.paper.bibtex);
        btn.textContent = "✅ 已复制到剪贴板";
        setTimeout(() => (btn.textContent = "📋 一键复制 BibTeX"), 2200);
      } catch (_) {
        const range = document.createRange();
        range.selectNodeContents(document.getElementById("bibtex-pre"));
        const sel = window.getSelection();
        sel.removeAllRanges();
        sel.addRange(range);
        btn.textContent = "已选中，请按 Ctrl+C";
      }
    });

    const env = data.environment;
    document.getElementById("footer-meta").textContent =
      `Single-Source Build: ${data.generated_at} · GPU: ${env.gpu_name} (${env.vram_total_mib} MiB) · PyTorch ${env.torch_version} / CUDA ${env.cuda_version}`;
  }

  /* --- 2. Experiment 3.1: Multi-Scale Zoom Intervention Switcher & Chart --- */
  function initExp1Section(data) {
    const exp1 = data.exp1_intervention;
    const samplePills = document.getElementById("exp1-sample-pills");
    const condPills = document.getElementById("exp1-cond-pills");
    const gridEl = document.getElementById("exp1-compare-grid");
    const footEl = document.getElementById("exp1-compare-footer");
    const chartSel = document.getElementById("exp1-chart-selector");
    const chartWrap = document.getElementById("exp1-stratified-chart");
    const tblWrap = document.getElementById("exp1-summary-table");

    // Hydrate Exp 3.1 dynamic section copy & callout strictly from site_data.json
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
        `（<code>CHAMELEON + CAMO-TE + COD10K-TE</code>）上对三尺度金字塔输入与 MHSIU 空间注意力进行 ${exp1.conditions.length} 组受控推理干预，定量刻画已训练权重对缩放输入分布的敏感性。`;
    }
    const exp1CalloutEl = document.getElementById("exp1-callout-finding");
    if (exp1CalloutEl) {
      exp1CalloutEl.innerHTML =
        `<strong>核心实测发现（固定权重推理敏感性）：</strong>` +
        `在 <code>COD10K-TE</code>（${pvtDsMap.cod10k_te.full_triplet_05_10_15.num_images.toLocaleString()} 张）上移除 <code>1.5×</code> 放大分支会导致小目标（<code>&lt;2%</code>，N=${codFullSz.count}）IoU@0.5 下降 ` +
        `<strong>−${codDropPp.toFixed(2)} 个百分点 (pp)</strong>（相对 −${codDropRel.toFixed(2)}%，<code>${codFullSz.mean_iou_05_raw.toFixed(4)} → ${codNoZoomSz.mean_iou_05_raw.toFixed(4)}</code>）；` +
        `而在 <code>CAMO-TE</code> 上将三路均替换为高分 <code>1.5×3</code> 会使大目标（<code>&gt;15%</code>，N=${camoFullSz.count}）下降 ` +
        `<strong>−${camoDropPp.toFixed(2)} pp</strong>（相对 −${camoDropRel.toFixed(2)}%，<code>${camoFullSz.mean_iou_05_raw.toFixed(4)} → ${camoAll15Sz.mean_iou_05_raw.toFixed(4)}</code>）。` +
        `该对照表明在固定官方权重条件下，移除 Zoom-In 或压缩 Zoom-Out 视野均会显著损害对应尺度目标（注：此为推理期输入替换敏感性，不等同于重新训练单尺度模型的上限比较）。`;
    }
    // Hydrate chart dropdown counts dynamically
    Array.from(chartSel.options).forEach((opt) => {
      const [mk, dk] = opt.value.split("::");
      const n = exp1.results?.[mk]?.[dk]?.full_triplet_05_10_15?.num_images;
      const mLabel = data.icod.models.find((m) => m.model_name === mk)?.short_label || mk;
      const dLabel = data.icod.datasets.find((d) => d.id === dk)?.label || dk;
      if (n !== undefined) opt.textContent = `${mLabel} × ${dLabel} (${n.toLocaleString()} 张)`;
    });

    // Default to camourflage_00098 (index 1, dramatic caterpillar on branch!)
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
          head: "原始图像 (Input)",
          cls: "",
          src: s.assets.input,
          foot: `${s.dataset_display} · ${s.width}×${s.height}`,
        },
        {
          head: `当前干预：${condObj.short_label}`,
          cls: isBad ? "warn" : "highlight",
          src: s.assets[cId],
          foot: `IoU=${curM.iou_05.toFixed(3)} (${dIou >= 0 ? "+" : ""}${dIou.toFixed(3)}) | MAE=${curM.mae.toFixed(4)}`,
        },
        {
          head: "官方基线 (0.5/1.0/1.5×)",
          cls: "highlight",
          src: s.assets.full_triplet_05_10_15,
          foot: `IoU=${baseM.iou_05.toFixed(3)} | MAE=${baseM.mae.toFixed(4)}`,
        },
        {
          head: "标注真值 (Ground Truth)",
          cls: "",
          src: s.assets.gt,
          foot: `前景占比 ${s.fg_ratio_pct.toFixed(2)}%`,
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

      footEl.textContent = `当前样例：${s.tag_zh}（${s.stem}）。点击上方条件胶囊可对比全部 6 种干预设定（含 1.5×3 全高分单尺度与 MHSIU 均权 1/3）。`;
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
      btn.className = "btn-mini";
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
            if (idx === 0) return `<span class="delta-zero">基线</span>`;
            const good = invert ? v < 0 : v > 0;
            const cls = Math.abs(v) < 0.0005 ? "delta-zero" : (good ? "delta-pos" : "delta-neg");
            return `<span class="${cls}">(${v >= 0 ? "+" : ""}${v.toFixed(4)})</span>`;
          };
          return (
            `<tr class="${idx === 0 ? "row-highlight" : ""}">` +
            `<td>${c.short_label}</td>` +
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
        `<th>干预条件</th><th>Sₘ (Δ)</th><th>wFᵦ (Δ)</th><th>MAE (Δ)</th><th>avgFᵦ</th><th>maxEₘ</th>` +
        `<th>小目标 &lt;2%</th><th>中目标 2–15%</th><th>大目标 &gt;15%</th>` +
        `</tr></thead><tbody>${rows}</tbody></table>`;
    }

    chartSel.addEventListener("change", renderChartAndTable);
    renderComparison();
    renderChartAndTable();
  }

  /* --- 3. Experiment 3.2: MHSIU 4x3 Matrix & RGPU Scrubber Timeline --- */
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

    let sIdx = 1; // Default to StarFish-1171 (dramatic RGPU 5-point emergence!)
    let selH = 0, selB = 0;
    let rgpuStep = 0;
    let playTimer = null;

    function stopPlay() {
      if (playTimer) {
        clearInterval(playTimer);
        playTimer = null;
        playBtn.textContent = "▶ 自动播放演化";
        playBtn.classList.remove("active");
      }
    }

    function getRgpuSteps(s) {
      return [
        { title: "0.5× 缩小分支特征", short: "0.5×", src: s.assets.raw_scales["0.5x"], desc: "融合前 siu_5.conv_s 通道 RMS 能量（捕获全局上下文）" },
        { title: "1.0× 主尺度特征", short: "1.0×", src: s.assets.raw_scales["1.0x"], desc: "融合前 siu_5.conv_m 通道 RMS 能量（主体定位）" },
        { title: "1.5× 放大分支特征", short: "1.5×", src: s.assets.raw_scales["1.5x"], desc: "融合前 siu_5.conv_l 通道 RMS 能量（高分纹理细节）" },
        { title: "RGPU Stage 5 (12×12)", short: "RGPU 5", src: s.assets.rgpu_stages.hmu_5, desc: "最深层语义粗定位（分辨率 12×12）" },
        { title: "RGPU Stage 4 (24×24)", short: "RGPU 4", src: s.assets.rgpu_stages.hmu_4, desc: "中深层结构成型（分辨率 24×24）" },
        { title: "RGPU Stage 3 (48×48)", short: "RGPU 3", src: s.assets.rgpu_stages.hmu_3, desc: "中浅层主体聚焦与背景抑制（分辨率 48×48）" },
        { title: "RGPU Stage 2 (96×96)", short: "RGPU 2", src: s.assets.rgpu_stages.hmu_2, desc: "最高分辨率边缘锐化（分辨率 96×96）" },
        { title: "最终预测概率图 P", short: "Prob P", src: s.assets.prob, desc: `PVTv2-B2 最终输出概率图（bs=1 IoU@0.5 = ${s.iou_05.toFixed(4)}）` },
        { title: "人工标注真值 GT", short: "GT", src: s.assets.gt, desc: "对照真实目标边界验证聚焦准确性" },
      ];
    }

    function renderCellInspector() {
      const s = exp2.curated_samples[sIdx];
      const src = s.assets.siu5_heads_4x3[selH][selB];
      const mw = s.siu5_mean_branch_weights_4x3[selH][selB];
      const rowSum = s.siu5_mean_branch_weights_4x3[selH].reduce((a, b) => a + b, 0);

      cellInsp.innerHTML =
        `<h4 class="mini-title">当前选中：siu_5 · Head m=${selH + 1} × Branch b=${selB + 1}</h4>` +
        `<div class="inspector-preview"><img src="${src}" alt="MHSIU attention" /></div>` +
        `<p class="mini-desc">` +
        `空间均值权重 <strong>W = ${mw.toFixed(4)}</strong>（Head ${selH + 1} 跨 3 分支之和 = <code>${rowSum.toFixed(4)}</code>）<br>` +
        `全图 4 头平均 L1 差异 = <strong>${s.siu5_head_diversity_l1.toFixed(4)}</strong>` +
        `</p>`;
    }

    function renderRgpuStep() {
      const s = exp2.curated_samples[sIdx];
      const steps = getRgpuSteps(s);
      const cur = steps[rgpuStep];
      scrubber.value = String(rgpuStep);
      stageLbl.textContent = `阶段 ${rgpuStep + 1}/${steps.length} · ${cur.title}`;

      mainPair.innerHTML = [
        { head: "原始图像 (Input)", src: s.assets.input, foot: `${s.dataset_display} · ${s.stem}` },
        { head: `当前阶段：${cur.title}`, cls: "highlight", src: cur.src, foot: cur.desc },
        { head: "标注真值 (GT)", src: s.assets.gt, foot: `${s.tag_zh} · IoU=${s.iou_05.toFixed(3)}` },
      ]
        .map(
          (t) =>
            `<div class="compare-tile">` +
            `<div class="compare-tile-head ${t.cls || ""}">${t.head}</div>` +
            `<div class="compare-tile-imgbox"><img src="${t.src}" alt="${t.head}" /></div>` +
            `<div class="compare-tile-foot">${t.foot}</div></div>`
        )
        .join("");

      Array.from(thumbStrip.children).forEach((b, i) => b.classList.toggle("active", i === rgpuStep));
    }

    function renderSample() {
      stopPlay();
      const s = exp2.curated_samples[sIdx];
      Array.from(pillsEl.children).forEach((b, i) => b.classList.toggle("active", i === sIdx));

      // Ref strip
      refStrip.innerHTML = [
        { t: "原图 Input", src: s.assets.input },
        { t: `预测 P (IoU=${s.iou_05.toFixed(3)})`, src: s.assets.prob },
        { t: "真值 GT", src: s.assets.gt },
      ]
        .map(
          (x) =>
            `<div class="compare-tile"><div class="compare-tile-head">${x.t}</div>` +
            `<div class="compare-tile-imgbox"><img src="${x.src}" alt="${x.t}" /></div></div>`
        )
        .join("");

      // 4x3 MHSIU matrix (post-initial_merge interactive branches)
      let html = `<div></div><div class="mhsiu-col-hdr">交互分支 b=1</div><div class="mhsiu-col-hdr">交互分支 b=2</div><div class="mhsiu-col-hdr">交互分支 b=3</div>`;
      for (let h = 0; h < 4; h++) {
        html += `<div class="mhsiu-row-lbl">Head m=${h + 1}</div>`;
        for (let b = 0; b < 3; b++) {
          const active = h === selH && b === selB ? " selected" : "";
          const wv = s.siu5_mean_branch_weights_4x3[h][b].toFixed(3);
          html +=
            `<div class="mhsiu-cell${active}" data-h="${h}" data-b="${b}" tabindex="0" role="button" aria-label="siu_5 Head ${h + 1} 交互分支 ${b + 1} 均值权重 ${wv}">` +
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

      // RGPU thumb strip
      const steps = getRgpuSteps(s);
      thumbStrip.innerHTML = steps
        .map(
          (st, i) =>
            `<button type="button" class="rgpu-thumb${i === rgpuStep ? " active" : ""}" data-step="${i}">` +
            `<img src="${st.src}" alt="${st.short}" /><span>${st.short}</span></button>`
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

    exp2.curated_samples.forEach((s, i) => {
      const isFail = s.tag_zh.includes("失败");
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `pill-btn${isFail ? " is-fail" : ""}`;
      btn.textContent = `${s.dataset_display} · ${formatShortStem(s.stem)}${isFail ? " (失败)" : ""}`;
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
      playBtn.textContent = "⏸ 暂停演化";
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
        `（<code>${st.siu_5.mean_head_diversity_l1.toFixed(4)} → ${st.siu_2.mean_head_diversity_l1.toFixed(4)}</code>），浅层高分辨率头分工更锐利。`;
    }

    window.ZoomCharts.renderMhsiuStageChart(stageSvg, exp2.chameleon_76_stage_statistics);
    renderSample();
  }

  /* --- 4. Experiment 3.3: CAD Quad-Split Video Gallery --- */
  function initVideoGallery(data) {
    const vData = data.exp3_videos;
    const tabsEl = document.getElementById("video-tabs");
    const player = document.getElementById("cad-video-player");
    const chipsEl = document.getElementById("video-meta-chips");
    const capEl = document.getElementById("video-caption");
    const speedBtns = document.querySelectorAll(".speed-btn");

    let currentRate = 1.0;

    const vidDescEl = document.getElementById("video-section-desc");
    if (vidDescEl) {
      vidDescEl.innerHTML =
        `作者官方网盘未公开 MoCA-Mask 微调的 <code>T=5</code> 视频权重，以下 ${vData.videos.length} 条 H.264 网页流式视频` +
        `（共 <strong>${vData.total_frames_rendered} 帧</strong>，其中 ${vData.total_stage2_verified_frames} 帧标注帧已与阶段 2 归档核验为 ${vData.total_stage2_pixel_diffs} 像素差）` +
        `由本地 <code>PvtV2B2_ZoomNeXt</code> 零样本单帧（<code>T=1</code>）逐帧推理合成；保留 <code>stickinsect</code> 静态极限漏检与 <code>frog</code> 离画空掩码序列以客观呈现静态帧的边界局限。`;
    }

    function selectVideo(idx) {
      const v = vData.videos[idx];
      Array.from(tabsEl.children).forEach((c, i) => c.classList.toggle("active", i === idx));

      player.pause();
      player.poster = v.poster;
      player.src = v.video;
      player.defaultPlaybackRate = currentRate;
      player.load();
      player.playbackRate = currentRate;

      chipsEl.innerHTML = [
        `${v.width}×${v.height} ${v.codec}/${v.pix_fmt}`,
        `${v.nb_frames} 帧 @ ${v.fps} fps (${v.duration_sec.toFixed(2)} s)`,
        `体积 ${v.size_mb.toFixed(2)} MiB (${v.size_bytes.toLocaleString()} B)`,
        `非空标注帧均 IoU@0.5 = ${v.mean_nonempty_iou_05.toFixed(4)}`,
      ]
        .map((t) => `<span class="meta-chip">${escHtml(t)}</span>`)
        .join("");

      capEl.textContent =
        `${v.title_zh} — ${v.note_zh}。` +
        (v.is_failure_demo
          ? "【静态局限诊断样例】极细长目标在无帧间运动线索的 T=1 静态权重逐帧迁移下几乎完全漏检（未含同序列 T=5 微调对照），与论文引入时序差分的设计动机一致。"
          : "四联屏左上：原始帧；右上：概率热力图叠加；左下：聚光轮廓揭示；右下：由输出计算的未校准 UAL 极化图与标注帧青色 GT 轮廓。");
    }

    vData.videos.forEach((v, i) => {
      const card = document.createElement("button");
      card.type = "button";
      card.className = "video-tab-card";
      card.innerHTML =
        `<img src="${escHtml(v.poster)}" alt="${escHtml(v.title_zh)}" />` +
        `<div class="video-tab-body">` +
        `<div class="video-tab-title"><span>${escHtml(v.seq)}</span>${v.is_failure_demo ? '<span class="fail-tag">静态失败例</span>' : ""}</div>` +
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

    selectVideo(0);
  }

  /* --- 5. Benchmarks: Fig. 6 Curves, Pareto Chart & Tabbed Single-Source Tables --- */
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

    // Hydrate Benchmarks section description dynamically from site_data.json
    const benchDescEl = document.getElementById("bench-section-desc");
    if (benchDescEl) {
      const diffs = [];
      data.icod.models.forEach((m) => {
        data.icod.datasets.forEach((ds) => {
          const r = data.icod.results[m.model_name][ds.id];
          Object.entries(r.delta_3dp || {}).forEach(([metric, dv]) => {
            if (Math.abs(dv) >= 0.0005) {
              diffs.push(`<code>${escHtml(m.short_label)} × ${escHtml(ds.label)} ${escHtml(metric)}</code> 为 <code>${r.metrics_3dp[metric].toFixed(3)} vs ${r.paper_ref[metric].toFixed(3)}</code>`);
            }
          });
        });
      });
      const diffText = diffs.length ? `（仅 ${diffs.join("、")}）` : "（全部零偏差）";
      benchDescEl.innerHTML =
        `定量表格、KPI 与核心解读数值均动态读取自 <code>site_data.json</code>（源自阶段 2/3 归档）：` +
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
              `<td><code>${escHtml(m.model_name)}</code><div class="mono-muted">${m.reference_source.includes("README") ? "官方 README" : "原文 Table I"}</div></td>` +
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
          `<h4 class="mini-title mt-16">${escHtml(ds.label)}（${ds.num_images.toLocaleString()} 条评测记录）</h4>` +
          `<div class="table-scroll"><table class="data-table"><thead><tr>` +
          `<th>骨干模型</th><th>Sₘ↑ (本地/参考)</th><th>wFᵦ↑ (本地/参考)</th><th>MAE↓ (本地/参考)</th>` +
          `<th>avgFᵦ↑</th><th>maxEₘ↑ / avgEₘ</th><th>mIoU / mDice</th>` +
          `</tr></thead><tbody>${rows}</tbody></table></div>`
        );
      });

      const inv = data.icod.inventory;
      return (
        blocks.join("") +
        `<p class="card-note mt-12">数据核验口径：四大基准共 ${inv.evaluation_records.toLocaleString()} 条记录（含跨 CHAMELEON ∩ CAMO-TE 重合源图 ${inv.duplicate_images.length} 张，共 ${inv.unique_images.toLocaleString()} 张唯一图；CHAMELEON 含 ${inv.native_size_mismatches.length} 张图/掩码原生尺寸差，官方按真值尺寸缩放评测）。</p>`
      );
    }

    function renderCadTable() {
      const localRows = data.icod.models
        .flatMap((m) => {
          const c = data.cad.models[m.model_name];
          return [
            { lbl: `${m.model_name} (零样本 T=1)`, scope: "181 非空帧 (9序列均)", v: c.nonempty_181_3dp },
            { lbl: `${m.model_name} (零样本 T=1)`, scope: "191 全部帧 (含frog空帧)", v: c.all_191_3dp },
          ];
        })
        .map(
          (row) =>
            `<tr><td><code>${row.lbl}</code></td><td>${row.scope}</td>` +
            `<td>${row.v.sm.toFixed(3)}</td><td>${row.v.wfm.toFixed(3)}</td><td>${row.v.mae.toFixed(3)}</td>` +
            `<td>${row.v.avgfmeasure.toFixed(3)}</td><td>${row.v.maxem.toFixed(3)} / ${row.v.avgem.toFixed(3)}</td>` +
            `<td>${row.v.avgdice.toFixed(3)}</td><td>${row.v.avgiou.toFixed(3)}</td></tr>`
        )
        .join("");

      const refRows = Object.entries(data.cad.paper_ref)
        .map(
          ([k, r]) =>
            `<tr class="row-ref"><td>*原文参考* <code>${k}</code></td><td>Table II (MoCA微调)</td>` +
            `<td>${r.sm.toFixed(3)}</td><td>${r.wfm.toFixed(3)}</td><td>${r.mae.toFixed(3)}</td>` +
            `<td>${r.avgfmeasure.toFixed(3)}</td><td>— / ${r.avgem.toFixed(3)}</td>` +
            `<td>${r.mdice.toFixed(3)}</td><td>${r.miou.toFixed(3)}</td></tr>`
        )
        .join("");

      return (
        `<p class="card-note">所有 3dp 指标均由原始未舍入序列均值单次舍入得到。因作者官方网盘未公开 MoCA-Mask 微调的 T=5 视频权重，本地采用 ICOD 静态权重零样本逐帧迁移（协议不同，不可直接替代 Table II 时序增益分解）。</p>` +
        `<div class="table-scroll mt-12"><table class="data-table"><thead><tr>` +
        `<th>模型与设定</th><th>CAD 掩码口径</th><th>Sₘ↑</th><th>wFᵦ↑</th><th>MAE↓</th><th>avgFᵦ↑</th><th>maxEₘ / avgEₘ</th><th>mDice</th><th>mIoU</th>` +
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
            `<td><code>${m.short_label}</code></td>` +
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
        `<p class="card-note">算力由 PyTorch 原生 <code>FlopCounterMode</code> 在三尺度 (192/384/576, bs=1) 下计量（经 <code>RN50_ZoomNeXt</code> 标定实测 <strong>${cal.gflops_flop_counter.toFixed(3)} GFLOPs</strong> vs 原文 Table III No.4 <code>${cal.paper_gflops} GFLOPs</code>，误差仅 <strong>${cal.relative_error_pct.toFixed(2)}%</strong>）；6 组测速均在独立隔离 Python 子进程中预热 25 次并 CUDA 同步计时 60 次。</p>` +
        `<div class="table-scroll mt-12"><table class="data-table"><thead><tr>` +
        `<th>骨干</th><th>参数量 (本地/原文)</th><th>GFLOPs (≈GMACs)</th><th>FP32 中位/IQR (ms)</th>` +
        `<th>FP32 FPS</th><th>FP32 显存 alloc/res (MiB)</th><th>FP16 AMP 中位/IQR (ms)</th><th>FP16 显存 alloc/res (MiB)</th>` +
        `</tr></thead><tbody>${rows}</tbody></table></div>`
      );
    }

    function renderScopeMatrix() {
      const rows = data.scope_matrix
        .map((r) => {
          const cls = r.status.includes("未") ? "status-none" : (r.status.includes("部分") || r.status.includes("补充") ? "status-partial" : "status-done");
          return `<tr><td><strong>${r.paper_item}</strong></td><td>${r.topic}</td><td><span class="status-pill ${cls}">${r.status}</span></td><td class="table-wrap-cell">${r.coverage}</td></tr>`;
        })
        .join("");
      return (
        `<p class="card-note">透明披露原论文全部 15 项实验资产（Table I–VIII、Fig. 6–12）在阶段 2 的复现边界（另注：Fig. 9 MHSIU 空间注意力、Fig. 10 RGPU 特征演化及多尺度推理干预已在上方阶段 3 补充实验模块中完成扩展）。</p>` +
        `<div class="table-scroll mt-12"><table class="data-table"><thead><tr>` +
        `<th>原文编号</th><th>实验内容</th><th>阶段 2 状态</th><th>覆盖与边界说明</th>` +
        `</tr></thead><tbody>${rows}</tbody></table></div>`
      );
    }

    const renderers = { icod: renderIcodTables, cad: renderCadTable, eff: renderEffTable, scope: renderScopeMatrix };
    function setTab(tab) {
      tabBar.querySelectorAll(".pill-btn").forEach((b) => b.classList.toggle("active", b.dataset.tab === tab));
      tblContent.innerHTML = renderers[tab]();
    }
    tabBar.querySelectorAll(".pill-btn").forEach((b) => b.addEventListener("click", () => setTab(b.dataset.tab)));
    setTab("icod");
  }

  /* --- 6. Publication Visual Grids Mosaic + Lightbox + Single-Source Reflections --- */
  function renderReflections(data) {
    const failUl = document.getElementById("reflection-failures");
    const engUl = document.getElementById("reflection-engineering");
    const sDistractor = data.slider_samples.find((s) => s.stem === "camourflage_01126");
    const sTiger = data.slider_samples.find((s) => s.stem.includes("Tiger-2887"));
    const vStick = data.exp3_videos.videos.find((v) => v.seq === "stickinsect");
    const cal = data.efficiency.calibration_rn50;
    const pvtEff = data.efficiency.models.PvtV2B2_ZoomNeXt;
    const b1Eff = data.efficiency.models.EffB1_ZoomNeXt;

    if (failUl && sDistractor && sTiger && vStick) {
      const dm = sDistractor.metrics_by_model.PvtV2B2_ZoomNeXt;
      const tm = sTiger.metrics_by_model.PvtV2B2_ZoomNeXt;
      failUl.innerHTML =
        `<li><strong>显著干扰物压倒真实伪装目标</strong>（<code>${escHtml(sDistractor.dataset_display)} ${escHtml(sDistractor.stem)}</code>，<code>IoU=${dm.iou_05.toFixed(3)}</code>）：RGPU 4 阶段即锁定左侧醒目行人，忽略右侧融入酒柜的人体彩绘对象，表明高显著性干扰物仍可能盖过极隐蔽前景。</li>` +
        `<li><strong>重度遮挡下的低极化漏检</strong>（<code>${escHtml(sTiger.dataset_display)} ${escHtml(formatShortStem(sTiger.stem))}</code>，<code>IoU=${tm.iou_05.toFixed(3)}</code> 且 <code>Mean UAL=${tm.mean_ual.toFixed(4)}</code>）：观察性样例表明极低的输出极化分数可与严重漏检并存（本实验未含去 UAL 重训对照），说明未校准 UAL 分数不能直接当作漏检告警指标。</li>` +
        `<li><strong>细长目标静态帧边界极限</strong>（<code>CAD ${escHtml(vStick.seq)}</code>，零样本 <code>T=1 非空帧均 IoU=${vStick.mean_nonempty_iou_05.toFixed(4)}</code>）：在静态权重逐帧迁移下竹节虫与树枝几乎不可区分；因缺乏同序列受控 T=5 微调权重对照，此处展示的是静态基线失败表现，与论文引入时序差分的设计动机呼应。</li>`;
    }
    if (engUl) {
      engUl.innerHTML =
        `<li><strong>算力标定与延迟测速口径</strong>：原生 PyTorch <code>FlopCounterMode</code>（经 <code>RN50</code> Table III 标定实测 <code>${cal.gflops_flop_counter.toFixed(3)}</code> vs <code>${cal.paper_gflops} GFLOPs</code>，相对差 <code>${cal.relative_error_pct.toFixed(2)}%</code>）避免了对自定义层/SDPA 的漏计（注：阶段 2 审计记录曾对照实测旧 <code>thop</code> 低估 EffB4 约 25.2%）；在 RTX 4060 GPU 驻留随机张量与 CUDA 同步前向口径下，<code>PVTv2-B2</code> 中位延迟（<code>${pvtEff.fp32.latency_median_ms.toFixed(1)} ms</code>）快于 <code>EffB1</code>（<code>${b1Eff.fp32.latency_median_ms.toFixed(1)} ms</code>），需注意骨干结构与解码层数（4 级跳过 1/2 浅层 vs 5 级）在此对比中同时变化。</li>` +
        `<li><strong>透明边界披露</strong>：本页面所有指标均来自官方公开静态权重本地推理验证与推理期扩展实验，未重训论文 150-epoch 模型、未复现 <code>MoCA-Mask-TE</code> 与 <code>T=5</code> 视频微调及 Table III–VIII 重训消融（完整 ${data.scope_matrix.length} 项对照见上方边界矩阵）。</li>`;
    }
  }

  function initGridsLightbox(data) {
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
        zoomBtn.textContent = native ? "📐 适应窗口" : "🔍 原图 100%";
      }
    }

    function openLightbox(g, triggerEl) {
      lastFocusedEl = triggerEl || document.activeElement;
      const stageTxt = String(g.stage).startsWith("阶段") ? g.stage : `阶段 ${g.stage}`;
      lbTitle.textContent = `${stageTxt} · ${g.title_zh} (${g.width}×${g.height})`;
      lbImg.src = g.src;
      lbImg.alt = g.title_zh;
      lbCap.textContent = g.caption_zh;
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

    data.visual_grids.forEach((g) => {
      const card = document.createElement("article");
      card.className = "grid-card";
      card.tabIndex = 0;
      const stageTxt = String(g.stage).startsWith("阶段") ? g.stage : `阶段 ${g.stage}`;
      card.innerHTML =
        `<div class="grid-thumb-box"><img src="${escHtml(g.src)}" alt="${escHtml(g.title_zh)}" loading="lazy" /></div>` +
        `<div class="grid-card-body">` +
        `<span class="grid-stage-tag">${escHtml(stageTxt)} · ${g.width}×${g.height}</span>` +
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
        box.className = "callout-finding container mt-24";
        box.textContent = `页面数据加载失败：${err.message}`;
        hero.appendChild(box);
      }
    }
  });
})();
