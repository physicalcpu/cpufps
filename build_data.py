#!/usr/bin/env python3
"""Rebuild data.json from the AirDrop xlsx sources."""
from __future__ import annotations

import json
import re
from pathlib import Path

from openpyxl import load_workbook

SRC_DIR = Path.home() / "Downloads/CPU显卡天梯图/Images, videos, and files in chat history"
FEED = SRC_DIR / "CPU游戏性能天梯图 - low帧 - 喂卡比 0127.xlsx"
EARLIER_LADDER = SRC_DIR / "CPU游戏性能天梯图 - low帧.xlsx"
LADDER = SRC_DIR / "CPU显卡搭配天梯图极限帧数简化 - 天梯图.xlsx"
OUT = Path(__file__).with_name("data.json")

# Baseline sheet = 1080p low. Higher res/quality mainly taxes GPU (sheet: 提高1-2档).
# CPU 极限帧≈无 GPU 瓶颈上限，分辨率/画质几乎不改变；主要压 GPU 档位。
PRESETS = {
    "resolutions": [
        {"id": "1080p", "label": "1080p", "gpuMult": 1.0, "cpuMult": 1.0},
        {"id": "1440p", "label": "1440p/2K", "gpuMult": 0.68, "cpuMult": 1.0},
        {"id": "4k", "label": "4K", "gpuMult": 0.38, "cpuMult": 1.0},
    ],
    "qualities": [
        {"id": "low", "label": "低", "gpuMult": 1.0, "cpuMult": 1.0},
        {"id": "medium", "label": "中", "gpuMult": 0.86, "cpuMult": 1.0},
        {"id": "high", "label": "高", "gpuMult": 0.72, "cpuMult": 1.0},
        {"id": "ultra", "label": "极致", "gpuMult": 0.58, "cpuMult": 1.0},
    ],
    "defaults": {"resolution": "1080p", "quality": "low"},
}


def norm_cpu(name: str):
    s = str(name).strip().replace("Ultra-", "Ultra ")
    key = re.sub(r"^(R\d-|i\d-)", "", s)
    key = re.sub(r"^Ultra\s+", "", key, flags=re.I)
    return s, key


def split_gpu_names(raw):
    s = str(raw).strip().replace("\n", "/")
    if "bilibili" in s.lower():
        return []
    s = re.sub(r"(RTX\s*5090)\s*/\s*D\b", r"\1D", s, flags=re.I)
    out = []
    for p in re.split(r"\s*/\s*", s):
        p = re.sub(r"\s+", "", p.strip())
        if not p or p == "D":
            continue
        if re.fullmatch(r"(?:40|50|20|30)\d{2}(?:Ti|S)?(?:\(\d+G\))?", p, re.I):
            p = "RTX" + p
        if re.fullmatch(r"(?:57|66|67|68|69|76|77|78|79|90)\d{2}(?:XT|XTX|GRE|G|S)?(?:\(\d+G\))?", p, re.I):
            if not p.upper().startswith("RX"):
                p = "RX" + p
        if p.upper() == "RX9070G":
            p = "RX9070GRE"
        out.append(p)
    return out


def parse_prices(p, n):
    if isinstance(p, (int, float)):
        return [float(p)] * n
    if isinstance(p, str):
        nums = []
        for x in re.split(r"[/\\\s]+", p.strip()):
            if not x:
                continue
            try:
                nums.append(float(x))
            except ValueError:
                pass
        if not nums:
            return [None] * n
        if len(nums) == 1:
            return nums * n
        while len(nums) < n:
            nums.append(nums[-1])
        return nums[:n]
    return [None] * n


