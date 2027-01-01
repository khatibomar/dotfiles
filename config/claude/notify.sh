#!/bin/sh
# Shows a desktop notification when an agent needs the user.
# Input: a message as arguments, or Claude Code hook JSON on stdin.
if [ $# -gt 0 ]; then
	kind=needs_input
	msg=$*
	dir=$PWD
	session=${CLAUDE_CODE_SESSION_ID:-manual}
else
	eval "$(jq -r '@sh "
		kind=\(.notification_type // .tool_name // "needs_input")
		msg=\(.tool_input.questions[0].question? // .message // "Waiting for your input")
		dir=\(.cwd // "")
		session=\(.session_id // "manual")"')"
fi

project=$(basename "${dir:-unknown}")
case $kind in
idle_prompt)
	title="Claude stopped: $project"
	urgency=normal
	;;
*)
	title="Claude needs you: $project"
	urgency=critical
	;;
esac

if [ "$(uname)" = Darwin ]; then
	exec osascript -e 'on run argv
		display notification (item 2 of argv) with title (item 1 of argv) sound name "Ping"
	end run' "$title" "$msg"
fi

# Each session replaces its own notification, so they do not pile up.
id_file="${XDG_RUNTIME_DIR:-$HOME/.cache}/claude-notify-$(printf '%s' "$session" | tr -cd 'A-Za-z0-9-')"
old_id=$(cat "$id_file" 2>/dev/null)
body=$(printf '%s' "$msg" | cut -c1-300 | sed 's/&/\&amp;/g; s/</\&lt;/g; s/>/\&gt;/g')

notify-send -a "Claude Code" -i dialog-question -u "$urgency" \
	-h string:sound-name:message-new-instant \
	-r "${old_id:-0}" -p -- "$title" "$body" >"$id_file"
