Put the Linux version of A Short Hike here, from GOG or Steam.

GOG: copy the Linux installer, a_short_hike_1_10_1_patched_85630.sh, into this folder as it is. The port unpacks it on first launch.

Steam: open steam://open/console in the Steam desktop client and enter:

download_depot 1055540 1055543 149383706910377774

After the download completes, find steamapps/content/app_1055540/depot_1055543 in your Steam installation. Copy AShortHike_Data into this folder. If MonoBleedingEdge is beside AShortHike_Data, copy that folder here too. Launch A Short Hike to convert the files on the handheld.

After first-time setup completes and the game launches successfully, the installer or the original Steam files in this directory can be removed to reclaim storage. Keep a copy on your computer for reinstalling or repatching. Keep ashorthike/player/, which contains the installed game and saves.

Optional translations

After first-time setup, exit the game and put your extracted translation CSV
in ashorthike/player/. For Korean, rename _LANG_Custom.yarn_lines.csv to
LANG_Korean.yarn_lines.csv, restart the game and select Korean in the
language menu. Earlier builds need a fresh conversion for this feature.
Back up your port folder and saves before reinstalling.