def official_cpu(raw: str, brand: str) -> str:
    s = str(raw).strip()
    s = s.replace("Ultra-", "Ultra ")
    # already full?
    if s.lower().startswith(("amd ryzen", "intel core")):
        return s

    # AMD short forms: R9-9950X3D / 9600X3D / 7700/X / 5600/X
    m = re.match(r"^(?:R([3579])-)?(\d{4}(?:X3D|X|F|G)?)(?:/X)?$", s, re.I)
    if brand == "AMD" or m:
        if m:
            series = m.group(1)
            model = m.group(2).upper().replace("X3D", "X3D")
            # preserve X3D casing
            model = re.sub(r"X3D$", "X3D", model, flags=re.I)
            model = re.sub(r"(\d{4})(X|F|G)?$", lambda mm: mm.group(1) + (mm.group(2) or "").upper(), model, flags=re.I)
            if "X3D" in model.upper():
                model = re.sub(r"x3d", "X3D", model, flags=re.I)
            num = int(re.match(r"(\d{4})", model).group(1))
            if not series:
                # infer series from model number family
                if num >= 9000:
                    series = "9" if num >= 9900 else ("7" if num >= 9700 else "5")
                elif num >= 7000:
                    series = "9" if num >= 7900 else ("7" if num >= 7700 else "5")
                elif num >= 5000:
                    series = "9" if num >= 5900 else ("7" if num >= 5700 else "5")
                elif num >= 3000:
                    series = "7" if num >= 3700 else "5"
                else:
                    series = "5"
            slash_x = "/X" in s or s.endswith("/X")
            name = f"AMD Ryzen {series} {model}"
            if slash_x and not model.endswith("X") and "X3D" not in model:
                name += " / " + model + "X"
            elif "/X" in s and model.endswith("X") is False:
                pass
            # 7700/X special
            if re.search(r"7700\s*/\s*X", s, re.I):
                name = "AMD Ryzen 7 7700 / 7700X"
            if re.search(r"5600\s*/\s*X", s, re.I):
                name = "AMD Ryzen 5 5600 / 5600X"
            return name

    # Intel Ultra
    m = re.match(r"^(?:Ultra\s+)?(2[68]5)K(?:/F)?$", s, re.I)
    if m:
        code = m.group(1)
        tier = "9" if code.startswith("28") else "7"
        if "/F" in s or s.upper().endswith("K/F"):
            return f"Intel Core Ultra {tier} {code}K / {code}KF"
        return f"Intel Core Ultra {tier} {code}K"

    # Intel Core iN-xxxxx
    m = re.match(r"^(?:i([3579])-)?(\d{4,5}[A-Z]*)$", s, re.I)
    if m:
        series = m.group(1)
        model = m.group(2).upper()
        if not series:
            # infer from first digit(s)
            if model.startswith(("14", "13", "12")):
                # 14100 -> i3, 12400/12600/13400/13600/14400/14600 -> i5, 12700/13700/14700 -> i7, 13900/14900 -> i9
                mid = int(model[2:4]) if len(model) >= 4 else 0
                if model.startswith("14") and model[2:4] == "10":
                    series = "3"
                elif mid >= 90:
                    series = "9"
                elif mid >= 70:
                    series = "7"
                elif mid >= 20:
                    series = "5"
                else:
                    series = "3"
            else:
                series = "5"
        return f"Intel Core i{series}-{model}"

    return s


def official_gpu(code: str) -> str:
    n = code.strip()
    upper = n.upper()

    vram = ""
    vm = re.search(r"\((\d+G)\)", n, re.I)
    if vm:
        vram = f" {vm.group(1).upper()}"
        n = re.sub(r"\(\d+G\)", "", n, flags=re.I)
        upper = n.upper()

    # NVIDIA
    m = re.match(r"^(RTX|GTX)(\d{3,4})(TI)?(S)?$", upper)
    if m:
        family, num, ti, s = m.groups()
        name = f"NVIDIA GeForce {family} {num}"
        if ti:
            name += " Ti"
        if s:
            name += " SUPER"
        return name + vram

    if upper in ("RTX5090D", "RTX 5090D"):
        return "NVIDIA GeForce RTX 5090 D"
    if upper == "RTX4080S":
        return "NVIDIA GeForce RTX 4080 SUPER"
    if upper == "RTX4070TIS":
        return "NVIDIA GeForce RTX 4070 Ti SUPER"
    if upper == "RTX4070S":
        return "NVIDIA GeForce RTX 4070 SUPER"
    if upper == "RTX2080S":
        return "NVIDIA GeForce RTX 2080 SUPER"
    if upper == "RTX2070S":
        return "NVIDIA GeForce RTX 2070 SUPER"
    if upper == "RTX2060S":
        return "NVIDIA GeForce RTX 2060 SUPER"
    if upper == "TITANXP":
        return "NVIDIA TITAN Xp"
    if upper == "TITANX":
        return "NVIDIA TITAN X"

    # AMD RX
    m = re.match(r"^RX(\d{3,4})(XTX|XT|GRE|G)?$", upper)
    if m:
        num, suf = m.groups()
        name = f"AMD Radeon RX {num}"
        if suf == "XTX":
            name += " XTX"
        elif suf == "XT":
            name += " XT"
        elif suf in ("GRE", "G"):
            name += " GRE"
        return name + vram

    # Intel Arc
    if upper in ("B580", "B570", "A770", "A750", "A580"):
        return f"Intel Arc {upper}"

    return pretty_gpu_fallback(code)


