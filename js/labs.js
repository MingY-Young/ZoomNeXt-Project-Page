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
        showNotice(
          "本地 file:// 离线模式禁止 Canvas 像素读取，已自动降级为静态图层滑块（完整聚光合成请运行 python scripts/serve_preview.py 或访问 GitHub Pages）。"
        );
      }

      const m = sample.metrics_by_model;
      metaBar.innerHTML =
        `<div class="caption-meta">` +
        `<div><strong>[${escHtml(sample.dataset_display)}]</strong> <code>${escHtml(sample.stem)}</code> — ${escHtml(sample.description)}</div>` +
        `<div class="meta-inline">` +
        `${sample.width}×${sample.height} · FG ${(sample.fg_ratio * 100).toFixed(2)}% · ` +
        `IoU@0.5: EffB1 ${m.EffB1_ZoomNeXt.iou_05.toFixed(3)} / EffB4 ${m.EffB4_ZoomNeXt.iou_05.toFixed(3)} / PVTv2-B2 ${m.PvtV2B2_ZoomNeXt.iou_05.toFixed(3)}` +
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

    stageEl.addEventListener("pointerdown", (ev) => {
      if (ev.button !== 0 && ev.pointerType === "mouse") return;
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
     LAB 2: Minimalist Interactive SVG Architecture & Conditional Routing
     -------------------------------------------------------------------------- */
  function initArchitectureAnimator(siteData) {
    const btnImg = document.getElementById("arch-mode-image");
    const btnVid = document.getElementById("arch-mode-video");
    const pill = document.getElementById("arch-status-pill");
    const tempMod = document.getElementById("svg-temporal-module");
    const tempTitle = document.getElementById("svg-temp-title");
    const tempIn = document.getElementById("svg-temp-in");
    const tempOut = document.getElementById("svg-temp-out");
    const staticBypass = document.getElementById("svg-static-bypass");
    const staticLbl = document.getElementById("svg-static-lbl");
    const inputLbl = document.getElementById("svg-input-frames-lbl");
    const encoderChip = document.getElementById("svg-encoder-chip");
    const mhsiuDivNote = document.getElementById("svg-mhsiu-div-note");
    const inspector = document.getElementById("arch-inspector");
    const nodes = document.querySelectorAll(".arch-node");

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
    const validVideos = (siteData.exp3_videos.videos || []).filter((v) => !v.is_failure_demo && v.seq !== "stickinsect");
    const validFrames = validVideos.reduce((acc, v) => acc + v.nb_frames, 0);

    if (mhsiuDivNote) {
      mhsiuDivNote.textContent = `siu_5 → siu_2 Head Div. ${divGrowth.toFixed(2)}×`;
    }

    const NODE_DOCS = {
      triplet: {
        title: "1. Shared Triplet Pyramid (0.5× / 1.0× / 1.5×)",
        body: "将主尺度 384×384 同步缩放为 192×192（Zoom-Out 全局上下文）与 576×576（Zoom-In 局部纹理）三路并行输入，分别兼顾大视野语义与细微边界。",
        meta: `Fixed-weight sensitivity: COD10K small (<2%) drops −${codDropPp.toFixed(2)} pp (rel −${codDropRel.toFixed(2)}%) without 1.5×; CAMO large (>15%) drops −${camoDropPp.toFixed(2)} pp (rel −${camoDropRel.toFixed(2)}%) under all-1.5×3.`,
      },
      encoder: {
        title: "2. Shared Feature Encoder",
        body: "三路尺度共享骨干参数提取多级特征（公开 ICOD 权重含 PVTv2-B2 / EffB4 / EffB1，论文 VCOD 视频配置采用 videoPvtV2B5），经 SimpleASPP 与 3×3 卷积压缩至统一 64 通道。",
        meta: `RTX 4060 GPU-resident FP32 forward: PVTv2-B2 (${pvtEff.params_decimal_m.toFixed(3)}M, ${pvtEff.gflops_flop_counter.toFixed(2)} GFLOPs) = ${pvtEff.fp32.latency_median_ms.toFixed(2)} ms (${pvtEff.fp32.fps_median.toFixed(1)} FPS) vs EffB1 ${effB1Eff.fp32.latency_median_ms.toFixed(2)} ms (backbone & decoder depth co-vary).`,
      },
      mhsiu: {
        title: "3. Multi-Head Scale Integration Unit (MHSIU · layers.py:139-182)",
        body: "对 1.5× 分支做 MaxPool + AvgPool 混合下采样、对 0.5× 分支双线性上采样；经 initial_merge (1×1 Conv-BN-ReLU) 形成 3 个混合后的交互分支，由 M=4 个注意力头通过 Softmax 逐像素加权融合（区别于融合前 conv_s/m/l 独立响应）。",
        meta: `CHAMELEON (N=76): Softmax sum error < 1e-5 across all 4 stages; 4-head L1 diversity increases monotonically from siu_5 (${siu5Div.toFixed(4)}) to siu_2 (${siu2Div.toFixed(4)}), a ${divGrowth.toFixed(2)}× growth.`,
      },
      rgpu: {
        title: "4. Rich Granularity Perception Unit (RGPU · layers.py:78-136)",
        body: "模块内将特征切分为 G=6 组，各组使用独立实例化的卷积核沿通道级联交互并辅以全局池化通道门控；多级 RGPU 堆叠构成跨解码层的由粗到细演化（hmu_5 12² → hmu_2 96²）。",
        meta: "Construction-time config: RGPU instantiates DifferenceAwareOps(num_frames), setting LayerNorm/linear/conv dimensions statically at build time.",
      },
      temporal: {
        title: "Temporal Bypass: DifferenceAwareOps (layers.py:42-75)",
        body: "构造参数 num_frames=1（ICOD 静态配置）时 forward 恒等返回输入（差分残差为零）；num_frames=5（VCOD 视频微调配置）时对连续帧计算循环移位差分 X = shift(f̄) − f̄，经帧内多通道自注意力与 T×3×3 时序卷积扩散运动线索。",
        meta: `CAD Zero-Shot T=1 Transfer: ${validVideos.length} sequences (${validFrames} frames total: ${validVideos.map((v) => v.seq).join(", ")}) demonstrate stable frame-by-frame tracking even prior to T=5 fine-tuning.`,
      },
      ual: {
        title: "5. Probability Output & Uncertainty-Aware Loss (UAL · zoomnext.py:57-58)",
        body: "训练期以辅助项 L_UAL = 1 − |2p − 1|²（余弦热身 λ(t)）搭配主 BCE 损失惩罚 p ≈ 0.5 的模糊像素。推理期由概率图 p 计算输出极化分数 1 − |2p − 1|²（未校准）。",
        meta: `Local evaluation: Mean UAL = ${codMeanUal.toFixed(4)} on COD10K-TE (${codCount.toLocaleString()} imgs) and ${chamMeanUal.toFixed(4)} on CHAMELEON, yielding highly polarized outputs and flat Fβ / Em threshold curves.`,
      },
    };

    function showInspector(key) {
      const info = NODE_DOCS[key] || NODE_DOCS.triplet;
      nodes.forEach((n) => n.classList.toggle("active-node", n.dataset.node === key));
      inspector.innerHTML = `<h4>${escHtml(info.title)}</h4><p>${escHtml(info.body)}</p><div class="ins-meta">${escHtml(info.meta)}</div>`;
    }

    function setArchMode(mode) {
      const isVideo = mode === "video";
      btnImg.classList.toggle("active", !isVideo);
      btnVid.classList.toggle("active", isVideo);
      pill.classList.toggle("video-active", isVideo);
      tempMod.classList.toggle("active-video", isVideo);
      tempMod.classList.toggle("dormant", !isVideo);

      if (isVideo) {
        pill.textContent = "Configuration: T = 5 video instantiation (videoPvtV2B5 · DifferenceAwareOps active)";
        inputLbl.textContent = "Input: T = 5 video clip";
        if (encoderChip) encoderChip.textContent = "videoPvtV2B5 (Paper)";
        tempTitle.textContent = "DifferenceAwareOps（T=5 实例化 · 时序差分激活）";
        tempIn.setAttribute("marker-end", "url(#arrow-blue)");
        tempOut.setAttribute("marker-end", "url(#arrow-blue)");
        staticBypass.setAttribute("stroke", "#d1d5db");
        staticBypass.setAttribute("stroke-dasharray", "4 4");
        staticLbl.textContent = "Bypassed";
        showInspector("temporal");
      } else {
        pill.textContent = "Configuration: T = 1 static instantiation (DifferenceAwareOps identity pass-through)";
        inputLbl.textContent = "Input: T = 1 static image";
        if (encoderChip) encoderChip.textContent = "PVTv2-B2 / EffB4 / B1";
        tempTitle.textContent = "DifferenceAwareOps（当前为 T=1 恒等直通态）";
        tempIn.setAttribute("marker-end", "url(#arrow-muted)");
        tempOut.setAttribute("marker-end", "url(#arrow-muted)");
        staticBypass.setAttribute("stroke", "#1f2329");
        staticBypass.removeAttribute("stroke-dasharray");
        staticLbl.textContent = "T=1 恒等";
        showInspector("triplet");
      }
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

    setArchMode("image");
  }

  global.ZoomLabs = {
    initSpotSliderLab,
    initArchitectureAnimator,
  };
})(window);
