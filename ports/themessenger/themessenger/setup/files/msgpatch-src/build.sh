#!/bin/sh
# builds setup/files/msgpatch (aarch64, self-contained) from Program.cs, as portmaster-unity's
# tools/asmpatch/build.sh builds asmpatch
set -e
cd "$(dirname "$0")"
dotnet publish msgpatch.csproj -c Release -r linux-arm64 --self-contained -p:PublishSingleFile=true \
  -p:PublishTrimmed=true -p:InvariantGlobalization=true -p:DebugType=none -p:TrimmerRemoveSymbols=true -o out
cp out/msgpatch ../msgpatch
