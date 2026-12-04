#!/usr/bin/env sh
# Gradle bootstrap that prefers preinstalled system Gradle (e.g. /opt/gradle/gradle-9.3.1)
# before falling back to downloading the distribution pinned in gradle-wrapper.properties.
set -eu
ROOT_DIR=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
if [ -x "/opt/gradle/gradle-9.3.1/bin/gradle" ]; then
  exec "/opt/gradle/gradle-9.3.1/bin/gradle" -p "$ROOT_DIR" "$@"
fi
if command -v gradle >/dev/null 2>&1; then
  exec gradle -p "$ROOT_DIR" "$@"
fi
GRADLE_USER_HOME=${GRADLE_USER_HOME:-"$HOME/.gradle"}
VERSION="9.3.1"
BASE="$GRADLE_USER_HOME/manual-distributions"
DIST="$BASE/gradle-$VERSION"
BIN="$DIST/bin/gradle"
if [ ! -x "$BIN" ]; then
  mkdir -p "$BASE"
  ARCHIVE="$BASE/gradle-$VERSION-bin.zip"
  echo "Gradle $VERSION belum ada. Mengunduh distribusi resmi…"
  curl -fL --retry 3 "https://services.gradle.org/distributions/gradle-$VERSION-bin.zip" -o "$ARCHIVE"
  unzip -q -o "$ARCHIVE" -d "$BASE"
fi
exec "$BIN" -p "$ROOT_DIR" "$@"
