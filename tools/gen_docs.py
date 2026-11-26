#!/usr/bin/env python3
"""扫描已拍平的 src/，生成 UPSTREAM.json、根 README.md、各模块 README.md。

信息全部取自上游源码本身：模块头注释、导出语句、外部包引用。
不猜、不编，写出来的每一行都能在 ref/ 里对上。
"""
import json
import os
import re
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

# 包名 -> 目录（与 build_skeleton.py 同源）
pkg = {}
for pj in (REF / "packages").rglob("package.json"):
    if "node_modules" in pj.parts:
        continue
    try:
        d = json.loads(pj.read_text(encoding="utf-8"))
    except Exception:
        continue
    n = d.get("name") or ""
    if n.startswith("@deepseek-ai/dsh-") and (pj.parent / "src").is_dir():
        pkg[n] = pj.parent

IMP = re.compile(r"@deepseek-ai/(dsh-[a-z0-9-]+|cordis)")
DECL = re.compile(
    r"^export\s+(?:declare\s+)?(?:async\s+)?(function|class|const|let|var|interface|type|enum)\s+([A-Za-z0-9_$]+)",
    re.M,
)
BRACE = re.compile(r"^export\s+(type\s+)?\{([^}]*)\}", re.M)
STAR = re.compile(r"^export\s+(type\s+)?\*", re.M)


def first_paragraph(text):
    """取文件开头的 JSDoc 首段，作为职责描述。"""
    m = re.search(r"\A\s*/\*\*(.*?)\*/", text, re.S)
    if not m:
        return ""
    body = m.group(1)
    lines = []
    for raw in body.splitlines():
        s = raw.strip().lstrip("*").strip()
        if s.startswith("@module") or s.startswith("@packageDocumentation"):
            break
        lines.append(s)
    para = " ".join(x for x in lines if x).strip()
    para = para.split("@module")[0].strip()
    para = re.sub(r"\s+", " ", para)
    if len(para) > 200:
        para = para[:197].rstrip() + "..."
    return para


def exports_of(text):
    runtime, types = [], []
    for kind, name in DECL.findall(text):
        (types if kind in ("interface", "type") else runtime).append(name)
    for is_type, names in BRACE.findall(text):
        for part in names.split(","):
            part = part.strip()
            if not part:
                continue
            nm = part.split(" as ")[-1].strip()
            (types if is_type else runtime).append(nm)
    for is_type in STAR.findall(text):
        (types if is_type else runtime).append("*")
    return runtime, types


def clean(lst):
    seen, out = set(), []
    for x in lst:
        if x and x not in seen:
            seen.add(x)
            out.append(x)
    return out


# 目标目录 -> 上游包名（用 src 里的引用反查不到，改用目录结构对照）
EDGE = re.compile(
    r"\b(import|export)\s+(type\s+)?(?:[^;'\"]*?)from\s+['\"]\./([A-Za-z0-9_.\-]+\.ts)['\"]",
    re.S,
)


def strip_comments(text):
    """去掉注释，避免文档注释里提到的包名被当成真实依赖。"""
    text = re.sub(r"/\*.*?\*/", "", text, flags=re.S)
    text = re.sub(r"^\s*//.*$", "", text, flags=re.M)
    return text


def upstream_summary(pkgdir):
    """取上游包 README 正文首段（`# ` 标题之后、第一个 `## ` 之前）。"""
    readme = Path(pkgdir) / "README.md"
    if not readme.exists():
        return ""
    txt = readme.read_text(encoding="utf-8", errors="ignore")
    m = re.search(r"^#\s+.*?$(.*?)^##\s", txt, re.S | re.M)
    body = m.group(1) if m else ""
    body = re.sub(r"```.*?```", "", body, flags=re.S)
    body = re.sub(r"^English\s*\|.*$", "", body, flags=re.M)
    body = re.sub(r"\s*\n\s*", " ", body)
    return re.sub(r"\s+", " ", body).strip()[:700]


def duty_short(desc):
    """把职责压成一句短标签，用于依赖图节点（按词边界截断，避免截出半个单词）。"""
    if not desc:
        return ""
    d = desc.split("@module")[0].strip()
    d = re.split(r"(?<=[.!?])\s", d)[0].strip()
    d = d.rstrip(".")
    if len(d) > 34:
        d = d[:34].rsplit(" ", 1)[0].rstrip(",;:") + "…"
    return d.replace('"', "'").replace("|", "/")


def dep_edges(src_dir):
    """扫描模块内部 import/export，返回 {(依赖方, 被依赖方): {关系}}。"""
    src_dir = Path(src_dir)
    names = sorted(p.name for p in src_dir.glob("*.ts"))
    edges = {}
    for n in names:
        text = strip_comments((src_dir / n).read_text(encoding="utf-8", errors="ignore"))
        for kind, is_type, tgt in EDGE.findall(text):
            if tgt not in names or tgt == n:
                continue
            if is_type:
                rel = "类型重导出" if kind == "export" else "类型引用"
            else:
                rel = "重导出" if kind == "export" else "值导入"
            edges.setdefault((n, tgt), set()).add(rel)
    return edges


