#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
SKILL_SRC="$ROOT/skills/obwody/SKILL.md"

if [ ! -f "$SKILL_SRC" ]; then
  echo "install-skill.sh: missing $SKILL_SRC" >&2
  exit 1
fi

TARGETS=(
  "$HOME/.agents/skills/obwody"
  "$HOME/.claude/skills/obwody"
  "$HOME/.codex/skills/obwody"
  "$HOME/.config/opencode/skills/obwody"
  "$HOME/.gemini/antigravity/skills/obwody"
)

echo "Installing Obwody universal agent skill from $ROOT ..."
for dir in "${TARGETS[@]}"; do
  mkdir -p "$dir"
  cp "$SKILL_SRC" "$dir/SKILL.md"
  # Record local repo path so agents can find scripts/obwody-circuit & scripts/obwody-open immediately
  printf "%s\n" "$ROOT" > "$dir/.repo-path"
  echo "  ✓ $dir/SKILL.md"
done

# Optionally expose obwody-open & obwody-circuit in ~/.local/bin
mkdir -p "$HOME/.local/bin"
ln -sf "$ROOT/scripts/obwody-open" "$HOME/.local/bin/obwody-open"
ln -sf "$ROOT/scripts/obwody-circuit" "$HOME/.local/bin/obwody-circuit"
echo "  ✓ Linked obwody-open and obwody-circuit in ~/.local/bin"

echo ""
echo "Done! Your AI agents (Antigravity, Claude Code, OpenCode, Codex) can now generate,"
echo "verify, and open interactive Obwody (.obw) exercises directly in the browser."
