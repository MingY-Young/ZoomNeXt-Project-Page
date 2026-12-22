"""Compile the Stage 2/3 ZoomNeXt results into a self-contained static site."""

import argparse
from collections import Counter
from datetime import datetime, timezone
from decimal import Decimal
import hashlib
import json
from pathlib import Path
import re
import shutil
import struct
from tempfile import NamedTemporaryFile


SITE_ROOT = Path(__file__).resolve().parents[1]
SCHEMA_VERSION = "zoomnext_page_data_v1.0"
JS_PREFIX = "window.ZOOMNEXT_SITE_DATA = "
JSON_LIMIT = 200_000
VIDEO_LIMIT = 15_000_000
ASSET_COUNTS = {
    "slider": 56,
    "intervention": 32,
    "mechanism": 132,
    "videos": 8,
    "grids": 6,
}
MODELS = ("EffB1_ZoomNeXt", "EffB4_ZoomNeXt", "PvtV2B2_ZoomNeXt")
DATASETS = ("chameleon", "camo_te", "cod10k_te", "nc4k")
SLIDER_FIELDS = (
    "sample_id", "dataset", "dataset_display", "role", "description",
    "display_location", "stem", "width", "height", "fg_ratio", "metrics_by_model",
)
INTERVENTION_FIELDS = (
    "dataset", "dataset_display", "stem", "tag_zh", "width", "height",
    "fg_ratio_pct", "metrics_by_condition",
)
MECHANISM_FIELDS = (
    "sample_id", "dataset", "dataset_display", "stem", "tag_zh", "width", "height",
    "iou_05", "siu5_head_diversity_l1", "siu5_mean_branch_weights_4x3",
)
EFFICIENCY_FIELDS = (
    "params_exact", "params_decimal_m", "gflops_flop_counter", "gmacs_approx",
    "fp32", "fp16_amp",
)
ICOD_FIELDS = (
    "num_images", "metrics_raw", "metrics_3dp", "ual_stats",
    "size_stratified", "curves_65pt",
)
CURVES = {"thresholds", "em", "fmeasure", "precision", "recall"}
VIDEO_FIELDS = ("seq", "title_zh", "note_zh", "fps", "mean_nonempty_iou_05")
FFPROBE_FIELDS = (
    "nb_frames", "codec", "pix_fmt", "duration_sec", "size_bytes", "size_mb",
    "width", "height",
)
GRID_LABELS = {
    "backbone_comparison_grid": (
        "三种骨干网络的静态伪装目标检测对比",
        "展示 EffB1、EffB4 与 PVTv2-B2 在代表性 ICOD 图像上的预测和真值。",
    ),
    "ual_and_failure_grid": (
        "UAL 输出极化图（未校准）与定位误差",
        "并排展示未校准 UAL 输出极化热图、二值定位误差与代表性失败案例。",
    ),
    "zoom_intervention_grid": (
        "多尺度推理干预",
        "固定官方权重，比较 4 组样本在 5 种推理条件下的预测。",
    ),
    "mhsiu_4head_attention_grid": (
        "MHSIU 四头交互分支注意力",
        "可视化 siu_5 的四个注意力头在经 initial_merge 混合后的三个交互分支上的空间权重。",
    ),
    "rgpu_feature_evolution_grid": (
        "RGPU 特征演化",
        "可视化 hmu_5 到 hmu_2 的特征响应。",
    ),
    "cad_video_keyframes_grid": (
        "CAD 视频关键帧",
        "展示静态 PVTv2-B2 权重对四段 CAD 序列逐帧推理的结果。",
    ),
}


def read_json(path):
    return json.loads(path.read_text(encoding="utf-8-sig"))


def select(record, fields):
    return {name: record[name] for name in fields}


def project_path(root, relative):
    """Resolve a portable relative path and enforce its root, including symlinks."""
    relative = relative.removeprefix("./")
    parts = relative.split("/")
    if any(part in {"", ".", ".."} for part in parts) or any(
        char in relative for char in ":\\?#%"
    ):
        raise ValueError(f"Invalid project path: {relative}")
    path = root.joinpath(*parts)
    if not path.resolve().is_relative_to(root.resolve()):
        raise ValueError(f"Path escapes its project: {relative}")
    return path


