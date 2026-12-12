#!/usr/bin/env bash
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../../.." && pwd -P)"
cd "$REPO_ROOT/src/HomeGenie/bin/Release/"
mkdir -p artifacts

# net10.0

runtimes=( linux-arm linux-arm64 linux-x64 linux-x64-cuda12 linux-x64-vulkan osx-x64 win-x64 win-x64-cuda12 win-x64-vulkan )
cd out

for runtime in "${runtimes[@]}"
do
  echo "Creating release bundle for '${runtime}' runtime."

  mv ${runtime} homegenie

  STARTUP_FILES=()

  # Windows uses the launcher; Unix startup scripts handle server restarts.
  case $runtime in
    win-*)
      cp ../launcher/HomeGenie.exe ./HomeGenie.exe
      cp "$REPO_ROOT/assets/deploy/portable/windows/README.txt" ./README.txt
      STARTUP_FILES=(HomeGenie.exe README.txt)
      ;;

    osx-*|linux-*)
      /bin/bash "$REPO_ROOT/assets/deploy/portable/prepare.sh" "$runtime" "$PWD"
      if [[ $runtime == osx-* ]]; then
          STARTUP_FILES=(start.command HomeGenie.app launcher README.txt)
      else
          STARTUP_FILES=(start.sh install-desktop.sh install-service.sh launcher README.txt)
      fi
      ;;
  esac

  zip homegenie-${VERSION_NUMBER}_${runtime}.zip -r homegenie "${STARTUP_FILES[@]}"
  mv homegenie-${VERSION_NUMBER}_${runtime}.zip ../artifacts/
  rm -rf homegenie "${STARTUP_FILES[@]}"

done
