#!/usr/bin/env bash
set -euo pipefail
shopt -s nullglob
LC_ALL=C

art=$1 palette=$2 out=$3
[[ $palette =~ ^[0-9a-f]{48}$ ]]
names=(base surface text textSoft textDim accent accentHi danger)

table=()
for ((n = 0; n < 256; n++)); do
  c=$n
  for ((k = 0; k < 8; k++)); do
    c=$((c & 1 ? (c >> 1) ^ 0xedb88320 : c >> 1))
  done
  table[n]=$c
done

mkdir -p "$out"
script=$(<"$art/sylvaris.script")
for i in "${!names[@]}"; do
  hex=${palette:i*6:6}
  r=$((16#${hex:0:2})) g=$((16#${hex:2:2})) b=$((16#${hex:4:2}))
  script=${script//@${names[i]}@/$r / 255, $g / 255, $b / 255}
  masks=("$art/${names[i]}".*.head)
  ((${#masks[@]})) || continue
  crc=$((0xffffffff))
  for byte in 80 76 84 69; do
    crc=$((table[(crc ^ byte) & 255] ^ (crc >> 8)))
  done
  for ((n = 0; n < 256; n++)); do
    crc=$((table[(crc ^ r) & 255] ^ (crc >> 8)))
    crc=$((table[(crc ^ g) & 255] ^ (crc >> 8)))
    crc=$((table[(crc ^ b) & 255] ^ (crc >> 8)))
  done
  printf -v sum '%08x' $((crc ^ 0xffffffff))
  printf -v colors "%.0s\\\\x${hex:0:2}\\\\x${hex:2:2}\\\\x${hex:4:2}" {1..256}
  printf "\\x00\\x00\\x03\\x00PLTE$colors\\x${sum:0:2}\\x${sum:2:2}\\x${sum:4:2}\\x${sum:6:2}" >"$out/palette"
  for mask in "${masks[@]}"; do
    name=${mask##*/"${names[i]}".}
    cat "$mask" "$out/palette" "${mask%.head}.tail" >"$out/${name%.head}.png"
  done
done
rm -f "$out/palette"
printf '%s\n' "$script" >"$out/sylvaris.script"
printf '%s\n' "[Plymouth Theme]" "Name=Sylvaris" "Description=Asks for the disk passphrase in the style of Sylvaris" "ModuleName=script" "" "[script]" "ImageDir=$out" "ScriptFile=$out/sylvaris.script" >"$out/sylvaris.plymouth"