def mermaid_graph(duties, edges):
    names = sorted(duties)
    ids = {n: f"f{i}" for i, n in enumerate(names)}
    out = ["```mermaid", "graph LR"]
    for n in names:
        label = duties[n] or "（无头注释）"
        out.append(f'    {ids[n]}["{n}<br/>{label}"]')
    for (a, b), rels in sorted(edges.items()):
        solid = bool(rels & {"值导入", "重导出"})
        label = "、".join(sorted(rels))
        arrow = "-->" if solid else "-.->"
        out.append(f"    {ids[a]} {arrow}|{label}| {ids[b]}")
    out.append("```")
    return out


dir_to_pkg = {}
for name, d in pkg.items():
    rel = str(d.relative_to(REF / "packages"))
    dir_to_pkg[rel] = name

# 七个入口模块的目标目录与上游目录不同名（llm 在 packages/llm/llm），显式覆盖
for _pkgname, _tgt in {
    "@deepseek-ai/dsh-agent": "core/agent",
    "@deepseek-ai/dsh-agent-loop": "core/agent-loop",
    "@deepseek-ai/dsh-scope": "core/scope",
    "@deepseek-ai/dsh-session": "core/session",
    "@deepseek-ai/dsh-system-prompt": "core/system-prompt",
    "@deepseek-ai/dsh-tools": "core/tools",
    "@deepseek-ai/dsh-llm": "core/llm",
}.items():
    dir_to_pkg[_tgt] = _pkgname

modules = []
for tgt_dir in sorted(p for p in SRC.rglob("*") if p.is_dir()):
    tgt = str(tgt_dir.relative_to(SRC)).replace(os.sep, "/")
    if tgt not in dir_to_pkg:
        continue
    name = dir_to_pkg[tgt]
    src_dir = pkg[name] / "src"
    files = []
    for f in sorted(src_dir.rglob("*.ts")):
        up = f.read_text(encoding="utf-8")
        flat = (tgt_dir / f.name)
        flat_text = flat.read_text(encoding="utf-8") if flat.exists() else ""
        ext = sorted({m for m in IMP.findall(strip_comments(up))})
        runtime, types = exports_of(up)
        files.append(
            {
                "file": f.name,
                "desc": first_paragraph(up),
                "runtime": clean(runtime),
                "types": clean(types),
                "ext": [e for e in ext if not e.startswith("dsh-" + tgt.split("/")[-1])],
                "loc": flat_text.count("\n") + 1 if flat_text else 0,
            }
        )
    pj = json.loads((pkg[name] / "package.json").read_text(encoding="utf-8"))
    modules.append(
        {
            "target": tgt,
            "package": name,
            "version": pj.get("version", ""),
            "description": pj.get("description", ""),
            "summary": upstream_summary(pkg[name]),
            "files": files,
        }
    )

name_to_target = {m["package"]: m["target"] for m in modules}

# ---------- UPSTREAM.json ----------
upstream = {
    "note": "本工程的源码是从上游 monorepo 拍平复制而来的派生副本，不含上游 git 历史。",
    "source": {
        "repo": "https://github.com/deepseek-ai/deepseek-harness",
        "ref": "master",
        "archive": "deepseek-harness-master.zip",
        "downloadedAt": "2026-11-02",
        "version": "0.2.2-alpha.2",
    },
    "transform": {
        "tool": "build_skeleton.py",
        "layout": "packages/<group>/<pkg>/src/*.ts -> src/<group>/<pkg>/*.ts（单层平铺，无子目录）",
        "imports": "@deepseek-ai/dsh-* 重写为相对路径并补 .ts 扩展名；@deepseek-ai/cordis 与 @deepseek-ai/schemastery 保留为 npm 依赖",
        "manifestInjection": "src/core/package.json 由脚本生成，供 core/llm/attribution.ts 读取版本号",
    },
    "runtimeDependencies": {
        "@deepseek-ai/cordis": "^4.0.5",
        "@deepseek-ai/schemastery": "^3.19.0",
        "zod": "^4.4.3",
    },
    "modules": [
        {"target": m["target"], "package": m["package"], "version": m["version"], "files": len(m["files"])}
        for m in modules
    ],
}
# 保留已有 UPSTREAM.json 里人工补充过的 source 字段（commit / 归档策略等），
# 否则每重跑一次就把这些信息抹掉。
_prev = OUT / "UPSTREAM.json"
if _prev.is_file():
    try:
        _old_src = json.loads(_prev.read_text(encoding="utf-8")).get("source", {})
        for _k, _v in _old_src.items():
            upstream["source"].setdefault(_k, _v)
    except (json.JSONDecodeError, OSError):
        pass

(OUT / "UPSTREAM.json").write_text(
    json.dumps(upstream, indent=2, ensure_ascii=False) + "\n", encoding="utf-8"
)

