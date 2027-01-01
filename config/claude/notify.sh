#!/bin/sh
# Shows a desktop notification when an agent needs the user. A click opens its Konsole tab.
# Input: a message as arguments, or Claude Code hook JSON on stdin.

# Selects the Konsole tab of this session and brings its window to the front.
focus_tab() {
	tab=${KONSOLE_DBUS_SESSION##*/}
	window=$(busctl --user tree --list "$KONSOLE_DBUS_SERVICE" | grep -E '^/Windows/[0-9]+$' |
		while read -r w; do
			busctl --user call "$KONSOLE_DBUS_SERVICE" "$w" org.kde.konsole.Window sessionList |
				grep -q "\"$tab\"" && echo "$w" && break
		done)
	[ -n "$window" ] || return 1
	busctl --user call "$KONSOLE_DBUS_SERVICE" "$window" org.kde.konsole.Window setCurrentSession i "$tab"

	pid=$(busctl --user --json=short call org.freedesktop.DBus / org.freedesktop.DBus \
		GetConnectionUnixProcessID s "$KONSOLE_DBUS_SERVICE" | jq '.data[0]')
	tab_title=$(busctl --user --json=short call "$KONSOLE_DBUS_SERVICE" "$KONSOLE_DBUS_SESSION" \
		org.kde.konsole.Session title i 1 | jq '.data[0]')
	name="claude-focus-$$"
	script="$XDG_RUNTIME_DIR/$name.js"

	# Wayland lets only the compositor activate a window, so KWin runs this.
	cat >"$script" <<-JS
		const all = workspace.windowList().filter(w => w.pid === $pid && w.normalWindow);
		const target = all.find(w => w.caption.includes($tab_title)) || all[0];
		if (target) {
			target.minimized = false;
			workspace.activeWindow = target;
		}
	JS
	kwin="busctl --user --json=short call org.kde.KWin"
	id=$($kwin /Scripting org.kde.kwin.Scripting loadScript ss "$script" "$name" | jq '.data[0]')
	$kwin "/Scripting/Script$id" org.kde.kwin.Script run
	$kwin /Scripting org.kde.kwin.Scripting unloadScript s "$name"
	rm -f "$script"
}

# Runs detached: waits for a click, because the hook itself must end at once.
if [ "$1" = --wait-for-click ]; then
	state=$2
	old_id=$(sed -n 1p "$state" 2>/dev/null)
	old_pid=$(sed -n 2p "$state" 2>/dev/null)
	exec 3>"$state.new"
	notify-send -a "Claude Code" -i dialog-question -u "$3" \
		-h string:sound-name:message-new-instant \
		-r "${old_id:-0}" --id-fd=3 -A default=Open -- "$4" "$5" >"$state.click" 3>&3 &
	pid=$!
	exec 3>&-
	for _ in 1 2 3 4 5 6 7 8 9 10; do
		[ -s "$state.new" ] && break
		sleep 0.2
	done
	printf '%s\n%s\n' "$(cat "$state.new")" "$pid" >"$state"
	rm -f "$state.new"
	# The new notification replaced the old one, so its waiting process must not act on the click.
	[ "$(cat "/proc/${old_pid:-0}/comm" 2>/dev/null)" = notify-send ] && kill "$old_pid"
	wait "$pid" && grep -q default "$state.click" && rm -f "$state.click" && focus_tab
	exit
fi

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

body=$(printf '%s' "$msg" | cut -c1-300 | sed 's/&/\&amp;/g; s/</\&lt;/g; s/>/\&gt;/g')

if [ -z "$KONSOLE_DBUS_SESSION" ]; then
	exec notify-send -a "Claude Code" -i dialog-question -u "$urgency" \
		-h string:sound-name:message-new-instant -- "$title" "$body"
fi

# Each session replaces its own notification, so they do not pile up.
state="$XDG_RUNTIME_DIR/claude-notify-$(printf '%s' "$session" | tr -cd 'A-Za-z0-9-')"
setsid -f "$0" --wait-for-click "$state" "$urgency" "$title" "$body" </dev/null >/dev/null 2>&1
