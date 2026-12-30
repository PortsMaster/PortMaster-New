-- Asked by PortMaster's patcher before the setup starts (PATCHER_QUESTIONS in the launcher);
-- each answer reaches setup/patchscript as <id>=<value> in its environment.
return {
  {
    id = "TEXTURES",
    question = "Textures: half size (needed on handhelds with 1 GB of RAM, sharper than their screens), or full size (2 GB or more)?",
    options = {
      { "0.5", "Half size (recommended)" },
      { "1.0", "Full size (2 GB of RAM or more)" },
    },
  },
}
