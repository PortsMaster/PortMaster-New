## PortMaster

PortMaster installs, updates and manages ports on Linux handhelds. It runs on AmberELEC, ArkOS, dArkOS, ROCKNIX, muOS, Knulli, UnofficialOS and other custom firmwares (CFWs).

PortMaster never installs or upgrades OS libraries. A port that needs a library the CFW doesn't ship keeps it in its own folder and uses it only while it runs.

To learn more visit [portmaster.games](https://portmaster.games/).

## This repository

This repo holds every PortMaster port (1500+), unzipped, one folder per port under `ports/`. Unzipped ports make every change visible in the diff, make scripts easy to review, and let porters learn from each other's ports. The release system rebuilds the zip only for ports that changed.

## Contributing

Want to add or update a port? Read [CONTRIBUTING.md](CONTRIBUTING.md): what we accept, how to submit a PR, and the files every port needs.

- [What may be ported](CONTRIBUTING.md#what-may-be-ported)
- [Packaging guide](https://portmaster.games/contribute/porting/packaging/)
- [Script templates](https://portmaster.games/contribute/porting/script-templates/)
- [PortMaster Discord](https://discord.gg/eqjK6yNQS4)

Using an AI assistant? Point it at [AGENTS.md](AGENTS.md).
