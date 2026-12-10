#!/usr/bin/env bash
# Build a standalone native macOS app with the repository's locked dependencies.
set -Eeuo pipefail
stage="initialization"
trap 'printf "\nBuild failed during %s (exit %s). See the error above.\n" "$stage" "$?" >&2' ERR

cd "$(dirname "${BASH_SOURCE[0]}")/.."
if [[ "$(uname -s)" != Darwin ]]; then
  echo "This script requires macOS." >&2
  exit 1
fi

export PATH="$HOME/.cargo/bin:/opt/homebrew/bin:/opt/homebrew/opt/rustup/bin:/usr/local/bin:/usr/local/opt/rustup/bin:$PATH"

profile=release
launch=false
while [[ $# -gt 0 ]]; do
  case "$1" in
    --debug) profile=debug ;;
    --open) launch=true ;;
    *) echo "Usage: $0 [--debug] [--open]" >&2; exit 2 ;;
  esac
  shift
done

stage="checking prerequisites"
missing=0
for tool in node pnpm cargo rustc wasm-pack; do
  if ! command -v "$tool" >/dev/null 2>&1; then
    echo "Missing required tool: $tool" >&2
    missing=1
  fi
done
if [[ "$missing" != 0 ]]; then
  echo "Install prerequisites (Homebrew): brew install node pnpm rustup wasm-pack" >&2
  echo "Then run: rustup default stable" >&2
  exit 1
fi
if ! xcode-select -p >/dev/null 2>&1; then
  echo "Install Xcode Command Line Tools first: xcode-select --install" >&2
  exit 1
fi
if command -v rustup >/dev/null 2>&1; then
  stage="preparing Rust WebAssembly target"
  rustup target add wasm32-unknown-unknown
  # Homebrew's `rust` formula also installs a rustc/cargo into /opt/homebrew/bin,
  # and it wins over rustup once this script puts /opt/homebrew/bin on PATH.
  # That compiler ships no wasm32 std and rejects rustup's (different build
  # flags give "found crate `core` compiled by an incompatible version of
  # rustc", E0514), so pin every Rust invocation in this build to the same
  # rustup-managed toolchain instead of relying on PATH resolution.
  if ! rustup_bin="$(dirname "$(rustup which rustc)")" || [[ ! -x "$rustup_bin/rustc" ]]; then
    echo "Could not locate a rustup-managed Rust toolchain." >&2
    exit 1
  fi
  if [[ ! -x "$rustup_bin/cargo" ]]; then
    echo "Rust toolchain at $rustup_bin is missing cargo." >&2
    exit 1
  fi
  export PATH="$rustup_bin:$PATH"
  export RUSTC="$rustup_bin/rustc"
  export CARGO="$rustup_bin/cargo"
  # `rustup target add` above must have landed in this exact toolchain.
  if [[ ! -d "$("$RUSTC" --print sysroot)/lib/rustlib/wasm32-unknown-unknown/lib" ]]; then
    echo "Rust toolchain $("$RUSTC" -vV | head -n 1) has no wasm32-unknown-unknown std." >&2
    echo "Run: rustup target add wasm32-unknown-unknown" >&2
    exit 1
  fi
  echo "==> Using $("$RUSTC" -vV | head -n 1)"
fi

stage="installing locked JavaScript dependencies"
echo "==> Installing dependencies"
pnpm install --frozen-lockfile

stage="building native $profile bundle"
echo "==> Building Keymano ($profile, $(uname -m))"
# Resolve the target directory through Cargo so CARGO_TARGET_DIR also works.
target_dir="$(cargo metadata --no-deps --format-version 1 | node -e 'let s="";process.stdin.on("data",c=>s+=c);process.stdin.on("end",()=>console.log(JSON.parse(s).target_directory))')"
args=(tauri build --bundles app)
if [[ "$profile" == debug ]]; then args+=(--debug); fi
pnpm "${args[@]}"

stage="verifying output bundle"
app="$target_dir/$profile/bundle/macos/Keymano.app"
if [[ ! -x "$app/Contents/MacOS/keymano" ]]; then
  echo "Build returned successfully but executable not found: $app" >&2
  exit 1
fi
printf '\nBuild successful. Standalone app:\n%s\n' "$app"
if [[ "$launch" == true ]]; then
  stage="opening app"
  open -n "$app"
fi