def pretty_gpu_fallback(n: str) -> str:
    s = re.sub(r"^(RTX|RX|GTX)", r"\1 ", n)
    s = re.sub(r"TITAN(?! )", "TITAN ", s)
    return s.replace("(16G)", " 16G").replace("(8G)", " 8G").replace("(12G)", " 12G").strip()


def main():
    wb = load_workbook(FEED, data_only=True)
    ws = wb.active
    cpus_by_key = {}
    gpu_entries = []

    for r in range(7, 43):
        stab = ws.cell(r, 6).value
        feed = ws.cell(r, 7).value
        price = ws.cell(r, 8).value
        intel = ws.cell(r, 9).value
        amd = ws.cell(r, 10).value
        avg = ws.cell(r, 11).value
        low = ws.cell(r, 12).value
        raw = intel or amd
        if not raw or not isinstance(avg, (int, float)):
            continue
        _, key = norm_cpu(raw)
        brand = "Intel" if intel else "AMD"
        display = official_cpu(raw, brand)
        cpu = {
            "id": key,
            "name": display,
            "key": key,
            "brand": brand,
            "price": int(price) if isinstance(price, (int, float)) else None,
            "avgFps": round(float(avg), 1),
            "lowFps": round(float(low), 1) if isinstance(low, (int, float)) else None,
            "stability": round(float(stab), 2) if isinstance(stab, (int, float)) else (0.6 if "X3D" in display.upper() else 0.5),
            "feedRatioIdeal": round(float(feed), 2) if isinstance(feed, (int, float)) else None,
            "tierGpus": [],
            "display": display,
        }
        if cpu["lowFps"] is None:
            cpu["lowFps"] = round(cpu["avgFps"] * cpu["stability"], 1)
        for gc, pc in [(14, 17), (15, 18), (16, 19)]:
            graw = ws.cell(r, gc).value
            praw = ws.cell(r, pc).value
            if not graw:
                continue
            names = split_gpu_names(graw)
            if not names:
                continue
            prices = parse_prices(praw, len(names))
            for n, gp in zip(names, prices):
                cpu["tierGpus"].append(n)
                gpu_entries.append(
                    {
                        "name": n,
                        "price": int(gp) if isinstance(gp, (int, float)) else None,
                        "capacityFps": cpu["avgFps"],
                        "pairCpu": cpu["display"],
                        "pairFeedRatio": cpu["feedRatioIdeal"],
                    }
                )
        # prefer richer priced entry if key collision
        prev = cpus_by_key.get(key)
        if not prev or (cpu["price"] is not None and prev.get("price") is None):
            cpus_by_key[key] = cpu
        elif prev and cpu["price"] is not None:
            cpus_by_key[key] = cpu

    # Preserve the previous 5080 pairing tier. The newer table pairs it
    # with a faster CPU, which does not increase the GPU's estimated ceiling.
    earlier = load_workbook(EARLIER_LADDER, data_only=True)
    older_tier = next(
        row[10] for row in earlier.active.iter_rows(min_row=7, values_only=True)
        if "RTX5080" in split_gpu_names(row[13])
        and isinstance(row[10], (int, float))
    )
    earlier.close()
    for gpu in gpu_entries:
        if gpu["name"] == "RTX5080":
            gpu["capacityFps"] = round(float(older_tier), 1)

    wb2 = load_workbook(LADDER, data_only=True)
    ws2 = wb2["new"]
    for r in range(7, 28):
        for col, brand in [(5, "Intel"), (6, "AMD")]:
            raw = ws2.cell(r, col).value
            fps = ws2.cell(r, 7 if brand == "Intel" else 8).value
            if not raw or raw == "/" or not isinstance(fps, (int, float)):
                continue
            _, key = norm_cpu(raw)
            if key in cpus_by_key:
                continue
            if any(key.replace("/", "") == k.replace("/", "") for k in cpus_by_key):
                continue
            display = official_cpu(raw, brand)
            stab = 0.6 if "X3D" in display.upper() else 0.5
            cpus_by_key[key] = {
                "id": key,
                "name": display,
                "key": key,
                "brand": brand,
                "price": None,
                "avgFps": round(float(fps), 1),
                "lowFps": round(float(fps) * stab, 1),
                "stability": stab,
                "feedRatioIdeal": None,
                "tierGpus": [],
                "display": display,
            }

    cpus = sorted(
        cpus_by_key.values(),
        key=lambda x: (-x["avgFps"], x["display"]),
    )
    gpus = {}
    for g in gpu_entries:
        n = g["name"]
        if n not in gpus or g["capacityFps"] > gpus[n]["capacityFps"]:
            gpus[n] = g
    gpu_list = sorted(
        gpus.values(),
        key=lambda x: (-x["capacityFps"], official_gpu(x["name"])),
    )
    for g in gpu_list:
        n = g["name"].upper()
        if n.startswith("RX"):
            g["brand"] = "AMD"
        elif n.startswith(("B5", "A7", "A5")):
            g["brand"] = "Intel"
        elif n.startswith(("RTX", "GTX", "TITAN")):
            g["brand"] = "NVIDIA"
        else:
            g["brand"] = "Other"
        g["id"] = g["name"]
        g["display"] = official_gpu(g["name"])

    games = []
    for c in range(10, 17):
        games.append(
            {
                "id": ws.cell(44, c).value,
                "name": ws.cell(44, c).value,
                "coef": float(ws.cell(45, c).value),
                "strategy": ws.cell(46, c).value,
            }
        )

    # Match the older per-game CPU ladder to current CS2 baseline by ratio.
    game_columns = {
        "PUBG": (9,), "瓦洛兰特": (11,), "三角洲/永劫": (13, 17),
        "战地风云": (15,), "LOL": (19,), "DOTA2": (21,),
    }
    for r in range(7, 28):
        for col, offset in [(5, 0), (6, 1)]:
            raw = ws2.cell(r, col).value
            base = ws2.cell(r, 7 + offset).value
            if not raw or not isinstance(base, (int, float)) or base <= 0:
                continue
            cpu = cpus_by_key.get(norm_cpu(raw)[1])
            if cpu is None:
                continue
            ratios = {}
            for game_id, columns in game_columns.items():
                values = [ws2.cell(r, c + offset).value for c in columns]
                if all(isinstance(value, (int, float)) and value > 0 for value in values):
                    ratios[game_id] = round(sum(values) / len(values) / base, 4)
            cpu["gameRatios"] = ratios
    wb2.close()

    data = {
        "meta": {
            "source": "bilibili 瓶颈帧数分析师",
            "title": "CPU / GPU 帧数与喂卡比",
            "note": "基准为 1080p 低画质极限帧。",
            "priceNote": "价格为电商平台参考价，随行情波动，可自行修改。",
            "disclaimer": "仅供参考，勿作商业用途。帧数受驱动/散热/设置影响；价格为中允参考，非实时最低价。",
        },
        "presets": PRESETS,
        "cpus": cpus,
        "gpus": gpu_list,
        "games": games,
    }
    OUT.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"wrote {OUT} ({len(cpus)} cpus, {len(gpu_list)} gpus, {len(games)} games)")
    print("sample cpu:", cpus[0]["display"])
    print("sample gpu:", gpu_list[0]["display"])


if __name__ == "__main__":
    main()
