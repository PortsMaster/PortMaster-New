-- Asked by the setup screen before the setup starts, on a screen narrower than 16:9 (the launcher picks this file
-- there, questions.lua elsewhere); each answer reaches setup/patchscript as <id>=<value> in its environment.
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
  {
    id = "ASPECT",
    question = "Screen: GRIS is made for 16:9. On this screen it can keep black bars above and below, or fill the screen and show more of the world above and below.",
    options = {
      { "16:9", "Black bars (as made)" },
      { "tall", "Fill the screen" },
    },
  },
}
