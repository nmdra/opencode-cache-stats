#!/bin/sh
set -eu

repo_dir=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
config_dir="${XDG_CONFIG_HOME:-$HOME/.config}/opencode"
destination="$config_dir/plugins/cache-stats"

mkdir -p "$destination"
find "$repo_dir/plugins/cache-stats" -maxdepth 1 -type f \
  \( -name '*.ts' -o -name '*.tsx' -o -name 'package.json' \) \
  ! -name '*.test.ts' ! -name 'test-helpers.ts' \
  -exec cp {} "$destination/" \;

printf 'Installed cache-stats into %s\n' "$destination"
printf 'Enable it in %s/cli.json with "./plugins/cache-stats".\n' "$config_dir"
