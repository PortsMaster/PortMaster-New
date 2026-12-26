# Crossy Road's post_install step, sourced by the setup (setup/patchscript) once the game is
# installed: GAMEDIR=. (paths stay relative), S=setup, fail() and step() are the setup's.
# The patch goes into the player's own libil2cpp.so through setup/files/il2cpp_stub
# (tools/il2cpp_stub), which finds methods by name in the game's metadata, so a newer build of the
# game is patched the same way. Running it again changes nothing.

stub="$S/files/il2cpp_stub"
[ -f "$stub" ] || fail "The setup's patch tool (setup/files/il2cpp_stub) is missing: unzip the port's release again."
chmod +x "$stub" 2>/dev/null

# Without Google Play services the game's Firebase app cannot be
# created, and the first Crashlytics call (BootController.Awake -> CrashlyticsBootStage ->
# Crashlytics.SetCustomKey) throws a TypeInitializationException that ends the boot before the
# title screen. Crashlytics' static methods become no-ops.
"$stub" "$GAMEDIR/lib/libil2cpp.so" "$GAMEDIR/base.apk" \
  Firebase.Crashlytics.dll Firebase.Crashlytics.Crashlytics \
  SetCustomKey LogException set_IsCrashlyticsCollectionEnabled \
  'LogExceptionAsFatal?' 'set_ReportUncaughtExceptionsAsFatal?' \
  'get_ReportUncaughtExceptionsAsFatal:false?' 'Initialize?'
case $? in
  0) ;;
  3) echo "this build of the game has no Firebase Crashlytics: nothing to patch" ;;
  *) fail "This build of Crossy Road cannot be patched for the handheld (see patchlog.txt): please report its version." ;;
esac