def sha256(path):
    digest = hashlib.sha256()
    with path.open("rb") as stream:
        for block in iter(lambda: stream.read(1024 * 1024), b""):
            digest.update(block)
    return digest.hexdigest()


def png_dimensions(path):
    with path.open("rb") as stream:
        header = stream.read(24)
    if len(header) != 24 or header[:16] != b"\x89PNG\r\n\x1a\n\x00\x00\x00\x0dIHDR":
        raise ValueError(f"Missing PNG IHDR: {path}")
    return struct.unpack(">II", header[16:24])


def map_paths(value, transform):
    if isinstance(value, dict):
        return {key: map_paths(item, transform) for key, item in value.items()}
    if isinstance(value, list):
        return [map_paths(item, transform) for item in value]
    return transform(value)


class AssetPlan:
    def __init__(self, source_root):
        self.source_root = source_root
        self.files = {}
        self.destination_names = set()

    def add(self, source_rel, directory):
        source = project_path(self.source_root, source_rel)
        if not source.is_file():
            raise FileNotFoundError(source)
        url = f"./assets/{directory}/{source.name}"
        project_path(SITE_ROOT, url)
        if url.casefold() in self.destination_names:
            raise ValueError(f"Duplicate asset destination: {url}")
        if source.suffix.lower() == ".mp4" and source.stat().st_size >= VIDEO_LIMIT:
            raise ValueError(f"Video reaches the {VIDEO_LIMIT:,} B limit: {source}")
        self.destination_names.add(url.casefold())
        self.files[url] = source
        return url

    def sample_assets(self, source, manifest, stage_dir, destination, expected_count):
        paths = map_paths(source["web_assets_rel"], lambda path: f"{stage_dir}/{path}")
        if paths != manifest["assets"]:
            raise ValueError(f"Sample asset paths disagree with manifest: {source['stem']}")
        for key in source.keys() & manifest.keys():
            if source[key] != manifest[key]:
                raise ValueError(f"Sample field {key} differs in manifest: {source['stem']}")
        before = len(self.files)
        result = map_paths(paths, lambda path: self.add(path, destination))
        if len(self.files) - before != expected_count:
            raise ValueError(f"Wrong asset count in sample: {source['stem']}")
        return result


def paper_metadata(source_root):
    readme = (source_root / "ZoomNeXt" / "README.md").read_text(encoding="utf-8")
    bibtex = re.search(r"^```bibtex\s*\n(@ARTICLE\s*\{ZoomNeXt,\n.*?)\n```", readme, re.M | re.S)
    if bibtex is None:
        raise ValueError("Official ZoomNeXt BibTeX block missing from README")
    return {
        "title": "ZoomNeXt: A Unified Collaborative Pyramid Network for Camouflaged Object Detection",
        "authors": ["Youwei Pang", "Xiaoqi Zhao", "Tian-Zhu Xiang", "Lihe Zhang", "Huchuan Lu"],
        "affiliations": "Dalian University of Technology · Inception Institute of Artificial Intelligence (IIAI) / G42",
        "venue": "IEEE Transactions on Pattern Analysis and Machine Intelligence (TPAMI), Vol. 46, No. 12, pp. 9205–9220, Dec. 2024",
        "doi": "10.1109/TPAMI.2024.3417329",
        "doi_url": "https://doi.org/10.1109/TPAMI.2024.3417329",
        "arxiv_url": "https://arxiv.org/abs/2310.20208",
        "github_url": "https://github.com/lartpang/ZoomNeXt",
        "drive_url": "https://drive.google.com/drive/folders/1Hp3GIqossOrJYs3bRzJICujMKbZy4WxO",
        "bibtex": bibtex.group(1),
    }