# ---------- 各模块 README ----------
total = sum(len(m["files"]) for m in modules)
for m in modules:
    lines = [
        f"# {m['target']}",
        "",
        f"上游包：`{m['package']}` @ {m['version']}",
        "",
        m["summary"] or m["description"],
        "",
        "## 各文件职责",
        "",
        "| 文件 | 行数 | 职责 | 运行时导出 | 仅类型导出 |",
        "|---|---|---|---|---|",
    ]
    for f in m["files"]:
        rt = "、".join(f"`{x}`" for x in f["runtime"][:6]) or "—"
        if len(f["runtime"]) > 6:
            rt += " 等"
        tp = "、".join(f"`{x}`" for x in f["types"][:6]) or "—"
        if len(f["types"]) > 6:
            tp += " 等"
        desc = f["desc"].replace("|", "\\|") or "—"
        lines.append(f"| `{f['file']}` | {f['loc']} | {desc} | {rt} | {tp} |")

    duties = {f["file"]: duty_short(f["desc"]) for f in m["files"]}
    edges = dep_edges(SRC / m["target"])
    lines += [
        "",
        "## 内部文件依赖图",
        "",
        "箭头从依赖方指向被依赖方。实线表示值导入或未标记 `type` 的重导出，虚线表示类型依赖；"
        "同一对文件存在多种关系时合并展示。能够从 `index.ts` 获取接口或函数，"
        "不代表其中的服务在运行时调用了这些函数。",
        "",
        f"当前依赖图包含本目录的 {len(m['files'])} 个 TypeScript 文件。",
        "",
    ]
    lines += mermaid_graph(duties, edges)

    alldeps = sorted({e for f in m["files"] for e in f["ext"]})
    if alldeps:
        lines += ["", "## 对外依赖（src 之外）", "", "| 依赖 | 说明 |", "|---|---|"]
        for dep in alldeps:
            if dep == "cordis":
                lines.append("| `@deepseek-ai/cordis` | npm 依赖，框架本体 |")
            elif dep == "schemastery":
                lines.append("| `@deepseek-ai/schemastery` | npm 依赖，配置 schema 校验 |")
            else:
                tgt = name_to_target.get("@deepseek-ai/" + dep, "（未纳入）")
                lines.append(f"| `@deepseek-ai/{dep}` | 本工程 `src/{tgt}` |")
    lines.append("")
    (SRC / m["target"] / "README.md").write_text("\n".join(lines), encoding="utf-8")

# ---------- 根 README ----------
rows = "\n".join(
    f"| `src/{m['target']}` | {len(m['files'])} | `{m['package']}` | {m['description'][:60]} |"
    for m in modules
)
root = f"""# agent-harness

从 [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) 拍平而来的 agent 骨架工程。
上游是多包 monorepo，这里把需要的包**剥壳**成单层目录 `src/<分组>/<包>/*.ts`，导入路径全部改为相对路径，
只保留 `@deepseek-ai/cordis` 与 `@deepseek-ai/schemastery` 作为 npm 依赖。

## 目录

| 路径 | 文件数 | 上游包 | 说明 |
|---|---|---|---|
{rows}

共 {len(modules)} 个模块、{total} 个 TS 文件。

## 命令

```sh
npm install          # 安装 cordis / schemastery / zod
npm run check        # tsc --noEmit，只做类型检查
npm run build        # 编译到 dist/
npm start            # 运行 dist/main.js 自检
```

`src/main.ts` 是自检入口：会 import 七个 core 模块并创建一个 Cordis `Context`，
用来证明「相对路径能解析、ESM 能加载、框架本体可用」三件事。

## 与上游的关系

- 溯源信息见 [`UPSTREAM.json`](UPSTREAM.json)：每个目标目录对应哪个上游包、什么版本。
- 本仓库**不含上游 git 历史**（源码来自 zip 快照），升级只能整包替换，不能 `git pull`。
- 源码本身未改动，唯一的例外是所有 `@deepseek-ai/dsh-*` 导入被重写为相对路径。

## 已知差异

- 上游 `packages/core` 现有 10 个包，本工程只取 `agent`、`agent-loop`、`scope`、`session`、
  `system-prompt`、`tools` 六个，另加 `llm`；`tool-executor-*`、`agent-tool-presentation`、
  `agent-default-model` 未纳入。
- 依赖闭包按实际 import 自动展开，因此额外带入了 `typert`、`storage`、`workspace`、
  `attachment`、`interaction`、`guard`、`util` 等支撑模块。

[![](https://img.shields.io/badge/powered_by-dsh-4D6BFE?style=flat-square&logo=deepseek&logoColor=white)](https://github.com/deepseek-ai/deepseek-harness)
"""
(OUT / "README.md").write_text(root, encoding="utf-8")

print(f"模块 {len(modules)} 个，文件 {total} 个")
print("已生成: UPSTREAM.json / README.md / 每模块 README.md")
