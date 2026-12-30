#!/usr/bin/env bash
set -euo pipefail

mode=$1 art=$2 shared=${3:-}
var=/sys/firmware/efi/efivars/SylvarisColors-9f4e6a1c-3d5b-4c1e-8a72-5b0d6e2f7c94
live=/run/plymouth/sylvaris-themes

stored=
[[ -r $var ]] && stored=$(od -An -v -tx1 -j4 -N25 "$var" | tr -d ' \n')
colors=$stored

if [[ $mode == save ]]; then
  latest=
  for file in "$shared"/*/theme; do
    [[ -f $file && ( -z $latest || $file -nt $latest ) ]] && latest=$file
  done
  [[ -n $latest ]] || exit 0
  id=$(head -c 200 "$latest")
  [[ $id =~ ^[A-Za-z0-9._-]+$ ]] || exit 0
  theme=${latest%/*}/themes/$id.json
  [[ -f $theme ]] || exit 0
  colors=$(head -c 65536 "$theme" | jq -r '.colors | [.base, .surface, .text, .textSoft, .textDim, .accent, .accentHi, .danger] | join("") | ascii_downcase | gsub("#"; "")')
  [[ $colors =~ ^[0-9a-f]{48}$ ]] || exit 0
  if [[ $colors != "$stored" && -d ${var%/*} ]]; then
    bytes=$(mktemp)
    printf "$(sed 's/../\\x&/g' <<<"07000000$colors")" >"$bytes"
    [[ ! -e $var ]] || chattr -i "$var"
    dd if="$bytes" of="$var" bs=64 conv=notrunc status=none || echo "could not store the boot screen colors" >&2
    rm -f "$bytes"
  fi
fi

[[ $colors =~ ^[0-9a-f]{48}$ ]] || exit 0
"$BASH" "$art/tint.sh" "$art" "$colors" "$live/sylvaris"
ln -sfn "$live" /run/plymouth/themes
