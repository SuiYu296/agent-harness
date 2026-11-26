#!/usr/bin/env python3
"""把上游 packages/ 的模块拍平进 src/<target>/，并把 @deepseek-ai/dsh-* 改写为相对路径。"""
import json
import os
import re
import shutil
import sys
from pathlib import Path

# 路径一律由脚本自身位置推导：本文件位于 <agent-harness>/tools/ 下。
# 换用户、换机器、换上层目录都不用改代码；非常规布局用 DSH_OUT / DSH_REF 覆盖。
HERE = Path(__file__).resolve().parent
OUT = Path(os.environ.get("DSH_OUT", str(HERE.parent)))
REF = Path(
    os.environ.get("DSH_REF", str(OUT.parent.parent / "reference" / "deepseek-harness"))
)
SRC = OUT / "src"

if not REF.is_dir():
    import sys as _sys

    _sys.exit(f"找不到上游源码目录：{REF}\n用 DSH_REF=<path> 指定，或把它放到 {OUT.parent.parent / 'reference'} 下")
if not (OUT / "tsconfig.json").is_file():
    import sys as _sys

    _sys.exit(f"输出目录不像 agent-harness：{OUT}\n用 DSH_OUT=<path> 指定")

ENTRIES = {
    "@deepseek-ai/dsh-agent": "core/agent",
    "@deepseek-ai/dsh-agent-loop": "core/agent-loop",
    "@deepseek-ai/dsh-scope": "core/scope",
    "@deepseek-ai/dsh-session": "core/session",
    "@deepseek-ai/dsh-system-prompt": "core/system-prompt",
    "@deepseek-ai/dsh-tools": "core/tools",
    "@deepseek-ai/dsh-llm": "core/llm",
}

MISSING = set()

# ---------- 1. 建立 包名 -> 目录 ----------
pkg = {}
for pj in (REF / "packages").rglob("package.json"):
    if "node_modules" in pj.parts:
        continue
    try:
        data = json.loads(pj.read_text(encoding="utf-8"))
    except Exception:
        continue
    name = data.get("name") or ""
    if name.startswith("@deepseek-ai/dsh-") and (pj.parent / "src").is_dir():
        pkg[name] = pj.parent

# ---------- 2. 求依赖闭包 ----------
IMP = re.compile(r"@deepseek-ai/dsh-([a-z0-9-]+)(/[A-Za-z0-9./_-]+)?")

def strip_comments(text):
    """去掉注释，避免把文档注释里提到的包名误当成依赖。"""
    text = re.sub(r"/\*.*?\*/", "", text, flags=re.S)
    text = re.sub(r"^\s*//.*$", "", text, flags=re.M)
    return text


targets = dict(ENTRIES)
queue = list(ENTRIES)
seen = set()
while queue:
    name = queue.pop()
    if name in seen:
        continue
    seen.add(name)
    d = pkg.get(name)
    if d is None:
        MISSING.add(name)
        continue
    for f in (d / "src").rglob("*.ts"):
        text = strip_comments(f.read_text(encoding="utf-8", errors="ignore"))
        for m in IMP.finditer(text):
            dep = "@deepseek-ai/dsh-" + m.group(1)
            if dep in seen:
                continue
            if dep in pkg:
                if dep not in targets:
                    targets[dep] = str(pkg[dep].relative_to(REF / "packages"))
                queue.append(dep)
            else:
                MISSING.add(dep)

def resolve(m, from_tgt):
    dep = "@deepseek-ai/dsh-" + m.group(1)
    sub = (m.group(2) or "").lstrip("/")
    to_tgt = targets.get(dep)
    if to_tgt is None:
        return m.group(0)
    base = os.path.relpath(SRC / to_tgt, SRC / from_tgt).replace(os.sep, "/")
    if not sub:
        return f"{base}/index.ts"
    cand = SRC / to_tgt / (sub + ".ts")
    if cand.exists():
        return f"{base}/{sub}.ts"
    cand2 = SRC / to_tgt / sub / "index.ts"
    if cand2.exists():
        return f"{base}/{sub}/index.ts"
    return f"{base}/{sub}.ts"


# ---------- 3. 复制 + 改写 ----------
SRC.mkdir(parents=True, exist_ok=True)
for _t in sorted(set(targets.values())):
    _p = SRC / _t
    if _p.exists():
        shutil.rmtree(_p)

