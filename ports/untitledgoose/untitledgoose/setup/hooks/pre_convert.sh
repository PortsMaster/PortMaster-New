# shellcheck shell=bash
# pre_convert hook (sourced by the setup's patchscript: $S = setup/, $D = the game's data folder): three data
# patches (1, 2 with setup/files/bytepatch, each changed only where its pattern is found exactly once; 3 with setup/files/meshslim).

chmod +x "$S/files/bytepatch" 2>/dev/null

# ---- 1. FMOD for Unity's settings
#
# FMOD for Unity's settings object (FMODStudioSettings in resources.assets) as the game ships it has
#   SampleRateSettings = [{Default, 0}] -> FMOD's platform default rate: 24 kHz on Android (48 kHz on a PC)
#   AutomaticSampleLoading = false  -> every sample loads from the card the first time it plays (sounds
#                                      150-650 ms late on a handheld's card)
# The patch sets the Default sample rate to 48000 on every handheld, and AutomaticSampleLoading = true
# only on handhelds with more than 1.5 GB of RAM: preloading costs about 150 MB, and on a 1 GB handheld
# (RG Cube XX, 2026-11-26) the garden then ran out of memory while loading.
# The pattern runs from the bank folder's string ("Assets\FMODBuilds") to the sample rate value:
# AutomaticEventLoading, AutomaticSampleLoading, ImportType, TargetAssetPath (""), SpeakerModeSettings
# [{Default, Stereo}], SampleRateSettings [{Default, <rate>}]. bytepatch changes it only where it is
# found exactly once.
B='11000000 41737365 74735c46 4d4f4442 75696c64 73000000 01000000'
mem_mb=$(awk '/^MemTotal:/{print int($2/1024)}' /proc/meminfo 2>/dev/null)
case "$mem_mb" in ""|*[!0-9]*) mem_mb=0;; esac
if [ "$mem_mb" -gt 1536 ]; then preload=01000000; else preload=00000000; fi
echo "FMOD settings: 48 kHz; samples preloaded: $([ $preload = 01000000 ] && echo yes || echo no) (RAM ${mem_mb} MB)"
"$S/files/bytepatch" "$D/resources.assets" \
  "$B 00000000 00000000 00000000 01000000 02000000 03000000 01000000 02000000 00000000" \
  "$B $preload 00000000 00000000 01000000 02000000 03000000 01000000 02000000 80bb0000" \
  || fail "Could not set the game's FMOD settings (resources.assets is not the one this port knows)."

# ---- 2. the starting quality level
# The quality level the game starts at. The build starts at Unity's level 5
# "Fantastic": shadows (4 cascades, 70 m), LOD bias 2.0, and through the game's PostProcessingManager TAA
# and ambient occlusion: the garden's ~3 million vertices are drawn four times a frame (depth-normals,
# depth, shadow map, main). The game's own Options > Graphics offers Low / Medium / High (levels 0 / 2 / 5)
# but never saves the choice, so every launch starts at the build's level. The port starts at level 0
# "Fastest" (the game's Low): no shadows, LOD bias 0.3, no post-processing. RG Cube XX garden, 2026-11-26:
# level 5 11.3 fps, level 2 16.6 fps, level 0 39 fps. Players can raise it in the game's options.
# Pattern: QualitySettings' m_CurrentQuality, the levels' count (6) and the first level's name ("Fastest").
"$S/files/bytepatch" "$D/globalgamemanagers" \
  "05000000 06000000 07000000 46617374 657374" \
  "00000000 06000000 07000000 46617374 657374" \
  || fail "Could not set the game's starting quality level (globalgamemanagers is not the one this port knows)."

# ---- 3. slimmer vertices for the garden's static-batch meshes
# level2's 38 "Combined Mesh (root: scene)" meshes (2.34 M vertices, the whole village drawn by static batching)
# carry a tangent none of their shaders reads, and a second UV set (read only by the swaying plants'
# SwayWithUV2) as float2 where half floats hold its values. meshslim drops the tangent and stores that set as
# half2: 44 -> 32 and 36 -> 28 bytes a vertex, the GPU's copy 95.6 -> 70.1 MB, the same picture (positions,
# normals, colors and uv0 unchanged; uv1 within 0.003). Its table (setup/files/meshslim.tsv, made by the port's
# tools/meshslim_table.py from the Steam depot's files) holds each mesh's offsets and its channel table as the
# game ships it; any other level2 is refused before anything changes.
chmod +x "$S/files/meshslim" 2>/dev/null
"$S/files/meshslim" "$D/level2" "$D/level2.resS" "$S/files/meshslim.tsv" \
  || fail "Could not slim the garden's meshes (level2 is not the one this port knows)."
