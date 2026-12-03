Copy the Steam Linux version of Retro City Rampage DX into this folder.

Required layout (as it appears in the Steam depot):

  gamedata/
  ├── retrocityrampage          (launch script, optional)
  ├── x86_64/
  │   ├── retrocityrampage      (game binary - REQUIRED)
  │   └── libsteam_api.so       (not used; the port ships a stub)
  ├── gamedata_sdl.bfp          (REQUIRED)
  ├── audio_music_Linux.bap     (REQUIRED)
  ├── audio_sfx_Linux.bap       (REQUIRED)
  ├── i386/                     (optional, can be deleted to save space)
  └── ...                       (any other depot files)

Only x86_64/, the .bfp, and the two .bap files are required. To save
space you can delete i386/ (unused 32-bit build), the top-level
retrocityrampage script, readme.txt, and
RetroCityRampage486_MS-DOS_v1.0.zip, though that zip is a standalone
DOS version of the game you may want to keep for DOSBox ports.

To get the depot on any OS, open steam://open/console in a browser and run:

    download_depot 204630 204633

then copy the contents of Steam/steamapps/content/app_204630/depot_204633/
here. Or install the game on a Linux PC/Steam Deck and copy its
steamapps/common/Retro City Rampage DX/ contents.

Save files (rtsave*.rsv, rcr_sdl.cfg, savefile.dat) are written into
this folder by the game and stay here, so progress is kept inside the
port folder.
