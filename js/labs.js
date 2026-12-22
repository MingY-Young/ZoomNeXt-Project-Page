/* ============================================================================
   ZoomNeXt Project Page — Interactive Labs:
   1) Spot-the-Camouflage Challenge + Multi-Backbone Split Slider + 2.5x Loupe
   2) Original Interactive SVG Conditional Routing Architecture Simulator
   3) Real-Time Client-Side Canvas Threshold (tau) & UAL Polarization Lab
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

    // Dim background to 32%, keep predicted foreground 100%, draw crisp 2px emerald contour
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
    // 2px contour detection on foreground boundary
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
            d[k] = 46;
            d[k + 1] = 229;
            d[k + 2] = 142;
          }
        }
      }
    }
    ctx.putImageData(imgData, 0, 0);
    return c;
  }

  /* --------------------------------------------------------------------------
     LAB 1: Spot-the-Camouflage Challenge + Multi-Backbone Reveal Slider + Loupe
     -------------------------------------------------------------------------- */
  function initSpotSliderLab(siteData) {
    const samples = siteData.slider_samples;
    if (!samples || !samples.length) return;

    const pillsEl = document.getElementById("slider-sample-pills");
    const layerSel = document.getElementById("slider-layer-select");
    const btnGuess = document.getElementById("btn-guess-mode");
    const btnLoupe = document.getElementById("btn-loupe-toggle");
    const btnReveal = document.getElementById("btn-slider-reveal");
    const bannerEl = document.getElementById("guess-banner");
    const statusText = document.getElementById("guess-status-text");
    const stageEl = document.getElementById("slider-stage");
    const leftCanvas = document.getElementById("slider-canvas-left");
    const rightCanvas = document.getElementById("slider-canvas-right");
    const clipEl = document.getElementById("slider-clip");
    const dividerEl = document.getElementById("slider-divider");
    const pinEl = document.getElementById("guess-pin");
    const loupeEl = document.getElementById("loupe-lens");
    const loupeCanvas = document.getElementById("loupe-canvas");
    const metaBar = document.getElementById("slider-meta-bar");

    let activeIdx = 0;
    let splitPct = 0; // Start at 0% revealed (100% left original) for eye challenge!
    let guessMode = true;
    let loupeOn = false;
    let dragging = false;
    let suppressStageClick = false;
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

    async function renderRightLayer() {
      if (!currentCache) return;
      const mySampleReq = sampleReqId;
      const myLayerReq = ++layerReqId;
      const cacheRef = currentCache;
      const layer = layerSel.value;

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
        bannerEl.className = "guess-banner miss";
        statusText.textContent = `右侧图层加载失败：${err.message}`;
      }
    }

    async function selectSample(idx) {
      activeIdx = idx;
      const reqId = ++sampleReqId;
      layerReqId++;
      const sample = samples[idx];
      Array.from(pillsEl.children).forEach((b, i) => b.classList.toggle("active", i === idx));

      pinEl.classList.add("hidden");
      bannerEl.className = "guess-banner";
      if (guessMode) {
        statusText.textContent = `【${sample.dataset_display} · ${sample.stem}】先别急着拉滑块：点击图像猜猜伪装目标在哪？（或直接拖动右侧手柄揭晓）`;
        setSplit(0);
      } else {
        statusText.textContent = `对比模式：拖动滑块对比左侧原图与右侧图层（当前：${sample.description}）。`;
        setSplit(52);
      }

      let origImg, pvImg, gtImg;
      try {
        [origImg, pvImg, gtImg] = await Promise.all([
          loadImage(sample.assets.input),
          loadImage(sample.assets.pvtv2b2),
          loadImage(sample.assets.gt),
        ]);
      } catch (err) {
        if (reqId !== sampleReqId) return;
        bannerEl.className = "guess-banner miss";
        statusText.textContent = `样本图像加载失败：${err.message}`;
        return;
      }
      if (reqId !== sampleReqId) return;

      const w = origImg.naturalWidth, h = origImg.naturalHeight;
      leftCanvas.width = w;
      leftCanvas.height = h;
      leftCanvas.getContext("2d").drawImage(origImg, 0, 0);

      let gtBuf = null;
      let spotlight = null;
      let pixelAccessOk = true;
      try {
        const pvBuf = extractGrayBuffer(pvImg);
        gtBuf = extractGrayBuffer(gtImg);
        spotlight = buildSpotlightImage(origImg, pvBuf.gray);
      } catch (_) {
        pixelAccessOk = false;
      }

      currentCache = { sample, w, h, origImg, gtBuf, spotlight, pixelAccessOk };
      await renderRightLayer();
      if (reqId !== sampleReqId) return;

      if (!pixelAccessOk) {
        bannerEl.className = "guess-banner miss";
        statusText.textContent =
          "当前为本地 file:// 离线打开模式，浏览器安全策略禁止 Canvas 像素读取；已自动降级为静态图层对比滑块（眼力像素判分与实时聚光合成请运行 python scripts/serve_preview.py 或访问 GitHub Pages）。";
        if (splitPct < 10) setSplit(52);
      }

      const m = sample.metrics_by_model;
      metaBar.innerHTML =
        `<div><strong>[${escHtml(sample.dataset_display)}] ${escHtml(sample.stem)}</strong> · ${escHtml(sample.description)}` +
        `${sample.role === "failure" ? ' <span class="fail-tag">失败案例</span>' : ""}</div>` +
        `<div class="toolbar-group">` +
        `<span class="meta-chip">原图 ${sample.width}×${sample.height}</span>` +
        `<span class="meta-chip">前景占比 ${(sample.fg_ratio * 100).toFixed(2)}%</span>` +
        `<span class="meta-chip">EffB1 IoU=${m.EffB1_ZoomNeXt.iou_05.toFixed(3)}</span>` +
        `<span class="meta-chip">EffB4 IoU=${m.EffB4_ZoomNeXt.iou_05.toFixed(3)}</span>` +
        `<span class="meta-chip">PVTv2-B2 IoU=${m.PvtV2B2_ZoomNeXt.iou_05.toFixed(3)}</span>` +
        `</div>`;
    }

    // Build sample selector pills
    samples.forEach((s, i) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `pill-btn${s.role === "failure" ? " is-fail" : ""}`;
      btn.textContent = `${s.dataset_display} · ${formatShortStem(s.stem)}${s.role === "failure" ? " (失败)" : ""}`;
      btn.addEventListener("click", () => selectSample(i));
      pillsEl.appendChild(btn);
    });

    layerSel.addEventListener("change", () => {
      renderRightLayer();
      if (splitPct < 5) setSplit(55);
    });

    btnGuess.addEventListener("click", () => {
      guessMode = !guessMode;
      btnGuess.classList.toggle("active", guessMode);
      if (guessMode) {
        setSplit(0);
        pinEl.classList.add("hidden");
        bannerEl.className = "guess-banner";
        statusText.textContent = "眼力挑战已开启：点击图像任意位置标出你发现的伪装目标！";
      } else {
        setSplit(52);
        statusText.textContent = "自由对比模式：左右拖动滑块即可实时揭晓。";
      }
    });

    btnLoupe.addEventListener("click", () => {
      loupeOn = !loupeOn;
      btnLoupe.classList.toggle("active", loupeOn);
      btnLoupe.textContent = `🔍 2.5× 放大镜：${loupeOn ? "开" : "关"}`;
      if (!loupeOn) loupeEl.classList.add("hidden");
    });

    btnReveal.addEventListener("click", () => setSplit(splitPct > 40 ? 100 : 55));

    // Slider drag & click-to-guess
    function updateFromClientX(clientX) {
      const rect = stageEl.getBoundingClientRect();
      const leftPct = Math.max(0, Math.min(100, ((clientX - rect.left) / rect.width) * 100));
      setSplit(100 - leftPct);
    }

    dividerEl.addEventListener("pointerdown", (ev) => {
      dragging = true;
      suppressStageClick = true;
      dividerEl.setPointerCapture(ev.pointerId);
      ev.stopPropagation();
    });
    dividerEl.addEventListener("click", (ev) => {
      ev.stopPropagation();
    });
    window.addEventListener("pointermove", (ev) => {
      if (dragging) updateFromClientX(ev.clientX);
    });
    window.addEventListener("pointerup", () => {
      if (dragging) {
        dragging = false;
        setTimeout(() => { suppressStageClick = false; }, 0);
      }
    });

    dividerEl.addEventListener("keydown", (ev) => {
      if (ev.key === "ArrowLeft") setSplit(splitPct + 5);
      if (ev.key === "ArrowRight") setSplit(splitPct - 5);
    });

    stageEl.addEventListener("click", (ev) => {
      if (!currentCache || dragging || suppressStageClick || ev.target.closest("#slider-divider")) return;
      const rect = stageEl.getBoundingClientRect();
      const rx = (ev.clientX - rect.left) / rect.width;
      const ry = (ev.clientY - rect.top) / rect.height;
      if (rx < 0 || rx > 1 || ry < 0 || ry > 1) return;

      if (guessMode && splitPct < 15 && currentCache.pixelAccessOk && currentCache.gtBuf) {
        const gx = Math.min(currentCache.gtBuf.width - 1, Math.max(0, Math.floor(rx * currentCache.gtBuf.width)));
        const gy = Math.min(currentCache.gtBuf.height - 1, Math.max(0, Math.floor(ry * currentCache.gtBuf.height)));
        const hit = currentCache.gtBuf.gray[gy * currentCache.gtBuf.width + gx] > 127;

        pinEl.style.left = `${rx * 100}%`;
        pinEl.style.top = `${ry * 100}%`;
        pinEl.className = `guess-pin ${hit ? "hit" : "miss"}`;
        bannerEl.className = `guess-banner ${hit ? "hit" : "miss"}`;
        statusText.textContent = hit
          ? `🎯 眼力惊人！你的点击坐标 (${gx}, ${gy}) 精准命中真实伪装目标！已自动拉起对照滑块，左右拖动查看 ZoomNeXt 的边界分割效果。`
          : `👀 差一点！坐标 (${gx}, ${gy}) 属于伪装背景。已自动拉开对照滑块，看看 ZoomNeXt 是如何揪出隐身目标的！`;
        setSplit(56);
      } else {
        updateFromClientX(ev.clientX);
      }
    });

    // 2.5x Optical Loupe synced across left/right split boundary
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
      lctx.fillStyle = "#0f172a";
      lctx.fillRect(0, 0, size, size);
      lctx.drawImage(srcCanvas, sx, sy, srcW, srcH, 0, 0, size, size);
    });
    stageEl.addEventListener("pointerleave", () => loupeEl.classList.add("hidden"));

    selectSample(0);
  }

  /* --------------------------------------------------------------------------
     LAB 2: Original Interactive SVG Architecture & Conditional Routing Simulator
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
    const tigerSample = siteData.slider_samples.find((s) => s.stem.includes("Tiger-2887"));

    if (mhsiuDivNote) {
      mhsiuDivNote.textContent = `siu_5 → siu_2 分工度提升 ${divGrowth.toFixed(2)}×`;
    }

    const NODE_DOCS = {
      triplet: {
        title: "① 共享三尺度输入金字塔（0.5× / 1.0× / 1.5×）",
        body: "模仿人类面对隐身生物时“拉近审视纹理、拉远把握全局”的观察策略，将主尺度 384×384 同步构建 192×192（0.5× 缩小）与 576×576（1.5× 放大）三路输入。",
        meta: `本机实验 3.1 固定权重敏感性实测：COD10K-TE 小目标 (<2%) 移除 1.5× 放大后 IoU 下降 ${codDropPp.toFixed(2)} pp（相对 −${codDropRel.toFixed(2)}%）；CAMO-TE 大目标 (>15%) 全开 1.5×3 下降 ${camoDropPp.toFixed(2)} pp（相对 −${camoDropRel.toFixed(2)}%）。`,
      },
      encoder: {
        title: "② 共享特征编码器（Shared Triplet Encoder）",
        body: "三路尺度共享同一骨干（官方 ICOD 权重含 PVTv2-B2 / EffB4 / EffB1，论文 VCOD 视频微调配置使用 videoPvtV2B5）提取多级特征，经 SimpleASPP 与 3×3 卷积压缩至统一 64 通道。",
        meta: `本机实测（GPU 驻留随机张量、CUDA 同步）：PVTv2-B2 (${pvtEff.params_decimal_m.toFixed(3)}M, ${pvtEff.gflops_flop_counter.toFixed(2)} GFLOPs) FP32 中位延迟 ${pvtEff.fp32.latency_median_ms.toFixed(2)} ms (${pvtEff.fp32.fps_median.toFixed(1)} FPS)，快于 EffB1 (${effB1Eff.fp32.latency_median_ms.toFixed(2)} ms)（骨干结构与 4/5 级解码同变）。`,
      },
      mhsiu: {
        title: "③ 多头尺度集成单元（MHSIU · layers.py:139-182）",
        body: "先对 1.5× 分支做 MaxPool + AvgPool 混合下采样、对 0.5× 分支双线性上采样；再经 initial_merge (1×1 Conv-BN-ReLU) 形成 3 个混合后的交互分支，由 M=4 个注意力头经 Softmax 逐像素加权聚合（与融合前 conv_s/m/l 独立响应分属不同阶段）。",
        meta: `本机实验 3.2 探针：CHAMELEON 76 张实测全部 4 层 Softmax 守恒误差 < 1e-5；4 头 L1 差异从 siu_5 (${siu5Div.toFixed(4)}) 单调增至 siu_2 (${siu2Div.toFixed(4)})，增长 ${divGrowth.toFixed(2)}×。`,
      },
      rgpu: {
        title: "④ 丰富粒度感知单元（RGPU · layers.py:78-136）",
        body: "模块内将通道扩展并切分为 G=6 组，各组使用独立实例化的卷积核沿通道级联交互，再由全局池化门控网络做通道调制；多级 RGPU 堆叠形成跨解码层的由粗到细演进（hmu_5 12² → hmu_2 96²）。",
        meta: "源码实现：RGPU 在构造时按 num_frames 实例化内部 DifferenceAwareOps(num_frames)（决定 LayerNorm/线性层/卷积维度，非单权重运行时热切）。",
      },
      temporal: {
        title: "⚡ 时序差分旁路（DifferenceAwareOps · layers.py:42-75）",
        body: "在构造参数 num_frames=1（ICOD 静态配置）时，forward 直接恒等返回输入（差分残差为零）；在 num_frames=5（VCOD 视频微调配置）时，对连续帧执行循环时序移位差分 X = shift(f̄) − f̄，经帧内多通道自注意力与 T×3×3 时序卷积扩散运动线索。",
        meta: "注：作者官方网盘未公开 MoCA-Mask 微调的 T=5 权重；实验 3.3 展示本机零样本 T=1 静态权重逐帧推理结果，stickinsect 序列的静态失败表现与论文引入时序差分的设计动机一致。",
      },
      ual: {
        title: "⑤ 概率输出与不确定性感知损失（UAL · zoomnext.py:57-58）",
        body: "主损失 BCE 搭配训练期辅助约束 L_UAL = 1 − |2p − 1|²（余弦热身 λ(t)），惩罚 p ≈ 0.5 的模糊预测。推理期可直接由概率图 p 计算输出极化分数 1 − |2p − 1|²（未校准）。",
        meta: `本机实测：PVTv2-B2 在 COD10K-TE (${codCount.toLocaleString()} 张) 平均 UAL 极化分数为 ${codMeanUal.toFixed(4)}；但失败案例 Tiger-2887 (IoU=${tigerSample ? tigerSample.metrics_by_model.PvtV2B2_ZoomNeXt.iou_05.toFixed(3) : "0.073"}, Mean UAL=${tigerSample ? tigerSample.metrics_by_model.PvtV2B2_ZoomNeXt.mean_ual.toFixed(4) : "0.0046"}) 说明低极化分数可与严重漏检并存。`,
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
        pill.textContent = "示意配置：T = 5 视频实例化（videoPvtV2B5 · DifferenceAwareOps 启用移位差分与时序卷积）";
        inputLbl.textContent = "输入张量：T=5 连续帧片段";
        if (encoderChip) encoderChip.textContent = "videoPvtV2B5 (论文)";
        tempTitle.textContent = "⚡ 时序差分旁路（DifferenceAwareOps · T=5 实例化激活）";
        tempIn.setAttribute("marker-end", "url(#arrow-amber)");
        tempOut.setAttribute("marker-end", "url(#arrow-amber)");
        staticBypass.setAttribute("stroke", "#cbd5e1");
        staticBypass.setAttribute("stroke-dasharray", "4 4");
        staticLbl.textContent = "旁路绕行";
        showInspector("temporal");
      } else {
        pill.textContent = "示意配置：T = 1 静态实例化（DifferenceAwareOps 恒等返回，零时序计算）";
        inputLbl.textContent = "输入张量：1 帧静态图";
        if (encoderChip) encoderChip.textContent = "PVTv2-B2 / EffB4 / B1";
        tempTitle.textContent = "⚡ 时序差分旁路（DifferenceAwareOps · 当前为 T=1 恒等态）";
        tempIn.setAttribute("marker-end", "url(#arrow-muted)");
        tempOut.setAttribute("marker-end", "url(#arrow-muted)");
        staticBypass.setAttribute("stroke", "#0f766e");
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

  /* --------------------------------------------------------------------------
     LAB 3: Real-Time Client-Side Canvas Threshold (tau) & UAL Lab
     -------------------------------------------------------------------------- */
  function initThresholdCanvasLab(siteData) {
    const samples = siteData.slider_samples;
    if (!samples || !samples.length) return;

    const pillsEl = document.getElementById("thr-sample-pills");
    const btnErr = document.getElementById("thr-view-error");
    const btnOvl = document.getElementById("thr-view-overlay");
    const btnSweep = document.getElementById("thr-sweep-btn");
    const slider = document.getElementById("thr-slider");
    const valDisp = document.getElementById("thr-val-display");
    const u8Disp = document.getElementById("thr-u8-display");
    const metricsStrip = document.getElementById("thr-metrics-strip");
    const cInput = document.getElementById("thr-canvas-input");
    const cErr = document.getElementById("thr-canvas-error");
    const cUal = document.getElementById("thr-canvas-ual");
    const midHeader = document.getElementById("thr-mid-header");
    const footInput = document.getElementById("thr-foot-input");
    const footUal = document.getElementById("thr-foot-ual");
    const curveBox = document.getElementById("thr-live-curve");
    const verifyBadge = document.getElementById("thr-verify-badge");
    const offlineNotice = document.getElementById("thr-offline-notice");
    const sectionEl = document.getElementById("threshold-lab");

    let viewMode = "error"; // "error" | "overlay"
    let state = null;
    let sweepTimer = null;
    let sampleReqId = 0;

    function stopSweep() {
      if (sweepTimer) {
        clearInterval(sweepTimer);
        sweepTimer = null;
        btnSweep.textContent = "▶ 扫描 τ";
        btnSweep.classList.remove("active");
      }
    }

    function setControlsEnabled(enabled) {
      slider.disabled = !enabled;
      btnErr.disabled = !enabled;
      btnOvl.disabled = !enabled;
      btnSweep.disabled = !enabled;
      document.querySelectorAll(".thr-quick-btns .btn-mini").forEach((b) => { b.disabled = !enabled; });
    }

    function renderAtThreshold(thrU8) {
      if (!state) return;
      const tau = thrU8 / 255.0;
      valDisp.textContent = `τ = ${tau.toFixed(2)}`;
      u8Disp.textContent = `(uint8 ≥ ${thrU8})`;

      const tp = state.tpCurve[thrU8];
      const fp = state.fpCurve[thrU8];
      const fn = state.fnCurve[thrU8];
      const iou = state.iouCurve[thrU8];
      const f1 = state.f1Curve[thrU8];
      const prec = tp + fp > 0 ? tp / (tp + fp) : (fn === 0 ? 1.0 : 0.0);
      const rec = tp + fn > 0 ? tp / (tp + fn) : 1.0;

      metricsStrip.innerHTML =
        `<div class="thr-stat"><div class="thr-stat-val">${iou.toFixed(4)}</div><div class="thr-stat-lbl">实时 IoU(τ)</div></div>` +
        `<div class="thr-stat"><div class="thr-stat-val">${f1.toFixed(4)}</div><div class="thr-stat-lbl">实时 F1 / Dice(τ)</div></div>` +
        `<div class="thr-stat"><div class="thr-stat-val">${prec.toFixed(4)}</div><div class="thr-stat-lbl">精确率 Precision</div></div>` +
        `<div class="thr-stat"><div class="thr-stat-val">${rec.toFixed(4)}</div><div class="thr-stat-lbl">召回率 Recall</div></div>` +
        `<div class="thr-stat"><div class="thr-stat-val">${state.mae.toFixed(4)}</div><div class="thr-stat-lbl">全图 MAE (连续)</div></div>`;

      // Render middle canvas live
      const { w, h, prob, gt, origRGBA } = state;
      const ctx = cErr.getContext("2d");
      const out = state.outImgData;
      const d = out.data;

      if (viewMode === "error") {
        for (let i = 0; i < w * h; i++) {
          const p = prob[i] >= thrU8;
          const g = gt[i] > 127;
          const k = i * 4;
          if (p && g) { d[k] = 46; d[k + 1] = 204; d[k + 2] = 113; }       // TP green
          else if (p && !g) { d[k] = 231; d[k + 1] = 76; d[k + 2] = 60; }  // FP red
          else if (!p && g) { d[k] = 52; d[k + 1] = 152; d[k + 2] = 219; } // FN blue
          else { d[k] = 22; d[k + 1] = 27; d[k + 2] = 34; }                // TN dark slate
          d[k + 3] = 255;
        }
      } else {
        for (let i = 0; i < w * h; i++) {
          const p = prob[i] >= thrU8;
          const g = gt[i] > 127;
          const k = i * 4;
          let r = origRGBA[k], gr = origRGBA[k + 1], b = origRGBA[k + 2];
          if (p && g) { r = r * 0.55 + 46 * 0.45; gr = gr * 0.55 + 204 * 0.45; b = b * 0.55 + 113 * 0.45; }
          else if (p && !g) { r = r * 0.45 + 231 * 0.55; gr = gr * 0.45 + 76 * 0.55; b = b * 0.45 + 60 * 0.55; }
          else if (!p && g) { r = r * 0.45 + 52 * 0.55; gr = gr * 0.45 + 152 * 0.55; b = b * 0.45 + 219 * 0.55; }
          else { r *= 0.42; gr *= 0.42; b *= 0.42; }
          d[k] = r; d[k + 1] = gr; d[k + 2] = b; d[k + 3] = 255;
        }
      }
      ctx.putImageData(out, 0, 0);
      global.ZoomCharts.renderLiveThresholdCurve(curveBox, state.iouCurve, state.f1Curve, thrU8);
    }

    async function loadSample(idx) {
      stopSweep();
      const reqId = ++sampleReqId;
      const s = samples[idx];
      Array.from(pillsEl.children).forEach((b, i) => b.classList.toggle("active", i === idx));

      let origImg, pvImg, gtImg, ualImg, staticErrImg;
      try {
        [origImg, pvImg, gtImg, ualImg, staticErrImg] = await Promise.all([
          loadImage(s.assets.input),
          loadImage(s.assets.pvtv2b2),
          loadImage(s.assets.gt),
          loadImage(s.assets.ual),
          loadImage(s.assets.error),
        ]);
      } catch (err) {
        if (reqId !== sampleReqId) return;
        state = null;
        if (offlineNotice) {
          offlineNotice.classList.remove("hidden");
          offlineNotice.textContent = `阈值实验室图像加载失败：${err.message}`;
        }
        return;
      }
      if (reqId !== sampleReqId) return;

      const w = origImg.naturalWidth, h = origImg.naturalHeight;
      cInput.width = w; cInput.height = h;
      cInput.getContext("2d").drawImage(origImg, 0, 0);

      cUal.width = w; cUal.height = h;
      cUal.getContext("2d").drawImage(ualImg, 0, 0);

      cErr.width = w; cErr.height = h;

      let origRGBA, prob, gt;
      try {
        origRGBA = cInput.getContext("2d", { willReadFrequently: true }).getImageData(0, 0, w, h).data;
        prob = extractGrayBuffer(pvImg).gray;
        gt = extractGrayBuffer(gtImg).gray;
      } catch (_) {
        // Graceful offline file:// degradation: show pre-rendered τ=0.50 error map & archive metrics
        state = null;
        setControlsEnabled(false);
        cErr.getContext("2d").drawImage(staticErrImg, 0, 0, w, h);
        const pm = s.metrics_by_model.PvtV2B2_ZoomNeXt;
        if (offlineNotice) {
          offlineNotice.classList.remove("hidden");
          offlineNotice.textContent =
            "当前为本地 file:// 离线模式，浏览器安全策略禁止 Canvas 读取图像像素，已降级展示预渲染 τ=0.50 误差图与归档指标；运行 python scripts/serve_preview.py --port 8080 或通过 GitHub Pages 打开即可解锁 256 级实时阈值计算。";
        }
        valDisp.textContent = "τ = 0.50 (静态预渲染)";
        u8Disp.textContent = "(file:// 离线降级)";
        metricsStrip.innerHTML =
          `<div class="thr-stat"><div class="thr-stat-val">${pm.iou_05.toFixed(4)}</div><div class="thr-stat-lbl">归档 IoU@0.50</div></div>` +
          `<div class="thr-stat"><div class="thr-stat-val">${pm.mae.toFixed(4)}</div><div class="thr-stat-lbl">归档 MAE</div></div>` +
          `<div class="thr-stat"><div class="thr-stat-val">${pm.mean_ual.toFixed(4)}</div><div class="thr-stat-lbl">归档 Mean UAL</div></div>` +
          `<div class="thr-stat"><div class="thr-stat-val">${(s.fg_ratio * 100).toFixed(2)}%</div><div class="thr-stat-lbl">前景面积占比</div></div>` +
          `<div class="thr-stat"><div class="thr-stat-val">HTTP 解锁</div><div class="thr-stat-lbl">256 级实时扫描</div></div>`;
        footInput.textContent = `[${s.dataset_display}] ${s.stem} (${w}×${h}, FG=${(s.fg_ratio * 100).toFixed(2)}%)`;
        footUal.textContent = `Mean UAL = ${pm.mean_ual.toFixed(4)} (Inferno 0–1)`;
        verifyBadge.textContent = "file:// 离线降级：使用预渲染 τ=0.50 静态误差图";
        curveBox.innerHTML = `<p class="card-note">实时 256 阈值曲线需 HTTP 同源读取像素（运行 <code>python scripts/serve_preview.py --port 8080</code>）。</p>`;
        return;
      }

      if (offlineNotice) offlineNotice.classList.add("hidden");
      setControlsEnabled(true);
      const outImgData = cErr.getContext("2d").createImageData(w, h);

      // Single O(N) pass builds exact 256-threshold curves + MAE in <2ms!
      const histFg = new Uint32Array(256);
      const histBg = new Uint32Array(256);
      let totalFg = 0;
      let absErrSum = 0;
      for (let i = 0; i < w * h; i++) {
        const pv = prob[i];
        const isFg = gt[i] > 127;
        if (isFg) {
          histFg[pv]++;
          totalFg++;
          absErrSum += 1.0 - pv / 255.0;
        } else {
          histBg[pv]++;
          absErrSum += pv / 255.0;
        }
      }
      const tpCurve = new Uint32Array(256);
      const fpCurve = new Uint32Array(256);
      const fnCurve = new Uint32Array(256);
      const iouCurve = new Float64Array(256);
      const f1Curve = new Float64Array(256);
      let cumTp = 0, cumFp = 0;
      for (let t = 255; t >= 0; t--) {
        cumTp += histFg[t];
        cumFp += histBg[t];
        const fn = totalFg - cumTp;
        tpCurve[t] = cumTp;
        fpCurve[t] = cumFp;
        fnCurve[t] = fn;
        const union = cumTp + cumFp + fn;
        iouCurve[t] = union > 0 ? cumTp / union : 1.0;
        const denom = 2 * cumTp + cumFp + fn;
        f1Curve[t] = denom > 0 ? (2 * cumTp) / denom : 1.0;
      }

      const mae = absErrSum / (w * h);
      const jsonIou = s.metrics_by_model.PvtV2B2_ZoomNeXt.iou_05;
      const diff = Math.abs(iouCurve[128] - jsonIou);

      state = { sample: s, w, h, prob, gt, origRGBA, outImgData, tpCurve, fpCurve, fnCurve, iouCurve, f1Curve, mae };
      footInput.textContent = `[${s.dataset_display}] ${s.stem} (${w}×${h}, FG=${(s.fg_ratio * 100).toFixed(2)}%)`;
      footUal.textContent = `Mean UAL = ${s.metrics_by_model.PvtV2B2_ZoomNeXt.mean_ual.toFixed(4)} (Inferno 0–1)`;
      verifyBadge.textContent = `✓ 浏览器 τ=0.50 实时算得 IoU=${iouCurve[128].toFixed(4)} vs 归档 JSON=${jsonIou.toFixed(4)} (差=${diff.toExponential(1)})`;

      slider.value = "128";
      renderAtThreshold(128);
    }

    samples.forEach((s, i) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `pill-btn${s.role === "failure" ? " is-fail" : ""}`;
      btn.textContent = `${s.dataset_display} · ${formatShortStem(s.stem)}${s.role === "failure" ? " (失败)" : ""}`;
      btn.addEventListener("click", () => loadSample(i));
      pillsEl.appendChild(btn);
    });

    slider.addEventListener("input", () => {
      stopSweep();
      renderAtThreshold(parseInt(slider.value, 10));
    });

    document.querySelectorAll(".thr-quick-btns .btn-mini").forEach((b) => {
      b.addEventListener("click", () => {
        stopSweep();
        const t = parseInt(b.dataset.thr, 10);
        slider.value = String(t);
        renderAtThreshold(t);
      });
    });

    btnErr.addEventListener("click", () => {
      viewMode = "error";
      btnErr.classList.add("active");
      btnOvl.classList.remove("active");
      midHeader.textContent = "实时二值误差诊断 (绿=TP / 红=FP / 蓝=FN / 灰=TN)";
      renderAtThreshold(parseInt(slider.value, 10));
    });
    btnOvl.addEventListener("click", () => {
      viewMode = "overlay";
      btnOvl.classList.add("active");
      btnErr.classList.remove("active");
      midHeader.textContent = "原图半透明叠加视图 (绿=命中 / 红=误检 / 蓝=漏检)";
      renderAtThreshold(parseInt(slider.value, 10));
    });

    btnSweep.addEventListener("click", () => {
      if (!state) return;
      if (sweepTimer) { stopSweep(); return; }
      btnSweep.textContent = "⏸ 暂停扫描";
      btnSweep.classList.add("active");
      let t = parseInt(slider.value, 10) || 0;
      sweepTimer = setInterval(() => {
        t = (t + 5) % 256;
        slider.value = String(t);
        renderAtThreshold(t);
      }, 60);
    });

    document.addEventListener("visibilitychange", () => {
      if (document.hidden) stopSweep();
    });
    if ("IntersectionObserver" in window && sectionEl) {
      const obs = new IntersectionObserver((entries) => {
        if (entries.some((en) => !en.isIntersecting)) stopSweep();
      }, { threshold: 0.05 });
      obs.observe(sectionEl);
    }

    // Default to index 1 (camourflage_00478) or 0 (animal-71)
    loadSample(1);
  }

  global.ZoomLabs = {
    initSpotSliderLab,
    initArchitectureAnimator,
    initThresholdCanvasLab,
  };
})(window);
