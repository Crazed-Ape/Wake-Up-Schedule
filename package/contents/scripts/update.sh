#!/usr/bin/env bash
# Downloads the newest copy of the widget from its repo and installs it over
# the current one. The widget runs this when you click Update; you can also
# run it yourself:  bash update.sh <archive url>
# It prints one line saying what happened. It changes nothing unless the
# download is complete and looks like the widget.
set -uo pipefail
url="${1:?give the archive url}"
tmp="$(mktemp -d)" || { echo "Couldn't make a temporary folder."; exit 1; }
trap 'rm -rf "$tmp"' EXIT

command -v kpackagetool6 >/dev/null || { echo "kpackagetool6 isn't installed."; exit 1; }
command -v curl >/dev/null || { echo "curl isn't installed."; exit 1; }
curl -fsSL --max-time 90 -o "$tmp/widget.tar.gz" "$url" || { echo "Couldn't download the update (no connection, or the repo isn't public)."; exit 2; }
tar -xzf "$tmp/widget.tar.gz" -C "$tmp" || { echo "The download was damaged."; exit 2; }
pkg="$(find "$tmp" -mindepth 2 -maxdepth 2 -type d -name package | head -n 1)"
[ -n "$pkg" ] && [ -f "$pkg/metadata.json" ] && grep -q '"io.github.crazedape.wakeup"' "$pkg/metadata.json" \
    || { echo "The download didn't contain the widget."; exit 2; }
kpackagetool6 --type Plasma/Applet --upgrade "$pkg" >/dev/null 2>"$tmp/err" || { echo "Installing failed: $(head -c 200 "$tmp/err")"; exit 3; }
echo "installed"
