# Crossy Road's game step, sourced by the setup (setup/patchscript) before it reads the game's
# files. game.unity_versions in port.toml names the build the port was tested with (6000.3.29f1,
# Crossy Road 7.16.0), which the setup would otherwise require exactly. Newer and older builds are
# let through: the package check (com.yodo1.crossyroad) still applies, and the post_install step
# patches by method name and refuses a build it cannot patch.
UNITY_VERSIONS=
