#!/usr/bin/env bash
# readestPM iOS test build (unsigned .ipa, re-signed on the user's side with a
# free Apple ID, e.g. Sideloadly). Run from apps/readest-app on macOS, after
# `tauri ios init` filled in the generated files and `git checkout .` put the
# committed project files back.
#   - bundle id com.primogin.readest instead of upstream's com.bilingify.readest;
#   - no upstream team id;
#   - no Share Extension and no widget: they need App Groups, which a free
#     Apple ID can't sign, and each would take one of its 3 app slots;
#   - no entitlements (Sign in with Apple, iCloud, App Groups, CarPlay,
#     associated domains all need a paid membership);
#   - home screen name readestPM;
#   - the kingfisher and swallow home screen icons, as alternate icons
#     (data/icons/ios), which the app picks with the bird (set_app_icon).
set -euo pipefail
apple=src-tauri/gen/apple
yml=$apple/project.yml

python3 - "$yml" <<'PY'
import re, sys
p = sys.argv[1]
s = open(p).read()
for target in ("ShareExtension", "ReadestWidget"):
    block = re.compile(r"\n      - target: %s\n        embed: true\n        codeSign: true" % target)
    s, n = block.subn("", s)
    if n != 1:
        sys.exit(f"project.yml: the {target} dependency is not where it was")
s = s.replace("com.bilingify.readest", "com.primogin.readest")
s, n = re.subn(r"DEVELOPMENT_TEAM: \S+", 'DEVELOPMENT_TEAM: ""', s)
if n == 0:
    sys.exit("project.yml: no DEVELOPMENT_TEAM to clear")
app = "        INFOPLIST_FILE: Readest_iOS/Info.plist\n"
if s.count(app) != 1:
    sys.exit("project.yml: the app's INFOPLIST_FILE is not where it was")
s = s.replace(app, app + '        ASSETCATALOG_COMPILER_ALTERNATE_APPICON_NAMES: "AppIcon-Kingfisher AppIcon-Swallow"\n')
open(p, "w").write(s)
PY

cat > "$apple/Readest_iOS/Readest_iOS.entitlements" <<'PLIST'
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict/>
</plist>
PLIST

for plist in src-tauri/Info-ios.plist "$apple/Readest_iOS/Info.plist"; do
  [ -f "$plist" ] || continue
  /usr/libexec/PlistBuddy -c "Delete :CFBundleDisplayName" "$plist" 2>/dev/null || true
  /usr/libexec/PlistBuddy -c "Add :CFBundleDisplayName string readestPM" "$plist"
  # Let the Files app show the app's folder (books, later MP3s).
  /usr/libexec/PlistBuddy -c "Delete :UIFileSharingEnabled" "$plist" 2>/dev/null || true
  /usr/libexec/PlistBuddy -c "Add :UIFileSharingEnabled bool true" "$plist"
  # The MP3 export's continued processing task on iOS 26 (ExportKeeper.swift).
  /usr/libexec/PlistBuddy -c "Delete :BGTaskSchedulerPermittedIdentifiers" "$plist" 2>/dev/null || true
  /usr/libexec/PlistBuddy -c "Add :BGTaskSchedulerPermittedIdentifiers array" "$plist"
  /usr/libexec/PlistBuddy -c "Add :BGTaskSchedulerPermittedIdentifiers:0 string com.primogin.readest.export.*" "$plist"
done

for bird in Kingfisher Swallow; do
  set_dir="$apple/Assets.xcassets/AppIcon-$bird.appiconset"
  mkdir -p "$set_dir"
  cp "../../data/icons/ios/AppIcon-$bird.png" "$set_dir/icon.png"
  cat > "$set_dir/Contents.json" <<'JSON'
{
  "images": [
    { "filename": "icon.png", "idiom": "universal", "platform": "ios", "size": "1024x1024" }
  ],
  "info": { "author": "xcode", "version": 1 }
}
JSON
done

# xcodegen expands ${VAR} from this shell: FORCE_COLOR must not be set.
(cd "$apple" && env -u FORCE_COLOR xcodegen generate)
grep -q 'com.primogin.readest' "$apple/Readest.xcodeproj/project.pbxproj"
