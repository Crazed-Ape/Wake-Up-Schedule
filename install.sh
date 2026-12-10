#!/usr/bin/env bash
# Installs the widget for the current user, upgrades it if it's already
# there, or removes it:
#     ./install.sh            install or upgrade
#     ./install.sh --remove   uninstall
# Run it as yourself in a normal terminal: no sudo, and not from inside a sandbox.
set -euo pipefail
here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
id="io.github.crazedape.wakeup"
tool=(kpackagetool6 --type Plasma/Applet)
# Where this clone is, so the widget can offer "Install from your clone" after a git pull.
record="${XDG_CONFIG_HOME:-$HOME/.config}/wake-up-schedule/clone-path"
remember() { mkdir -p "$(dirname "$record")" && printf '%s\n' "$here" > "$record"; }

if ! command -v kpackagetool6 >/dev/null; then
    echo "kpackagetool6 isn't on this system, so this isn't Plasma 6 (or the tool isn't installed). Nothing was changed."
    exit 1
fi
version="$(sed -n 's/.*"Version": *"\([^"]*\)".*/\1/p' "$here/package/metadata.json")"
installed=no
"${tool[@]}" --show "$id" >/dev/null 2>&1 && installed=yes

if [ "${1:-}" = "--remove" ]; then
    if [ "$installed" = yes ]; then
        "${tool[@]}" --remove "$id"
        rm -f "$record"; rmdir "$(dirname "$record")" 2>/dev/null || true
        echo "Removed. If it's still on a panel, right-click it there and remove it too."
    else
        echo "It isn't installed. Nothing was changed."
    fi
elif [ "$installed" = yes ]; then
    "${tool[@]}" --upgrade "$here/package"
    remember
    echo
    echo "Upgraded to $version. Plasma keeps the old version loaded until its shell restarts:"
    echo "    systemctl --user restart plasma-plasmashell.service"
    echo "From now on, after a git pull, the bottom of the card offers to install it for you."
else
    "${tool[@]}" --install "$here/package"
    remember
    echo
    echo "Installed $version. Right-click a panel > Add or Manage Widgets > search for \"Wake-Up Schedule\"."
fi
