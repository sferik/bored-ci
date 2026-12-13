# Sets up the shell that the recording types in: a bare prompt, the built command as `bored-ci`, a token, and a cache
# directory that shows no home directory. record.sh sources it from the repository root.
export PS1='$ '
export TERM=xterm-256color
export GH_TOKEN="$(gh auth token)"
export XDG_CACHE_HOME=/Users/Shared/bored-ci-demo
run_url() { gh run list -R dblock/bored-ci --workflow demo-local-worker.yml --branch dblock/local-worker-demo-edit -L 1 --json url --jq '.[0].url'; }
export BORED_CI_CLI="$PWD/cli/dist/index.mjs"
export BORED_CI_HOST="$PWD/docs/media/local-worker/laptop.cjs"
bored-ci() { node --require "$BORED_CI_HOST" "$BORED_CI_CLI" "$@"; }
export -f bored-ci run_url
cd /Users/Shared || exit
clear
