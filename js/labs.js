/* ============================================================================
   ZoomNeXt Project Page — Interactive Labs (Zero-Emoji Editorial UI):
   1) Interactive Camouflage Comparison + 2.5x Optical Loupe
   2) Minimalist Interactive SVG Conditional Routing Architecture Simulator
   ============================================================================ */

(function (global) {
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

  function loadImage(src) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error(`Failed to load image: ${src}`));
      img.src = src;
    });
  }

  function extractGrayBuffer(img) {
    const c = document.createElement("canvas");
    c.width = img.naturalWidth;
    c.height = img.naturalHeight;
    const ctx = c.getContext("2d", { willReadFrequently: true });
    ctx.drawImage(img, 0, 0);
    const data = ctx.getImageData(0, 0, c.width, c.height).data;
    const out = new Uint8Array(c.width * c.height);
    for (let i = 0, j = 0; i < out.length; i++, j += 4) out[i] = data[j];
    return { width: c.width, height: c.height, gray: out };
  }

  function buildSpotlightImage(origImg, probGray) {
    const w = origImg.naturalWidth, h = origImg.naturalHeight;
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    const ctx = c.getContext("2d", { willReadFrequently: true });
    ctx.drawImage(origImg, 0, 0);
    const imgData = ctx.getImageData(0, 0, w, h);
    const d = imgData.data;

    const mask = new Uint8Array(w * h);
    for (let i = 0; i < w * h; i++) {
      const p = probGray[i] / 255.0;
      const gain = 0.30 + 0.70 * p;
      const k = i * 4;
      d[k] = Math.min(255, Math.round(d[k] * gain));
      d[k + 1] = Math.min(255, Math.round(d[k + 1] * gain));
      d[k + 2] = Math.min(255, Math.round(d[k + 2] * gain));
      mask[i] = probGray[i] >= 128 ? 1 : 0;
    }
    // Clean 2px contour around predicted mask
    for (let y = 1; y < h - 1; y++) {
      const row = y * w;
      for (let x = 1; x < w - 1; x++) {
        const idx = row + x;
        if (mask[idx] === 1) {
          if (
            mask[idx - 1] === 0 || mask[idx + 1] === 0 ||
            mask[idx - w] === 0 || mask[idx + w] === 0 ||
            (y > 1 && mask[idx - 2 * w] === 0) || (x > 1 && mask[idx - 2] === 0)
          ) {
            const k = idx * 4;
            d[k] = 56;
            d[k + 1] = 189;
            d[k + 2] = 248;
          }
        }
      }
    }
    ctx.putImageData(imgData, 0, 0);
    return c;
  }

  /* --------------------------------------------------------------------------
     LAB 1: Interactive Camouflage Comparison + 2.5x Loupe
     -------------------------------------------------------------------------- */
  function initSpotSliderLab(siteData) {
    const samples = (siteData.slider_samples || []).filter((s) => s.role !== "failure");
    if (!samples.length) return;

    const pillsEl = document.getElementById("slider-sample-pills");
    const layerTabs = document.getElementById("slider-layer-tabs");
    const btnLoupe = document.getElementById("btn-loupe-toggle");
    const noticeEl = document.getElementById("slider-offline-notice");
    const stageEl = document.getElementById("slider-stage");
    const leftCanvas = document.getElementById("slider-canvas-left");
    const rightCanvas = document.getElementById("slider-canvas-right");
    const clipEl = document.getElementById("slider-clip");
    const dividerEl = document.getElementById("slider-divider");
    const loupeEl = document.getElementById("loupe-lens");
    const loupeCanvas = document.getElementById("loupe-canvas");
    const metaBar = document.getElementById("slider-meta-bar");

    let activeIdx = 0;
    let activeLayer = "spotlight";
    let splitPct = 50;
    let loupeOn = false;
    let dragging = false;
    let currentCache = null;
    let sampleReqId = 0;
    let layerReqId = 0;

    function setSplit(pct) {
      splitPct = Math.max(0, Math.min(100, pct));
      const leftPct = 100 - splitPct;
      clipEl.style.clipPath = `inset(0 0 0 ${leftPct}%)`;
      dividerEl.style.left = `${leftPct}%`;
      dividerEl.setAttribute("aria-valuenow", String(Math.round(splitPct)));
    }

    function showNotice(msg) {
      if (!noticeEl) return;
      noticeEl.textContent = msg;
      noticeEl.classList.remove("hidden");
    }

    function hideNotice() {
      if (!noticeEl) return;
      noticeEl.classList.add("hidden");
    }

    async function renderRightLayer() {
      if (!currentCache) return;
      const mySampleReq = sampleReqId;
      const myLayerReq = ++layerReqId;
      const cacheRef = currentCache;
      const layer = activeLayer;

      if (layer === "spotlight" && cacheRef.spotlight) {
        const rctx = rightCanvas.getContext("2d");
        rightCanvas.width = cacheRef.w;
        rightCanvas.height = cacheRef.h;
        rctx.drawImage(cacheRef.spotlight, 0, 0);
        return;
      }

      const fallbackLayer = layer === "spotlight" ? "pvtv2b2" : layer;
      try {
        const img = await loadImage(cacheRef.sample.assets[fallbackLayer]);
        if (mySampleReq !== sampleReqId || myLayerReq !== layerReqId) return;
        const rctx = rightCanvas.getContext("2d");
        rightCanvas.width = cacheRef.w;
        rightCanvas.height = cacheRef.h;
        rctx.drawImage(img, 0, 0, cacheRef.w, cacheRef.h);
      } catch (err) {
        if (mySampleReq !== sampleReqId || myLayerReq !== layerReqId) return;
        showNotice(`图层加载失败：${err.message}`);
      }
    }

    async function selectSample(idx) {
      activeIdx = idx;
      const reqId = ++sampleReqId;
      layerReqId++;
      const sample = samples[idx];
      Array.from(pillsEl.children).forEach((b, i) => b.classList.toggle("active", i === idx));
      hideNotice();

      let origImg, pvImg;
      try {
        [origImg, pvImg] = await Promise.all([
          loadImage(sample.assets.input),
          loadImage(sample.assets.pvtv2b2),
        ]);
      } catch (err) {
        if (reqId !== sampleReqId) return;
        showNotice(`样本图像加载失败：${err.message}`);
        return;
      }
      if (reqId !== sampleReqId) return;

      const w = origImg.naturalWidth, h = origImg.naturalHeight;
      leftCanvas.width = w;
      leftCanvas.height = h;
      leftCanvas.getContext("2d").drawImage(origImg, 0, 0);

      let spotlight = null;
      let pixelAccessOk = true;
      try {
        const pvBuf = extractGrayBuffer(pvImg);
        spotlight = buildSpotlightImage(origImg, pvBuf.gray);
      } catch (_) {
        pixelAccessOk = false;
      }

      currentCache = { sample, w, h, origImg, spotlight, pixelAccessOk };
      await renderRightLayer();
      if (reqId !== sampleReqId) return;

      if (!pixelAccessOk) {
        const isFileProto = window.location.protocol === "file:";
        showNotice(
          isFileProto
            ? "当前为本地 file:// 离线模式，浏览器禁止 Canvas 像素读回，Spotlight 已自动降级为 PVTv2-B2 灰度概率图（运行 python scripts/serve_preview.py 或访问 GitHub Pages 可启用聚光合成）。"
            : "当前环境 Canvas 像素读回受限，Spotlight 已自动降级为 PVTv2-B2 灰度概率图。"
        );
      }

      updateMetaBar();
    }

    function getLayerNote(layer) {
      const notes = {
        spotlight: "右侧：PVTv2-B2 预测高亮轮廓（前端由概率图合成）",
        pvtv2b2: "右侧：PVTv2-B2 预测概率图（白=前景，黑=背景）",
        effb4: "右侧：EffB4 预测概率图",
        effb1: "右侧：EffB1 预测概率图",
        ual: "右侧：未校准输出极化图 1−|2p−1|²（亮=高模糊）",
        error: '右侧：τ=0.50 误差（<span class="swatch sw-tp"></span>TP <span class="swatch sw-fp"></span>FP <span class="swatch sw-fn"></span>FN <span class="swatch sw-tn"></span>TN）',
        gt: "右侧：人工标注真值掩码（GT）",
      };
      return notes[layer] || "";
    }

    function updateMetaBar() {
      if (!currentCache) return;
      const sample = currentCache.sample;
      const m = sample.metrics_by_model;
      metaBar.innerHTML =
        `<div class="caption-meta">` +
        `<div><strong>[${escHtml(sample.dataset_display)}]</strong> <code>${escHtml(sample.stem)}</code> — ${escHtml(sample.description)} · <span class="layer-note">${getLayerNote(activeLayer)}</span></div>` +
        `<div class="meta-inline">` +
        `${sample.width}×${sample.height} · FG ${(sample.fg_ratio * 100).toFixed(2)}% · ` +
        `IoU@0.5 (uint8≥128): EffB1 ${m.EffB1_ZoomNeXt.iou_05.toFixed(3)} / EffB4 ${m.EffB4_ZoomNeXt.iou_05.toFixed(3)} / PVTv2-B2 ${m.PvtV2B2_ZoomNeXt.iou_05.toFixed(3)}` +
        `</div></div>`;
    }

    samples.forEach((s, i) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "pill-btn";
      btn.textContent = `${s.dataset_display} · ${formatShortStem(s.stem)}`;
      btn.addEventListener("click", () => selectSample(i));
      pillsEl.appendChild(btn);
    });

    if (layerTabs) {
      layerTabs.querySelectorAll(".seg-btn").forEach((btn) => {
        btn.addEventListener("click", () => {
          activeLayer = btn.dataset.layer;
          layerTabs.querySelectorAll(".seg-btn").forEach((b) => b.classList.toggle("active", b === btn));
          renderRightLayer();
          updateMetaBar();
          if (splitPct < 5 || splitPct > 95) setSplit(50);
        });
      });
    }

    btnLoupe.addEventListener("click", () => {
      loupeOn = !loupeOn;
      btnLoupe.classList.toggle("active", loupeOn);
      btnLoupe.textContent = `2.5× Loupe: ${loupeOn ? "On" : "Off"}`;
      if (!loupeOn) loupeEl.classList.add("hidden");
    });

    function updateFromClientX(clientX) {
      const rect = stageEl.getBoundingClientRect();
      const leftPct = Math.max(0, Math.min(100, ((clientX - rect.left) / rect.width) * 100));
      setSplit(100 - leftPct);
    }

    dividerEl.addEventListener("pointerdown", (ev) => {
      if (ev.button !== 0 && ev.pointerType === "mouse") return;
      dragging = true;
      dividerEl.setPointerCapture(ev.pointerId);
      updateFromClientX(ev.clientX);
      ev.stopPropagation();
    });
    stageEl.addEventListener("pointerdown", (ev) => {
      if (ev.pointerType !== "mouse" || ev.button !== 0) return;
      dragging = true;
      stageEl.setPointerCapture(ev.pointerId);
      updateFromClientX(ev.clientX);
    });
    window.addEventListener("pointermove", (ev) => {
      if (dragging) updateFromClientX(ev.clientX);
    });
    window.addEventListener("pointerup", () => {
      dragging = false;
    });
    window.addEventListener("pointercancel", () => {
      dragging = false;
    });

    dividerEl.addEventListener("keydown", (ev) => {
      if (ev.key === "ArrowLeft") setSplit(splitPct + 5);
      if (ev.key === "ArrowRight") setSplit(splitPct - 5);
    });

    stageEl.addEventListener("pointermove", (ev) => {
      if (!loupeOn || !currentCache) {
        loupeEl.classList.add("hidden");
        return;
      }
      const rect = stageEl.getBoundingClientRect();
      const lx = ev.clientX - rect.left;
      const ly = ev.clientY - rect.top;
      if (lx < 0 || ly < 0 || lx > rect.width || ly > rect.height) {
        loupeEl.classList.add("hidden");
        return;
      }
      loupeEl.classList.remove("hidden");
      loupeEl.style.left = `${lx}px`;
      loupeEl.style.top = `${ly}px`;

      const lctx = loupeCanvas.getContext("2d");
      const zoom = 2.5;
      const size = loupeCanvas.width;
      const srcW = (size / zoom) * (currentCache.w / rect.width);
      const srcH = (size / zoom) * (currentCache.h / rect.height);
      const cx = (lx / rect.width) * currentCache.w;
      const cy = (ly / rect.height) * currentCache.h;
      const sx = cx - srcW / 2;
      const sy = cy - srcH / 2;

      const splitX = ((100 - splitPct) / 100) * rect.width;
      const srcCanvas = lx >= splitX ? rightCanvas : leftCanvas;
      lctx.clearRect(0, 0, size, size);
      lctx.fillStyle = "#111318";
      lctx.fillRect(0, 0, size, size);
      lctx.drawImage(srcCanvas, sx, sy, srcW, srcH, 0, 0, size, size);
    });
    stageEl.addEventListener("pointerleave", () => loupeEl.classList.add("hidden"));

    setSplit(50);
    selectSample(0);
  }

  /* --------------------------------------------------------------------------
     LAB 2: Paper-Faithful Interactive Method Studio (Fig. 2 / 3 / 4 / Eq. 2)
     -------------------------------------------------------------------------- */
  function initArchitectureAnimator(siteData) {
    const viewTabs = document.getElementById("method-view-tabs");
    const modeWrap = document.getElementById("method-mode-wrap");
    const btnImg = document.getElementById("arch-mode-image");
    const btnVid = document.getElementById("arch-mode-video");
    const panels = {
      overview: document.getElementById("method-panel-overview"),
      mhsiu: document.getElementById("method-panel-mhsiu"),
      rgpu: document.getElementById("method-panel-rgpu"),
      ual: document.getElementById("method-panel-ual"),
    };

    // Overview elements
    const tempMod = document.getElementById("svg-temporal-module");
    const tempTitle = document.getElementById("svg-temp-title");
    const tempFormula = document.getElementById("svg-temp-formula");
    const tempIn = document.getElementById("svg-temp-in");
    const tempOut = document.getElementById("svg-temp-out");
    const inputLbl = document.getElementById("svg-input-frames-lbl");
    const inputSub = document.getElementById("svg-input-sub-lbl");
    const encoderChip = document.getElementById("svg-encoder-chip");
    const encoderSub = document.getElementById("svg-encoder-sub");
    const mhsiuDivNote = document.getElementById("svg-mhsiu-div-note");
    const ualStatNote = document.getElementById("svg-ual-stat-note");
    const predLbl = document.getElementById("ov-pred-lbl");
    const predDemoNote = document.getElementById("ov-pred-demo-note");
    const stackIds = ["ov-stack-15", "ov-stack-10", "ov-stack-05", "ov-stack-pred"];
    const inspector = document.getElementById("arch-inspector");
    const nodes = document.querySelectorAll("#method-panel-overview .arch-node");

    // Fig. 4 RGPU elements
    const fig4Group = document.getElementById("fig4-temporal-group");
    const fig4Heading = document.getElementById("fig4-temp-heading");
    const fig4Badge = document.getElementById("fig4-temp-badge");
    const fig4StaticRail = document.getElementById("fig4-static-rail");
    const fig4StaticPill = document.getElementById("fig4-static-pill");
    const fig4StaticTxt = document.getElementById("fig4-static-txt");
    const fig4Arrows = ["fig4-v-in", "fig4-v-1", "fig4-v-2", "fig4-v-out"].map((id) => document.getElementById(id));

    // Data-driven empirical numbers
    const pvtEff = siteData.efficiency.models.PvtV2B2_ZoomNeXt;
    const effB1Eff = siteData.efficiency.models.EffB1_ZoomNeXt;
    const codRes = siteData.exp1_intervention.results.PvtV2B2_ZoomNeXt.cod10k_te;
    const camoRes = siteData.exp1_intervention.results.PvtV2B2_ZoomNeXt.camo_te;
    const codFull = codRes.full_triplet_05_10_15.size_stratified.small_lt2pct.mean_iou_05_raw;
    const codNoZoom = codRes.no_zoom_in_05_10_10.size_stratified.small_lt2pct.mean_iou_05_raw;
    const codDropPp = (codFull - codNoZoom) * 100;
    const codDropRel = ((codFull - codNoZoom) / codFull) * 100;
    const camoFull = camoRes.full_triplet_05_10_15.size_stratified.large_gt15pct.mean_iou_05_raw;
    const camoAll15 = camoRes.all_high_15_15_15.size_stratified.large_gt15pct.mean_iou_05_raw;
    const camoDropPp = (camoFull - camoAll15) * 100;
    const camoDropRel = ((camoFull - camoAll15) / camoFull) * 100;
    const stageStats = siteData.exp2_mechanism.chameleon_76_stage_statistics;
    const siu5Div = stageStats.siu_5.mean_head_diversity_l1;
    const siu2Div = stageStats.siu_2.mean_head_diversity_l1;
    const divGrowth = siteData.kpis.mhsiu_head_div_growth_ratio;
    const codMeanUal = siteData.icod.results.PvtV2B2_ZoomNeXt.cod10k_te.ual_stats.mean;
    const codCount = siteData.icod.results.PvtV2B2_ZoomNeXt.cod10k_te.num_images;
    const chamMeanUal = siteData.icod.results.PvtV2B2_ZoomNeXt.chameleon.ual_stats.mean;

    if (mhsiuDivNote) mhsiuDivNote.textContent = `L1 Ratio ${divGrowth.toFixed(2)}× (siu_5→2)`;
    if (ualStatNote) ualStatNote.textContent = `COD10K Mean UAL ${codMeanUal.toFixed(4)}`;
    const fig3Ratio = document.getElementById("fig3-div-ratio");
    const fig3Detail = document.getElementById("fig3-div-detail");
    if (fig3Ratio) fig3Ratio.textContent = `${divGrowth.toFixed(2)}×`;
    if (fig3Detail) fig3Detail.textContent = `${siu5Div.toFixed(4)} → ${siu2Div.toFixed(4)}`;

    const NODE_DOCS = {
      triplet: {
        title: "1. Shared Triplet Pyramid (0.5× / 1.0× / 1.5×)",
        body: "将主尺度 384×384 同步缩放为 192×192（Zoom-Out 全局上下文）与 576×576（Zoom-In 局部纹理）三路并行输入，兼顾全局语境与细微边缘。",
        meta: `Fixed-weight sensitivity: COD10K small (<2%, N=390) drops −${codDropPp.toFixed(2)} pp (rel −${codDropRel.toFixed(2)}%) w/o 1.5×; CAMO large (>15%, N=125) drops −${camoDropPp.toFixed(2)} pp under 1.5×3 (main grid also shifts 384→576).`,
        jumpView: null,
      },
      encoder: {
        title: "2. Shared Triplet Feature Encoder (zoomnext.py)",
        body: "三路缩放图共享骨干权重并压缩至 64 通道：PVTv2 系列构建 4 级特征金字塔（c2–c5，本图示例），EfficientNet（EffB1/EffB4）源码构建 5 级金字塔（c1–c5）；论文 VCOD 视频配置采用 videoPvtV2B5。",
        meta: `RTX 4060 GPU-resident pure forward (FP32, excl. I/O): PVTv2-B2 (${pvtEff.params_decimal_m.toFixed(3)}M, ${pvtEff.gflops_flop_counter.toFixed(2)} GFLOPs) = ${pvtEff.fp32.latency_median_ms.toFixed(2)} ms vs EffB1 ${effB1Eff.fp32.latency_median_ms.toFixed(2)} ms (backbone & 4/5-level depth co-vary).`,
        jumpView: null,
      },
      mhsiu: {
        title: "3. Scale Merging Subnetwork · MHSIU (Fig. 3 · layers.py:139–182)",
        body: "对齐三尺度并拼接为 lms 后分两条并行路径：上路经 conv_lms 与 4 组共享参数的 trans 生成 3 分支 Softmax 权重，下路经 initial_merge (1×1 CBR) 生成 3 路混合特征分支，按组加权求和后重排输出 64 通道（末端无额外卷积）。",
        meta: `CHAMELEON (N=76): deepest siu_5 Softmax sum error < 1e-5 verified; 4-head mean L1 diff rises from siu_5 (${siu5Div.toFixed(4)}) to siu_2 (${siu2Div.toFixed(4)}), ratio ${divGrowth.toFixed(2)}× (descriptive across depth & grid size).`,
        jumpView: { view: "mhsiu", label: "展开 MHSIU (Fig. 3) 内部结构 →" },
      },
      rgpu: {
        title: "4. Hierarchical Decoder · RGPU & Routing (Fig. 4 · layers.py:42–136)",
        body: "沿深层到浅层（12² → 96²）逐级融合语义与细节；每个 RGPU 以 G=6 组级联卷积和通道门控 ω 精炼特征，并按构造参数 num_frames 条件路由至 DifferenceAwareOps 时序旁路。",
        meta: "T=1 returns x identically in forward (temporal ops skipped; parameters still instantiated at init); T=5 source uses torch.roll(+1) + time LayerNorm as Q, linear K/V channel attention, and T×3×3 Conv2d stack.",
        jumpView: { view: "rgpu", label: "展开 RGPU & 条件路由 (Fig. 4) →" },
      },
      ual: {
        title: "5. COD Head & Uncertainty-Aware Loss (Eq. 2 · zoomnext.py:20–58)",
        body: "经 Sigmoid 输出前景概率 P ∈ [0, 1]；训练期辅以余弦加权 L_UAL = 1 − |2p − 1|²（p=0.5 处惩罚最大、斜率为 0，由 BCE 主梯度打破对称后推向两极）。",
        meta: `Saved-PNG eval (uncalibrated, no w/o-UAL baseline): COD10K-TE (${codCount.toLocaleString()} imgs) Mean UAL = ${codMeanUal.toFixed(4)}, CHAMELEON = ${chamMeanUal.toFixed(4)}; paired with flat threshold curves.`,
        jumpView: { view: "ual", label: "进入 UAL 交互曲线 (Eq. 2) →" },
      },
    };

    function switchView(viewName) {
      Object.entries(panels).forEach(([k, el]) => {
        if (el) el.classList.toggle("hidden", k !== viewName);
      });
      if (viewTabs) {
        viewTabs.querySelectorAll(".seg-btn").forEach((b) => {
          const active = b.dataset.view === viewName;
          b.classList.toggle("active", active);
          b.setAttribute("aria-selected", String(active));
        });
      }
      if (modeWrap) {
        modeWrap.style.visibility = (viewName === "overview" || viewName === "rgpu") ? "visible" : "hidden";
      }
    }

    function showInspector(key) {
      const info = NODE_DOCS[key] || NODE_DOCS.triplet;
      nodes.forEach((n) => n.classList.toggle("active-node", n.dataset.node === key));
      const jumpHtml = info.jumpView
        ? `<button type="button" class="btn-subtle" data-jump-view="${escHtml(info.jumpView.view)}">${escHtml(info.jumpView.label)}</button>`
        : "";
      inspector.innerHTML =
        `<div class="arch-ins-head"><h4>${escHtml(info.title)}</h4>${jumpHtml}</div>` +
        `<p>${escHtml(info.body)}</p><div class="ins-meta">${escHtml(info.meta)}</div>`;
      const jumpBtn = inspector.querySelector("[data-jump-view]");
      if (jumpBtn) {
        jumpBtn.addEventListener("click", () => switchView(jumpBtn.dataset.jumpView));
      }
    }

    function setArchMode(mode) {
      const isVideo = mode === "video";
      btnImg.classList.toggle("active", !isVideo);
      btnVid.classList.toggle("active", isVideo);

      // Overview state
      if (tempMod) {
        tempMod.classList.toggle("active-video", isVideo);
        tempMod.classList.toggle("dormant", !isVideo);
      }
      stackIds.forEach((id) => {
        const el = document.getElementById(id);
        if (el) el.setAttribute("opacity", isVideo ? "1" : "0");
      });

      if (isVideo) {
        if (inputLbl) inputLbl.textContent = "VCOD · T = 5 Video Clip";
        if (inputSub) inputSub.textContent = "5 consecutive frames {Iₜ}";
        if (encoderChip) encoderChip.textContent = "videoPvtV2B5 (Paper)";
        if (encoderSub) encoderSub.textContent = "4-level video config";
        if (predLbl) predLbl.textContent = "Clip Masks {Pₜ} ∈ [0, 1]";
        if (predDemoNote) {
          predDemoNote.textContent = "Structure demo · static T=1 img";
          predDemoNote.setAttribute("fill", "#0066cc");
        }
        if (tempTitle) tempTitle.textContent = "Temporal Bypass (T=5 Active)";
        if (tempFormula) tempFormula.textContent = "Shift Diff → Self-Attn → T×3×3 Conv";
        if (tempIn) tempIn.setAttribute("marker-end", "url(#m-arrow-blue)");
        if (tempOut) tempOut.setAttribute("marker-end", "url(#m-arrow-blue)");
      } else {
        if (inputLbl) inputLbl.textContent = "ICOD · T = 1 Image";
        if (inputSub) inputSub.textContent = "Single camouflaged frame";
        if (encoderChip) encoderChip.textContent = "PVTv2-B2 (c2–c5)";
        if (encoderSub) encoderSub.textContent = "EffB1/B4: 5-level c1–c5";
        if (predLbl) predLbl.textContent = "Prediction P ∈ [0, 1]";
        if (predDemoNote) {
          predDemoNote.textContent = "Sample: animal-71 (T=1)";
          predDemoNote.setAttribute("fill", "#525866");
        }
        if (tempTitle) tempTitle.textContent = "Temporal Bypass (T=1 Idle)";
        if (tempFormula) tempFormula.textContent = "Forward identity pass-through";
        if (tempIn) tempIn.setAttribute("marker-end", "url(#m-arrow-muted)");
        if (tempOut) tempOut.setAttribute("marker-end", "url(#m-arrow-muted)");
      }

      // Fig. 4 RGPU state
      if (fig4Group) {
        fig4Group.classList.toggle("active-video", isVideo);
        fig4Group.classList.toggle("dormant", !isVideo);
      }
      if (fig4Heading) {
        fig4Heading.textContent = isVideo
          ? "Part B · Difference-Based Conditional Routing (VCOD T = 5: Temporal Pipeline Active)"
          : "Part B · Difference-Based Conditional Routing (ICOD T = 1: Identity Bypass)";
      }
      if (fig4Badge) {
        fig4Badge.textContent = isVideo ? "DifferenceAwareOps(num_frames=5)" : "DifferenceAwareOps(num_frames=1)";
      }
      if (fig4StaticRail) {
        fig4StaticRail.setAttribute("stroke", isVideo ? "#94a3b8" : "#16181d");
        fig4StaticRail.setAttribute("stroke-dasharray", isVideo ? "4 4" : "none");
      }
      if (fig4StaticPill) fig4StaticPill.setAttribute("stroke", isVideo ? "#cbd5e1" : "#16181d");
      if (fig4StaticTxt) fig4StaticTxt.textContent = isVideo ? "Residual Skip f̄ᵢ (+ Temporal)" : "T=1 Active: Direct Identity f̄ᵢ";
      fig4Arrows.forEach((a) => {
        if (a) a.setAttribute("marker-end", isVideo ? "url(#m4-blue)" : "url(#m4-muted)");
      });
    }

    // View 4: Interactive UAL Loss Explorer
    function initUalExplorer() {
      const svgWrap = document.getElementById("method-ual-svg");
      const slider = document.getElementById("method-ual-slider");
      const pValEl = document.getElementById("method-ual-p-val");
      const readoutEl = document.getElementById("method-ual-readout");
      const summaryEl = document.getElementById("method-ual-summary");
      const presetBtns = document.querySelectorAll(".ual-preset-row .btn-mini");
      if (!svgWrap || !slider) return;

      if (summaryEl) {
        summaryEl.textContent =
          `本地后处理 PNG 统计（未校准，无去 UAL 重训对照）：PVTv2-B2 在 COD10K-TE (${codCount.toLocaleString()} 张) 上平均 UAL 为 ${codMeanUal.toFixed(4)}，输出高度集中于 0/1 两端。`;
      }

      function renderUal(pInt) {
        const p = pInt / 100.0;
        const ual = 1.0 - Math.pow(Math.abs(2.0 * p - 1.0), 2);
        const gradUal = 4.0 * Math.abs(1.0 - 2.0 * p);
        const bceFg = -Math.log(Math.max(p, 1e-4));
        const zone = p <= 0.15 ? "Confident BG" : (p >= 0.85 ? "Confident FG" : "Ambiguous Edge");

        pValEl.textContent = `p = ${p.toFixed(2)}`;
        presetBtns.forEach((b) => b.classList.toggle("active", parseInt(b.dataset.p, 10) === pInt));

        readoutEl.innerHTML =
          `<div class="ual-stat"><div class="ual-stat-val accent">${ual.toFixed(4)}</div><div class="ual-stat-lbl">L_UAL(p) = 1−|2p−1|²</div></div>` +
          `<div class="ual-stat"><div class="ual-stat-val">${bceFg.toFixed(3)}</div><div class="ual-stat-lbl">L_BCE (if GT = 1)</div></div>` +
          `<div class="ual-stat"><div class="ual-stat-val">${gradUal.toFixed(2)}</div><div class="ual-stat-lbl">|∂L_UAL / ∂p| Slope</div></div>` +
          `<div class="ual-stat"><div class="ual-stat-val">${zone}</div><div class="ual-stat-lbl">Prediction Regime</div></div>`;

        const W = 580, H = 310;
        const pad = { top: 24, right: 24, bottom: 44, left: 48 };
        const pw = W - pad.left - pad.right;
        const ph = H - pad.top - pad.bottom;

        const xOf = (v) => pad.left + v * pw;
        const yOf = (v) => pad.top + (1 - Math.min(1.5, v) / 1.5) * ph;

        const ualPts = [];
        const bcePts = [];
        for (let i = 1; i <= 99; i++) {
          const pv = i / 100.0;
          const uv = 1 - Math.pow(Math.abs(2 * pv - 1), 2);
          ualPts.push(`${xOf(pv).toFixed(1)},${yOf(uv).toFixed(1)}`);
          const bv = -Math.log(pv);
          if (bv <= 1.5) bcePts.push(`${xOf(pv).toFixed(1)},${yOf(bv).toFixed(1)}`);
        }

        const cx = xOf(p);
        const cyUal = yOf(ual);
        const cyBce = bceFg <= 1.5 ? yOf(bceFg) : null;

        let gridSvg = "";
        [0, 0.5, 1.0, 1.5].forEach((yv) => {
          const y = yOf(yv);
          gridSvg += `<line x1="${pad.left}" y1="${y}" x2="${W - pad.right}" y2="${y}" stroke="#f1f3f5" />`;
          gridSvg += `<text x="${pad.left - 8}" y="${y + 3}" text-anchor="end" fill="#6b7280" font-size="10" font-family="var(--font-mono)">${yv.toFixed(1)}</text>`;
        });
        [0, 0.25, 0.5, 0.75, 1.0].forEach((xv) => {
          const x = xOf(xv);
          gridSvg += `<line x1="${x}" y1="${pad.top}" x2="${x}" y2="${pad.top + ph}" stroke="#f8fafc" />`;
          gridSvg += `<text x="${x}" y="${H - 22}" text-anchor="middle" fill="#6b7280" font-size="10" font-family="var(--font-mono)">${xv.toFixed(2)}</text>`;
        });

        svgWrap.innerHTML =
          `<svg viewBox="0 0 ${W} ${H}" class="chart-svg">` +
          `<rect x="0" y="0" width="${W}" height="${H}" rx="6" fill="#ffffff" />` +
          // Highlight high-ambiguity middle band [0.3, 0.7]
          `<rect x="${xOf(0.3)}" y="${pad.top}" width="${xOf(0.7) - xOf(0.3)}" height="${ph}" fill="#fff7ed" />` +
          `<text x="${xOf(0.5)}" y="${pad.top + 14}" text-anchor="middle" fill="#c2410c" font-size="9.8" font-weight="600">High-Ambiguity Penalty Zone</text>` +
          gridSvg +
          `<line x1="${pad.left}" y1="${pad.top + ph}" x2="${W - pad.right}" y2="${pad.top + ph}" stroke="#d1d5db" />` +
          `<line x1="${pad.left}" y1="${pad.top}" x2="${pad.left}" y2="${pad.top + ph}" stroke="#d1d5db" />` +
          `<polyline points="${bcePts.join(" ")}" fill="none" stroke="#64748b" stroke-width="1.8" stroke-dasharray="5 4" />` +
          `<polyline points="${ualPts.join(" ")}" fill="none" stroke="#c2410c" stroke-width="2.6" />` +
          `<line x1="${cx}" y1="${pad.top}" x2="${cx}" y2="${pad.top + ph}" stroke="#16181d" stroke-width="1.3" stroke-dasharray="3 3" />` +
          `<circle cx="${cx}" cy="${cyUal}" r="5.5" fill="#c2410c" stroke="#ffffff" stroke-width="2" />` +
          (cyBce !== null ? `<circle cx="${cx}" cy="${cyBce}" r="4.2" fill="#64748b" stroke="#ffffff" stroke-width="1.6" />` : "") +
          `<text x="${W / 2}" y="${H - 5}" text-anchor="middle" fill="#4b5563" font-size="10.5" font-weight="600">Predicted Probability p</text>` +
          `<text x="14" y="${H / 2}" text-anchor="middle" fill="#4b5563" font-size="10.5" font-weight="600" transform="rotate(-90 14 ${H / 2})">Loss Value</text>` +
          // Legend cleanly placed in upper-right white margin (zero overlap with center band)
          `<line x1="${W - 156}" y1="${pad.top + 14}" x2="${W - 138}" y2="${pad.top + 14}" stroke="#c2410c" stroke-width="2.6" />` +
          `<text x="${W - 133}" y="${pad.top + 18}" fill="#c2410c" font-size="9.8" font-weight="650">L_UAL = 1−|2p−1|²</text>` +
          `<line x1="${W - 156}" y1="${pad.top + 32}" x2="${W - 138}" y2="${pad.top + 32}" stroke="#64748b" stroke-width="1.8" stroke-dasharray="5 4" />` +
          `<text x="${W - 133}" y="${pad.top + 36}" fill="#475569" font-size="9.8" font-weight="600">L_BCE (GT=1, ≤1.5)</text>` +
          `</svg>`;
      }

      slider.addEventListener("input", () => renderUal(parseInt(slider.value, 10)));
      presetBtns.forEach((b) => {
        b.addEventListener("click", () => {
          const v = parseInt(b.dataset.p, 10);
          slider.value = String(v);
          renderUal(v);
        });
      });
      renderUal(50);
    }

    if (viewTabs) {
      viewTabs.querySelectorAll(".seg-btn").forEach((btn) => {
        btn.addEventListener("click", () => switchView(btn.dataset.view));
      });
    }
    btnImg.addEventListener("click", () => setArchMode("image"));
    btnVid.addEventListener("click", () => setArchMode("video"));
    nodes.forEach((n) => {
      n.addEventListener("click", () => showInspector(n.dataset.node));
      n.addEventListener("keydown", (ev) => {
        if (ev.key === "Enter" || ev.key === " ") {
          ev.preventDefault();
          showInspector(n.dataset.node);
        }
      });
    });

    initUalExplorer();
    setArchMode("image");
    showInspector("triplet");
    switchView("overview");
  }

  global.ZoomLabs = {
    initSpotSliderLab,
    initArchitectureAnimator,
  };
})(window);
