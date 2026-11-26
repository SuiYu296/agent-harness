#!/usr/bin/env python3
"""统计 src 下各模块的被依赖情况，用来判断哪些是核心、哪些只是支撑。"""
import re
from pathlib import Path

SRC = Path(__file__).resolve().parent.parent / "src"
REL = re.compile(r"from\s+['\"](\.[^'\"]+)['\"]")

modules = sorted(
    str(p.relative_to(SRC)).replace("\\", "/")
    for p in SRC.iterdir()
    if p.is_dir()
) + sorted(
    str(p.relative_to(SRC)).replace("\\", "/") for p in (SRC / "core").iterdir() if p.is_dir()
)

fan_in = {m: 0 for m in modules}
edges = []

def key_of(path):
    """把深层目录归并到受统计的模块键（core/agent 保留，util/values 归并为 util）。"""
    return path if path in fan_in else path.split("/")[0]


for f in SRC.rglob("*.ts"):
    owner = key_of(str(f.parent.relative_to(SRC)).replace("\\", "/"))
    for target in REL.findall(f.read_text(encoding="utf-8", errors="ignore")):
        resolved = (f.parent / target).resolve()
        try:
            dep = str(resolved.parent.relative_to(SRC.resolve())).replace("\\", "/")
        except ValueError:
            continue
        dep = key_of(dep)
        if dep in fan_in and dep != owner:
            fan_in[dep] += 1
            edges.append((owner, dep))

print(f"{'模块':<30}{'被引用次数':>10}  依赖方向")
print("-" * 60)
for m in sorted(fan_in, key=lambda k: (-fan_in[k], k)):
    tag = "核心" if fan_in[m] >= 3 else ("支撑" if fan_in[m] else "叶子")
    print(f"{m:<30}{fan_in[m]:>10}  {tag}")

print()
print("只被单一模块引用（可考虑内联/裁剪）:")
for m in sorted(fan_in):
    if fan_in[m] == 1:
        src = [a for a, b in edges if b == m]
        print(f"  {m}  <-  {', '.join(sorted(set(src)))}")