def compile_icod(stage2):
    reference = stage2["paper_icod_reference"]
    inventory = stage2["icod_inventory"]
    labels = stage2["models"]
    datasets = [
        {"id": ds, "label": stage2["dataset_labels"][ds],
         "num_images": inventory["dataset_image_counts"][ds]}
        for ds in DATASETS
    ]
    models = [
        {"model_name": name, "short_label": labels[name],
         "display_label": f"ZoomNeXt (本地复现 · {labels[name]})",
         "reference_source": reference[name]["source"]}
        for name in MODELS
    ]
    results = {}
    for name in MODELS:
        results[name] = {}
        for dataset in datasets:
            ds = dataset["id"]
            result = select(stage2["icod_results"][name][ds], ICOD_FIELDS)
            if result["num_images"] != dataset["num_images"]:
                raise ValueError(f"ICOD inventory mismatch: {name}/{ds}")
            curves = result["curves_65pt"]
            if curves.keys() != CURVES or any(len(values) != 65 for values in curves.values()):
                raise ValueError(f"Invalid 65-point curves: {name}/{ds}")
            result["paper_ref"] = reference[name]["datasets"][ds]
            result["delta_3dp"] = {
                metric: float(round(Decimal(str(result["metrics_3dp"][metric])) - Decimal(str(value)), 3))
                for metric, value in result["paper_ref"].items()
            }
            results[name][ds] = result

    return {
        "models": models,
        "datasets": datasets,
        "results": results,
        "inventory": inventory,
        "batchsize_diag": stage2["batchsize_minmax_diagnostic"],
    }


def compile_cad(stage2):
    models = {
        name: {
            f"{subset}_{precision}": stage2["cad_zero_shot_t1"][name][f"{subset}_sequence_avg"][precision]
            for subset in ("nonempty_181", "all_191")
            for precision in ("raw", "3dp")
        }
        for name in MODELS
    }
    return {"models": models, "paper_ref": stage2["paper_cad_reference"]}


def compile_samples(records, entries, assets, stage_dir, name, fields, count, per_sample):
    if len(records) != count or len(entries) != count:
        raise ValueError(f"Wrong sample count in {name}")
    samples = []
    for source, manifest in zip(records, entries, strict=True):
        directory = name
        if name == "intervention":
            directory += f"/{source['dataset']}_{source['stem']}"
        elif name == "mechanism":
            directory += f"/{source['sample_id']}"
        sample = select(source, fields)
        sample["assets"] = assets.sample_assets(source, manifest, stage_dir, directory, per_sample)
        samples.append(sample)
    return samples


def compile_videos(exp3, manifest, assets):
    videos = []
    stage_dir = "stage3_experiments"
    for source, entry in zip(exp3["videos"], manifest["cad_demo_videos"], strict=True):
        video = select(source, VIDEO_FIELDS)
        video.update(select(source["ffprobe"], FFPROBE_FIELDS))
        for field in ("video", "poster"):
            video[field] = f"{stage_dir}/{source[f'{field}_rel']}"
        if video != entry:
            raise ValueError(f"Video metadata disagrees with manifest: {source['seq']}")
        for field in ("video", "poster"):
            video[field] = assets.add(video[field], "videos")
        if video["size_bytes"] != assets.files[video["video"]].stat().st_size:
            raise ValueError(f"Video size disagrees with ffprobe: {source['seq']}")
        video["is_failure_demo"] = source["seq"] == "stickinsect"
        videos.append(video)
    result = select(exp3, (
        "inference_mode", "total_frames_rendered", "total_stage2_verified_frames",
        "total_stage2_pixel_diffs",
    ))
    result["videos"] = videos
    totals = {
        "total_frames_rendered": sum(video["nb_frames"] for video in videos),
        "total_stage2_verified_frames": sum(row["stage2_pixel_verified_frames"] for row in exp3["videos"]),
        "total_stage2_pixel_diffs": sum(row["stage2_pixel_diff_count"] for row in exp3["videos"]),
    }
    if totals != select(result, totals):
        raise ValueError("CAD video totals disagree with individual video records")
    return result


