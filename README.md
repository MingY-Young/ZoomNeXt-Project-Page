# ZoomNeXt Project Page

本站为 ZoomNeXt（IEEE TPAMI 2024）的独立课程复现项目主页，展示官方公开 7 套静态权重中的 3 套（`EffB1`、`EffB4`、`PVTv2-B2`）在四大 ICOD 基准上的本地推理复核、4 视图交互式方法架构（Fig. 2–4 & Eq. 2）、固定权重多尺度推理干预、MHSIU/RGPU 内部探针以及 3 条精选 CAD 零样本逐帧对比视频。

## 本地预览

在 `ZoomNeXt-Page` 根目录运行以下命令，然后打开终端打印的本地地址，默认是 `http://127.0.0.1:8080/`。

```powershell
python scripts/serve_preview.py --port 8080
```

预览服务器只使用 Python 3.10+ 标准库。通过 HTTP 预览可完整启用视频字节范围拖动与前端 Canvas `Spotlight` 聚光合成（直接双击 `index.html` 以 `file://` 打开时，站点自动读取 `data/site_data.js` 并将依赖像素读回的 `Spotlight` 图层安全降级为 `PVTv2-B2` 灰度概率图对比）。`--port 0` 会自动选用空闲端口。用 `Ctrl+C` 关闭服务器。

> 注：`data/site_data.json` 中视频元数据字段 `size_mb` 为二进制 MiB 口径（`size_bytes / 1024²`，前端界面统一标注为 `MiB`）。

## 目录结构

| 路径 | 内容 |
| --- | --- |
| `index.html`、`css/`、`js/` | 页面、样式和交互逻辑 |
| `data/site_data.json` | 指标、样本和素材链接 |
| `data/site_data.js` | 同一份数据的离线加载入口，赋值给全局变量 `window.ZOOMNEXT_SITE_DATA` |
| `assets/` | 滑块样本、推理干预、机制图、视频与海报 |
| `scripts/` | 数据打包、本地预览和自动校验 |
| `.nojekyll` | 让 GitHub Pages 直接发布静态文件 |

## 重建与校验

课程电脑上，在站点根目录运行以下命令。

```powershell
& 'D:\anaconda3\envs\zoomnext\python.exe' -B scripts/build_site_data.py
& 'D:\anaconda3\envs\zoomnext\python.exe' -B scripts/verify_site.py
```

两个脚本默认从站点的上一级目录读取同级的 `ZoomNeXt`、`stage2_reproduction` 与 `stage3_experiments`。若源目录放在别处，给两个命令都加上 `--source-dir <源目录的共同父目录>`。重建仅打包页面展示的成功样例素材，逐字节复制并检查 SHA-256，同时自动清理 `assets/` 下的旧残留文件与空目录。校验会对照实验源数据及文件、检查已有前端的本地静态链接，并启动随机端口实测 JSON 加载和 MP4 的 HTTP 字节范围响应。预览与发布只需要已生成的站点目录。

## 发布到 GitHub Pages

1. 在 GitHub 新建空仓库。在 `ZoomNeXt-Page` 根目录提交站点文件，包括 `assets/`、`data/` 和 `.nojekyll`，把 `main` 分支推送到新仓库。首次初始化仓库时可运行以下命令，将示例地址替换为新仓库地址。

   ```powershell
   git init -b main
   git add --all
   git commit -m "Add ZoomNeXt project page"
   git remote add origin https://github.com/OWNER/REPO.git
   git push -u origin main
   ```

2. 在仓库的 **Settings → Pages** 中，将 **Source** 设为 **Deploy from a branch**，选择 **main** 与 **/(root)**，再点 **Save**。 [GitHub Pages 官方配置指南](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)
3. 等待 Pages 部署成功，从 Pages 设置点击 **Visit site**，打开页面确认样本图和视频可以加载。
