#!/usr/bin/env bash
# Records local-worker.gif with vhs: the laptop waits in one terminal, and in another a change is pushed to a throwaway
# branch and opened as a pull request, which starts a run of the Demo Local Worker workflow for the laptop to help. It
# needs vhs, ttyd, ffmpeg and screen, a built CLI (`npm run build`), the gh CLI signed in, git that can push to
# dblock/bored-ci, and an ssh-ed25519 key of your GitHub login in ssh-agent. It closes the pull request, deletes its
# branch and cancels its other runs at the end. Run it from anywhere.
set -euo pipefail
cd "$(dirname "$0")/../../.."
root="$PWD"
clone=/Users/Shared/bored-ci-demo-repo
branch=dblock/local-worker-demo-edit
cleanup() {
  pkill -f 'index.mjs work' || true
  gh pr close "$branch" -R dblock/bored-ci --delete-branch >/dev/null 2>&1 || true
  git -C "$clone" push -q origin --delete "$branch" 2>/dev/null || true
  for id in $(gh run list -R dblock/bored-ci --branch "$branch" --json databaseId,status --jq '.[] | select(.status != "completed") | .databaseId'); do
    gh run cancel "$id" -R dblock/bored-ci >/dev/null 2>&1 || true
  done
  rm -rf "$clone" /Users/Shared/bored-ci-demo
}
trap cleanup EXIT
rm -rf "$clone" /Users/Shared/bored-ci-demo
git clone -q --depth 1 --no-single-branch --branch dblock/local-worker-demo "$(git remote get-url origin)" "$clone"
cd docs/media/local-worker
BORED_CI_ROOT="$root" vhs local-worker.tape