def compile_grids(stage2, stage3, manifest, assets):
    grids = []
    for group, stage, stage_dir in (
        ("stage2", 2, "stage2_reproduction"),
        ("stage3", 3, "stage3_experiments"),
    ):
        sources = stage3["display_metadata"][f"{group}_visual_grids"]
        if sources != manifest["visual_grids"][group]:
            raise ValueError(f"Grid paths disagree with manifest: {group}")
        for grid_id, relative in sources.items():
            if not relative.startswith(f"{stage_dir}/"):
                raise ValueError(f"Grid is outside {stage_dir}: {relative}")
            if stage == 2 and relative != f"{stage_dir}/{stage2['visuals'][grid_id]}":
                raise ValueError(f"Grid disagrees with Stage 2 results: {grid_id}")
            src = assets.add(relative, "grids")
            path = assets.files[src]
            width, height = png_dimensions(path)
            title, caption = GRID_LABELS[grid_id]
            grids.append({
                "id": grid_id, "stage": stage, "title_zh": title, "caption_zh": caption,
                "src": src, "width": width, "height": height, "size_bytes": path.stat().st_size,
            })
    return grids


def compute_kpis(icod, exp1, exp2, exp3):
    inventory = icod["inventory"]
    records = sum(dataset["num_images"] for dataset in icod["datasets"])
    predictions = sum(
        result["num_images"] for datasets in icod["results"].values() for result in datasets.values()
    )
    if records != inventory["evaluation_records"] or predictions != inventory["verified_prediction_count"]:
        raise ValueError("ICOD inventory totals disagree with individual results")
    deltas = [
        delta
        for datasets in icod["results"].values()
        for result in datasets.values()
        for delta in result["delta_3dp"].values()
    ]
    conditions = exp1["results"]["PvtV2B2_ZoomNeXt"]["cod10k_te"]
    full, no_zoom_in = (
        conditions[key]["size_stratified"]["small_lt2pct"]["mean_iou_05_raw"]
        for key in ("full_triplet_05_10_15", "no_zoom_in_05_10_10")
    )
    diversity = exp2["chameleon_76_stage_statistics"]
    growth = diversity["siu_2"]["mean_head_diversity_l1"] / diversity["siu_5"]["mean_head_diversity_l1"]
    return {
        "total_icod_predictions": predictions,
        "total_icod_records": records,
        "unique_icod_images": inventory["unique_images"],
        "official_cells_exact_match": deltas.count(0.0),
        "official_cells_total": len(deltas),
        "cod10k_small_zoomin_drop_pct": round((full - no_zoom_in) * 100, 2),
        "mhsiu_head_div_growth_ratio": round(growth, 2),
        "total_video_frames": exp3["total_frames_rendered"],
        "video_count": len(exp3["videos"]),
    }


