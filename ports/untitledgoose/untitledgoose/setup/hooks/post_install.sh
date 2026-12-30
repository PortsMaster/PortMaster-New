# shellcheck shell=bash
# post_install hook (sourced by the setup's patchscript: $S = setup/, $GAMEDIR = the port folder):
# the game's sound engine. The game is built with FMOD Studio 1.10.05; the port ships FMOD's own
# arm64-v8a Android libraries of that version (setup/files/, from FMOD Engine 1.10.05 for Android)
# and the runtime loads them instead of its silent built-in FMOD (docs/plugins.md, "FMOD").
for f in libfmod.so libfmodstudio.so; do
  [ -f "$S/files/$f" ] || fail "This release has no $f (setup/files)."
  cp "$S/files/$f" "$GAMEDIR/lib/$f" || fail "Could not install $f."
done
sed -i 's/^map fmodstudio stub fmod$/map fmodstudio lib libfmodstudio.so/' "$GAMEDIR/plugins.map" \
  || fail "Could not write plugins.map."
grep -q '^map fmodstudio lib libfmodstudio.so$' "$GAMEDIR/plugins.map" || fail "plugins.map has no line for fmodstudio."
