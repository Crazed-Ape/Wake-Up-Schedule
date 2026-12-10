#!/usr/bin/env bash
# Compares the installed widget with the copy in your clone of the repo, and
# installs the clone's copy over it. The widget runs this for the "Install
# from your clone" button; nothing here touches the network.
#
#   bash clone.sh check     prints one of:
#                             none                 no clone is on record
#                             missing              the recorded folder no longer holds the widget
#                             same VERSION         the clone and the installed copy are identical
#                             differs VERSION      they are not: the clone can be installed
#                           and, except for "none", the clone's folder on the next line
#   bash clone.sh install   installs the clone's copy; prints "installed" or what went wrong
#
# install.sh records where the clone is, in ~/.config/wake-up-schedule/clone-path.
set -uo pipefail
id="io.github.crazedape.wakeup"
record="${XDG_CONFIG_HOME:-$HOME/.config}/wake-up-schedule/clone-path"
installed="${XDG_DATA_HOME:-$HOME/.local/share}/plasma/plasmoids/$id"

[ -f "$record" ] || { echo "none"; exit 0; }
clone="$(head -n 1 "$record")"
package="$clone/package"
if [ ! -f "$package/metadata.json" ] || ! grep -q "\"$id\"" "$package/metadata.json"; then
    echo "missing"; echo "$clone"; exit 0
fi
version="$(sed -n 's/.*"Version": *"\([^"]*\)".*/\1/p' "$package/metadata.json" | head -n 1)"

case "${1:-check}" in
    check)
        if diff -rq "$package" "$installed" >/dev/null 2>&1; then echo "same $version"; else echo "differs $version"; fi
        echo "$clone"
        ;;
    install)
        command -v kpackagetool6 >/dev/null || { echo "kpackagetool6 isn't installed."; exit 1; }
        err="$(kpackagetool6 --type Plasma/Applet --upgrade "$package" 2>&1 >/dev/null)" || { echo "Installing failed: ${err:0:200}"; exit 3; }
        echo "installed"
        ;;
    *) echo "use: clone.sh check | install"; exit 1 ;;
esac
