#!/bin/bash

set -eu
cd "$(dirname "$0")"
# mkxp-z can mistake waveform caches for audio during extensionless lookup.
[ ! -d Audio ] || find Audio -type f -name '*.sfk' -exec rm -- {} +

installer="$PWD/gamedata/HC_EP1.exe"
[ -f "$installer" ] || exit 0

if [ -f Game.rgss3a ] || [ -d Data ]; then
  echo 'Game files already exist; leaving HC_EP1.exe untouched.'
  exit 0
fi

for item in Game.ini Audio Graphics Fonts; do
  if [ -e "$item" ]; then
    echo "Cannot install: $item already exists. HC_EP1.exe was kept." >&2
    exit 1
  fi
done

stage=$(mktemp -d "$PWD/.install-XXXXXX")
trap 'rm -rf -- "$stage"' EXIT

"$PWD/cabextract.${1:?Missing device architecture}" -q -d "$stage" "$installer"
for item in Game.ini Game.rgss3a; do
  if [ ! -s "$stage/$item" ]; then
    echo "The installer is missing or has an empty $item; HC_EP1.exe was kept." >&2
    exit 1
  fi
done
for item in Audio Graphics Fonts; do
  if [ ! -d "$stage/$item" ]; then
    echo "The installer is missing $item; HC_EP1.exe was kept." >&2
    exit 1
  fi
done

# These are RPG Maker editor labels and an audio editor waveform cache.
[ ! -d "$stage/Graphics/Tilesets" ] || find "$stage/Graphics/Tilesets" -type f -name '*.txt' -exec rm -- {} +
find "$stage/Audio" -type f -name '*.sfk' -exec rm -- {} +

# Move the archive last so an interrupted installation is not mistaken for a complete one.
for item in Game.ini Audio Graphics Fonts Game.rgss3a; do
  mv -n "$stage/$item" "$PWD/$item"
  if [ -e "$stage/$item" ]; then
    echo "Cannot install: $item already exists. HC_EP1.exe was kept." >&2
    exit 1
  fi
done
rm -- "$installer"
echo 'Game files installed successfully.'
