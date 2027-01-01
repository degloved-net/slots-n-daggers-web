#!/usr/bin/env bash
set -euo pipefail
source "$(dirname "$0")/tools.sh"
need x86_64-w64-mingw32-gcc wine node
data="$1" assets="$2" out="$3" rendered="$work/sound"
export WINEPREFIX="$work/wine" WINEDEBUG=-all

rm -rf "$rendered" "$out"
mkdir -p "$rendered"
cp "$data/Plugins/x86_64/fmodstudio.dll" "$data/StreamingAssets"/*.bank "$rendered"
node "$root/scripts/used-sounds.mjs" "$assets" > "$rendered/used.txt"
x86_64-w64-mingw32-gcc -w -std=gnu99 -o "$rendered/render.exe" "$root/scripts/render-sounds.c"
cd "$rendered"
wine wineboot >/dev/null 2>&1
running=()
for part in {0..7}; do
    wine render.exe $part 8 Master.bank Master.strings.bank Ambience.bank Music.bank SFX.bank UI.bank > $part.txt &
    running+=($!)
done
for process in "${running[@]}"; do wait "$process" || fail 'a sound could not be rendered'; done
node "$root/scripts/cut-sounds.mjs" "$rendered" "$out"
rm -r "$rendered"
