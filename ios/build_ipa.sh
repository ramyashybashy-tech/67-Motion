#!/usr/bin/env bash
# Build 67 Motion for iPhone and make an .ipa file.
# Run this on a Mac with Xcode installed.
#
#   cd ios
#   ./build_ipa.sh                # unsigned .ipa (sign later with AltStore / Sideloadly)
#   TEAM_ID=ABCDE12345 ./build_ipa.sh   # signed .ipa with your Apple Developer team
set -euo pipefail
cd "$(dirname "$0")"

if ! command -v xcodebuild >/dev/null 2>&1; then
  echo "xcodebuild not found. Run this script on macOS with Xcode."
  exit 1
fi
if ! command -v xcodegen >/dev/null 2>&1; then
  echo "xcodegen not found. Install it with: brew install xcodegen"
  exit 1
fi

echo "1/4 Copy the web app into the iOS bundle..."
rm -rf SoulMotion/web
mkdir -p SoulMotion/web
cp -R ../public/. SoulMotion/web/

echo "2/4 Generate the Xcode project..."
xcodegen generate

echo "3/4 Archive the app..."
rm -rf build
if [ -n "${TEAM_ID:-}" ]; then
  xcodebuild -project SoulMotion.xcodeproj -scheme SoulMotion -configuration Release \
    -destination 'generic/platform=iOS' -archivePath build/SoulMotion.xcarchive \
    archive DEVELOPMENT_TEAM="$TEAM_ID" CODE_SIGN_STYLE=Automatic
else
  echo "No TEAM_ID set: building an unsigned archive. Sign the .ipa with AltStore, Sideloadly or TrollStore."
  xcodebuild -project SoulMotion.xcodeproj -scheme SoulMotion -configuration Release \
    -destination 'generic/platform=iOS' -archivePath build/SoulMotion.xcarchive \
    archive CODE_SIGNING_ALLOWED=NO CODE_SIGNING_REQUIRED=NO CODE_SIGN_IDENTITY=""
fi

APP="build/SoulMotion.xcarchive/Products/Applications/SoulMotion.app"
if [ ! -d "$APP" ]; then
  echo "Archive finished, but $APP was not found."
  exit 1
fi

echo "4/4 Pack Payload/ into an .ipa (zip)..."
rm -rf build/ipa
mkdir -p build/ipa/Payload
cp -R "$APP" build/ipa/Payload/
(cd build/ipa && zip -qry ../67Motion.ipa Payload)
echo "Done: $(pwd)/build/67Motion.ipa"
