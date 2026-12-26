## Game Information
- **New Port for**: { Game Title }
- **URL**: { Link to project page or source control page }
- Testing Thread URL: 

## Authorship & Testing

- [ ] I wrote and understand this script/patch myself, or clearly marked which parts came from an AI assistant and reviewed them
- [ ] I can explain every non-standard line in my launch script

## Source

This port is (tick one):
- [ ] An open-source game or engine, or the owner released the source code
- [ ] A clean-room reimplementation
- [ ] A static recompilation built from the player's own copy, on the device or the player's computer (no prebuilt recompiled binary)

- [ ] The package contains no commercial game data, leaked code or console keys
- [ ] I read [What may be ported](https://github.com/PortsMaster/PortMaster-New/blob/main/CONTRIBUTING.md#what-may-be-ported) and this port meets it

## Submission Requirements

### CFW Tests
Ensure your game has been tested on all major CFWs:

- [ ] AmberELEC
- [ ] dArkOS
- [ ] muOS
- [ ] Knulli
- ROCKNIX
-> [ ] Libmali
-> [ ] Panfrost
-> [ ] Adreno (Optional)

### Resolution Tests
Test all major resolutions:
- [ ] 480x320 (Optional)
- [ ] 640x480
- [ ] 720x720 (Optional)
- [ ] Higher resolutions (e.g., 1280x720)

## File Structure
- Your port should have the following structure:
  - portname/
    - port.json
    - README.md
    - screenshot.png
    - cover.png
    - gameinfo.xml
    - Port Name.sh
    - portname/
      - <portfiles here>

## Script Conventions

Before submitting, check your launch script against a few recently merged ports of a similar type. 
If your script is significantly longer that or does over complicate things that don't appear in any merged port, remove that logic unless you can point to a game-specific reason it's needed. 
Reviewers will ask why non-standard logic is there.

## Additional Resources
For an in-depth guide on creating a pull request, refer to: [PortMaster Game Packaging Guide](https://portmaster.games/packaging.html#creating-a-pull-request)
