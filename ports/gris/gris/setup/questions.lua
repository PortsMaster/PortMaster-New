-- Asked by PortMaster's patcher before the setup starts (PATCHER_QUESTIONS in the launcher);
-- each answer reaches setup/patchscript as <id>=<value> in its environment.
return {
  {
    id = "PICTURE",
    question = "Picture: Automatic gives handhelds with up to 1.5 GB of RAM the lighter one (faster, the same game) and others the PC one.",
    options = {
      { "auto", "Automatic (recommended)" },
      { "handheld", "Lighter (faster)" },
      { "full", "As on PC" },
    },
  },
}
