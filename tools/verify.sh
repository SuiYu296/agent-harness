#!/usr/bin/env bash
# 实验三验收脚本：一次跑完，输出可直接截图。
set -euo pipefail
cd "$(dirname "$0")/.."

echo "=================================================="
echo " 实验三：DeepSeek Harness core 最小实现 —— 验收"
echo " 时间：$(date '+%Y-%m-%d %H:%M:%S')"
echo " 主机：$(hostname)   用户：$(whoami)"
echo "=================================================="
echo

echo "[1/6] 运行环境"
echo "  node : $(node -v)"
echo "  npm  : $(npm -v)"
echo "  tsc  : $(npx tsc -v)"
echo

echo "[2/6] 工程结构（src/ 下两层的模块目录）"
find src -mindepth 1 -maxdepth 2 -type d | sort | sed 's/^/  /'
echo

echo "[3/6] 规模统计"
echo "  模块数    : $(find src -mindepth 2 -name '*.ts' -printf '%h\n' | sort -u | wc -l)"
echo "  TS 文件数 : $(find src -name '*.ts' | wc -l)（含手写入口 src/main.ts）"
echo "  代码行数  : $(find src -name '*.ts' -exec cat {} + | wc -l)"
echo "  源码体积  : $(du -sh src | cut -f1)"
echo

echo "[4/6] 类型检查（tsc --noEmit）"
if npx tsc -p tsconfig.json --noEmit; then
  echo "  结果：0 errors"
fi
echo

echo "[5/6] 构建（tsc -> dist/）"
npm run build >/dev/null 2>&1
echo "  dist 产物：$(find dist -name '*.js' | wc -l) 个 .js"
echo

echo "[6/6] 运行时自检（node dist/main.js）"
node dist/main.js
echo
echo "=================================================="
echo " 实验三验收通过"
echo "=================================================="
