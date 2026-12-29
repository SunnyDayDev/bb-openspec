#!/usr/bin/env bash
set -euo pipefail

# Run from the repository root. Read both the version and files from the commit.
name=$(git show HEAD:package.json | node -p 'const p = JSON.parse(require("fs").readFileSync(0)); p.name + "-" + p.version')
out=$(mktemp -d)
git archive --format=tar --prefix="$name/" HEAD -- \
  package.json package-lock.json tsconfig.json src assets skills \
  README.md CHANGELOG.md docs/architecture.md |
  gzip -n > "$out/$name.tar.gz"

cd "$out"
shasum -a 256 "$name.tar.gz" > SHA256SUMS
pwd