def compile_site(source_root, generated_at):
    stage2_dir, stage3_dir = "stage2_reproduction", "stage3_experiments"
    stage2_path = f"{stage2_dir}/stage2_metrics.json"
    stage3_path = f"{stage3_dir}/stage3_summary.json"
    stage2 = read_json(source_root / stage2_path)
    stage3 = read_json(source_root / stage3_path)
    manifest = read_json(source_root / stage3_dir / "stage4_web_manifest.json")
    if manifest["sources"] != {
        "stage2_metrics_rel": stage2_path, "stage3_summary_rel": stage3_path,
    }:
        raise ValueError("Unexpected experiment sources in the Stage 4 manifest")

    assets = AssetPlan(source_root)
    slider = compile_samples(
        stage2["representative_samples"], manifest["interactive_slider_samples"], assets,
        stage2_dir, "slider", SLIDER_FIELDS, 8, 7,
    )
    exp1_src = stage3["exp1_zoom_intervention"]
    exp1 = select(exp1_src, ("framing_note", "conditions", "results"))
    exp1["showcase_samples"] = compile_samples(
        exp1_src["showcase_samples"], manifest["zoom_intervention_samples"],
        assets, stage3_dir, "intervention", INTERVENTION_FIELDS, 4, 8,
    )
    exp2_src = stage3["exp2_mechanism_probes"]
    exp2 = select(exp2_src, ("model_name", "architectural_note", "chameleon_76_stage_statistics"))
    exp2["curated_samples"] = compile_samples(
        exp2_src["curated_samples"], manifest["mechanism_probe_samples"],
        assets, stage3_dir, "mechanism", MECHANISM_FIELDS, 6, 22,
    )
    exp3 = compile_videos(stage3["exp3_cad_videos"], manifest, assets)
    grids = compile_grids(stage2, stage3, manifest, assets)
    counts = Counter(url.split("/")[2] for url in assets.files)
    if counts != ASSET_COUNTS:
        raise ValueError(f"Asset counts disagree with the contract: {dict(counts)}")

    icod = compile_icod(stage2)
    repo = {
        "git_head": stage2["repo"]["git_head"],
        "upstream_tracked_modified": stage2["repo"]["official_source_modified"],
    }
    if repo != select(stage3["repo"], repo):
        raise ValueError("Stages 2 and 3 disagree on the upstream repository state")
    return {
        "schema_version": SCHEMA_VERSION,
        "generated_at": generated_at,
        "paper": paper_metadata(source_root),
        "repo": repo,
        "environment": stage2["environment"],
        "kpis": compute_kpis(icod, exp1, exp2, exp3),
        "icod": icod,
        "cad": compile_cad(stage2),
        "efficiency": {
            "models": {
                name: {
                    **select(stage2["efficiency"][name], EFFICIENCY_FIELDS),
                    "paper_params_m": stage2["paper_icod_reference"][name]["paper_params_m"],
                }
                for name in MODELS
            },
            "calibration_rn50": stage2["efficiency_calibration"],
        },
        "scope_matrix": stage2["reproduction_scope_matrix"],
        "slider_samples": slider,
        "exp1_intervention": exp1,
        "exp2_mechanism": exp2,
        "exp3_videos": exp3,
        "visual_grids": grids,
    }, assets.files


def replace_file(target, write, expected_sha256=None):
    """Prepare a complete file beside the destination before replacing it."""
    if target.resolve() != target:
        raise ValueError(f"Refusing to replace a redirected output path: {target}")
    target.parent.mkdir(parents=True, exist_ok=True)
    with NamedTemporaryFile(dir=target.parent, delete=False) as stream:
        temporary = Path(stream.name)
        try:
            write(stream)
            stream.close()
            if expected_sha256 is not None and sha256(temporary) != expected_sha256:
                raise ValueError(f"SHA-256 differs after copying {target.name}")
            temporary.replace(target)
        finally:
            stream.close()
            temporary.unlink(missing_ok=True)


def copy_asset(source, target):
    digest = sha256(source)
    if target.is_file() and sha256(target) == digest:
        return

    def write(stream):
        with source.open("rb") as original:
            shutil.copyfileobj(original, stream)

    replace_file(target, write, digest)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source-dir", type=Path, default=SITE_ROOT.parent,
                        help="parent directory of ZoomNeXt, stage2_reproduction and stage3_experiments")
    args = parser.parse_args()
    stamp = datetime.now(timezone.utc).isoformat(timespec="seconds")
    payload, files = compile_site(args.source_dir.resolve(), stamp)
    encoded = json.dumps(payload, ensure_ascii=False, separators=(",", ":"), allow_nan=False)
    json_bytes = (encoded + "\n").encode("utf-8")
    if len(json_bytes) >= JSON_LIMIT:
        raise ValueError(f"site_data.json exceeds the {JSON_LIMIT:,} B budget: {len(json_bytes):,} B")

    total_bytes = 0
    for url, source in files.items():
        target = project_path(SITE_ROOT, url)
        copy_asset(source, target)
        total_bytes += target.stat().st_size
    js_bytes = (JS_PREFIX + encoded + ";\n").encode("utf-8")
    replace_file(project_path(SITE_ROOT, "data/site_data.json"), lambda stream: stream.write(json_bytes))
    replace_file(project_path(SITE_ROOT, "data/site_data.js"), lambda stream: stream.write(js_bytes))
    print(f"Packaged {len(files)} assets: {total_bytes:,} B ({total_bytes / 1024**2:.2f} MiB)")
    print(f"site_data.json: {len(json_bytes):,} B; site_data.js: {len(js_bytes):,} B")
    print("Top-level keys: " + ", ".join(payload))


if __name__ == "__main__":
    main()
