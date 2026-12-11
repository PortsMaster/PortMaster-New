Install Alto's Adventure from Google Play on your own ARM64 Android device.

On the device, open AntiSplit M, choose "Select from installed apps", select
Alto's Adventure, and save the merged APK. Copy that APK into this folder.

If you have Android Debug Bridge (adb) set up, run
  adb shell pm path com.noodlecake.altosadventure
and use adb pull on each returned APK path (omit the package: prefix). Copy
base.apk and its split APKs, including the ARM64 split, into this folder.

Use one of these methods, then launch the port to import the game files.