copied = 0
for name, tgt in sorted(targets.items()):
    d = pkg[name]
    dst = SRC / tgt
    dst.mkdir(parents=True, exist_ok=True)
    for f in sorted((d / "src").rglob("*.ts")):
        if not f.is_file():
            continue
        dst_file = dst / f.name
        text = f.read_text(encoding="utf-8")
        text = IMP.sub(lambda m: resolve(m, tgt), text)
        dst_file.write_text(text, encoding="utf-8")
        copied += 1

# 清理上一轮遗留、本轮已不在闭包里的模块目录。
# 手写目录必须白名单排除：它们既不在上游闭包里、又含 .ts 文件，
# 不排除就会被下面的 shutil.rmtree 整个删掉（src/app、src/plugins 是自写代码）。
HANDWRITTEN = {"app", "plugins"}
_keep = set(targets.values())
for _p in sorted((p for p in SRC.rglob("*") if p.is_dir()), key=lambda x: -len(str(x))):
    _rel = str(_p.relative_to(SRC)).replace(os.sep, "/")
    if _rel.split("/")[0] in HANDWRITTEN:
        continue  # 自写代码，脚本不碰
    if not any(k == _rel or k.startswith(_rel + "/") for k in _keep):
        if not any(f.suffix in (".ts", ".tsx") for f in _p.rglob("*")):
            continue
        if _rel in ("", "."):
            continue
        if any(k.startswith(_rel + "/") for k in _keep):
            continue
        shutil.rmtree(_p)
        print("清理遗留目录:", _rel)


# ---------- 4. 生成模块清单（llm 模块运行时要读自身 version）----------
llm_manifest = json.loads((pkg["@deepseek-ai/dsh-llm"] / "package.json").read_text(encoding="utf-8"))
(SRC / "core" / "package.json").write_text(
    json.dumps(
        {
            "name": llm_manifest["name"],
            "version": llm_manifest["version"],
            "type": "module",
            "description": llm_manifest.get("description", ""),
            "_comment": "由 build_skeleton.py 生成：core/llm/attribution.ts 通过 createRequire('../package.json') 读取版本号。",
        },
        indent=2,
        ensure_ascii=False,
    )
    + "\n",
    encoding="utf-8",
)

# ---------- 5. 汇总运行时依赖 ----------
deps = {}
devdeps = {"typescript": "^5.7.0", "@types/node": "^22.10.0"}
for name in targets:
    data = json.loads((pkg[name] / "package.json").read_text(encoding="utf-8"))
    for k, v in (data.get("dependencies") or {}).items():
        if str(v).startswith("workspace:"):
            continue
        deps[k] = v
deps["@deepseek-ai/cordis"] = "^4.0.5"
deps["@deepseek-ai/schemastery"] = "^3.19.0"

pkgjson = {
    "name": "agent-harness",
    "version": "0.1.0",
    "private": True,
    "type": "module",
    "description": "Flattened scaffold of DeepSeek Harness core modules.",
    "scripts": {
        "check": "tsc -p tsconfig.json --noEmit",
        "build": "tsc -p tsconfig.json && mkdir -p dist/core && cp src/core/package.json dist/core/package.json",
        "start": "node dist/main.js",
    },
    "dependencies": dict(sorted(deps.items())),
    "devDependencies": devdeps,
}
(OUT / "package.json").write_text(
    json.dumps(pkgjson, indent=2, ensure_ascii=False) + "\n", encoding="utf-8"
)

tsconfig = {
    "compilerOptions": {
        "target": "ES2022",
        "lib": ["ES2024"],
        "module": "NodeNext",
        "moduleResolution": "NodeNext",
        "allowImportingTsExtensions": True,
        "rewriteRelativeImportExtensions": True,
        "strict": True,
        "skipLibCheck": True,
        "esModuleInterop": True,
        "forceConsistentCasingInFileNames": True,
        "outDir": "dist",
        "rootDir": "src",
        "declaration": False,
        "sourceMap": False,
        "types": ["node"],
    },
    "include": ["src/**/*.ts"],
}
(OUT / "tsconfig.json").write_text(
    json.dumps(tsconfig, indent=2) + "\n", encoding="utf-8"
)

# ---------- 5. 报告 ----------
print(f"复制文件数: {copied}")
print(f"模块数: {len(targets)}")
for name, tgt in sorted(targets.items(), key=lambda kv: kv[1]):
    n = len(list((SRC / tgt).glob("*.ts")))
    print(f"  {tgt:<38} {n:>3} 个文件   <- {name}")
if MISSING:
    print("缺失包（未在仓库内找到）:", ", ".join(sorted(MISSING)))
print("运行时依赖:", ", ".join(sorted(deps)))
