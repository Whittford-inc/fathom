#!/usr/bin/env bash
# Fathom - Ollama setup for Mac and Linux. Safe to run again.
# Installs Ollama if needed, lets the Fathom site talk to it, and downloads a model.
set -eu
SITE="https://whittford-inc.github.io"
PAGE="$SITE/fathom/?ollama=on"
API="http://127.0.0.1:11434"

die() { echo; echo "Setup stopped: $1"; exit 1; }
up() { curl -fs -o /dev/null "$API/api/version"; }
wait_up() { for _ in $(seq 60); do up && return 0; sleep 1; done; die "Ollama did not start. Open it, then run this again."; }
allowed() { case ",$1," in *",$SITE,"*|*",*,"*) return 0;; *) return 1;; esac; }

mac() {
  if [ ! -d /Applications/Ollama.app ] && ! command -v ollama >/dev/null; then
    echo "[1/3] Installing Ollama..."
    tmp=$(mktemp -d)
    curl -fL --retry 3 -o "$tmp/o.zip" https://ollama.com/download/Ollama-darwin.zip || die "Ollama could not be downloaded."
    ditto -xk "$tmp/o.zip" "$tmp" && codesign --verify --deep "$tmp/Ollama.app" || die "The download could not be verified."
    mv "$tmp/Ollama.app" /Applications/ || die "Could not write to Applications. Install Ollama from ollama.com, then run this again."
    rm -rf "$tmp"
  fi
  PATH="$PATH:/usr/local/bin:/opt/homebrew/bin:/Applications/Ollama.app/Contents/Resources"
  echo "[2/3] Allowing Fathom to use Ollama..."
  cur=$(launchctl getenv OLLAMA_ORIGINS || true)
  if ! allowed "$cur"; then
    new="${cur:+$cur,}$SITE"
    launchctl setenv OLLAMA_ORIGINS "$new"
    # launchctl forgets this at restart, so set it again at each login.
    agent="$HOME/Library/LaunchAgents/io.github.whittford-inc.fathom.ollama.plist"
    mkdir -p "$(dirname "$agent")"
    cat > "$agent" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>Label</key><string>io.github.whittford-inc.fathom.ollama</string>
<key>ProgramArguments</key><array><string>/bin/launchctl</string><string>setenv</string><string>OLLAMA_ORIGINS</string><string>$new</string></array>
<key>RunAtLoad</key><true/>
</dict></plist>
PLIST
    osascript -e 'quit app "Ollama"' >/dev/null 2>&1 || true
    sleep 2
  fi
  up || open -a Ollama || die "Ollama could not be opened."
  wait_up
  GB=$(( $(sysctl -n hw.memsize) / 1073741824 ))
}

linux() {
  if ! command -v ollama >/dev/null; then
    echo "[1/3] Installing Ollama (this may ask for your password)..."
    curl -fsSL https://ollama.com/install.sh | sh || die "Ollama did not finish installing."
  fi
  echo "[2/3] Allowing Fathom to use Ollama..."
  if command -v systemctl >/dev/null && systemctl cat ollama >/dev/null 2>&1; then
    cur=$(systemctl show ollama -p Environment --value | tr ' ' '\n' | sed -n 's/^OLLAMA_ORIGINS=//p' | tail -1)
    if ! allowed "$cur"; then
      sudo mkdir -p /etc/systemd/system/ollama.service.d
      printf '[Service]\nEnvironment="OLLAMA_ORIGINS=%s"\n' "${cur:+$cur,}$SITE" | sudo tee /etc/systemd/system/ollama.service.d/zz-fathom.conf >/dev/null
      sudo systemctl daemon-reload && sudo systemctl restart ollama
    fi
  elif ! up; then
    OLLAMA_ORIGINS="${OLLAMA_ORIGINS:+$OLLAMA_ORIGINS,}$SITE" nohup ollama serve >/dev/null 2>&1 &
  else
    echo "      Ollama is already running without a service. If Fathom can't connect, restart it with OLLAMA_ORIGINS=$SITE"
  fi
  wait_up
  GB=$(( $(sed -n 's/^MemTotal: *\([0-9]*\).*/\1/p' /proc/meminfo) / 1048576 ))
}

main() {
  echo "Fathom - Ollama setup. Downloads 2 to 5 GB. Press Ctrl+C to cancel."
  case "$(uname -s)" in Darwin) mac;; Linux) linux;; *) die "This script is for Mac and Linux.";; esac
  model=llama3.2:3b
  if [ "$GB" -ge 12 ] || ollama list 2>/dev/null | grep -q '^llama3.1:8b'; then model=llama3.1:8b; fi
  echo "[3/3] Getting the AI model $model. This is the slow part..."
  ollama pull "$model" </dev/null || die "The model did not finish downloading. Run this again to continue."
  echo "All done. Opening Fathom. If the browser asks to access your local network, choose Allow."
  if [ "$(uname -s)" = Darwin ]; then open "$PAGE"; else xdg-open "$PAGE" >/dev/null 2>&1 || echo "Open $PAGE"; fi
}
main "$@"
