#!/bin/sh
# Print one JSON line per recent oc run, newest first.
dir="${OC_RUNS:-$HOME/.local/state/oc}"
cd "$dir" 2>/dev/null || exit 0
now=$(date +%s)
ls -t | head -n "${1:-25}" | while read -r d; do
  [ -f "$d/meta.json" ] || continue
  ended=0
  if [ -f "$d/result.json" ]; then
    st=$(jq -r '.state // "done"' "$d/result.json")
    secs=$(jq -r '.seconds // 0' "$d/result.json")
    ended=$(jq -r '.ended // 0' "$d/result.json")
  else
    started=$(jq -r '.started // 0' "$d/meta.json")
    secs=$((now - started))
    if [ -f "$d/pid" ] && kill -0 "$(cat "$d/pid")" 2>/dev/null; then st=running; else st=lost; fi
  fi
  idle=$((now - $(stat -c %Y "$d/events.jsonl" 2>/dev/null || echo "$now")))
  stats='{"tools":0,"tokens":0,"activity":""}'
  if [ -s "$d/events.jsonl" ]; then
    stats=$(jq -sc '
      def arg: (.command // .filePath // .pattern // .path // .url // .description // "") | tostring | split("\n")[0] | .[0:60];
      [.[] | select(.type == "tool_use")] as $t
      | [.[] | select(.type == "step_finish") | .part.tokens] as $s
      | {tools: ($t | length),
         tokens: ((($s | last // {}) | (.input // 0) + (.cache.read // 0)) + ($s | map((.output // 0) + (.reasoning // 0)) | add // 0)),
         activity: (($t | last // null) | if . == null then "" else "\(.part.tool)(\(.part.state.input // {} | arg))" end)}' \
      "$d/events.jsonl" 2>/dev/null || echo "$stats")
  fi
  jq -c --arg st "$st" --argjson secs "$secs" --argjson idle "$idle" --argjson ended "$ended" --argjson stats "$stats" \
    '{run, name, state: $st, started: (.started // 0), ended: $ended, seconds: $secs, idle: $idle,
      readonly: (.readonly // false), worktree: (.worktree // ""), depth: (.depth // 0), parent: (.parent // "")} + $stats' "$d/meta.json"
done
