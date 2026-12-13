# Recording the Local Worker Demo

`local-worker.tape` is a [vhs](https://github.com/charmbracelet/vhs) script that types the commands of the [local worker demo](../../local-workers.md#demo) in one terminal. The GIF is not committed: it is uploaded to GitHub and embedded in the documentation.

## Recording

You need `vhs` with `ttyd` and `ffmpeg`, `screen`, a built CLI (`npm run build`), the `gh` CLI signed in, git that can push to `dblock/bored-ci`, and an `ssh-ed25519` key of your GitHub login in `ssh-agent`. The `Demo Local Worker` workflow allows `dblock`, so change `allow` for another login.

Run `docs/media/local-worker/record.sh`. It clones the branch of the demo, and `local-worker.tape` types in two terminals that `screen` shows one above the other: the laptop's `bored-ci work dblock/bored-ci` in the first, and in the second a commit of a comment in a test, a push to `dblock/local-worker-demo-edit` and a pull request, which starts the workflow. When the run is done, the tape prints its report with `bored-ci status`. The script then closes the pull request, deletes its branch, cancels the runs of that branch that are still going and removes its clones.

The pull request also starts the other workflows of the repository, so each recording costs a round of CI. Nothing is merged.

## What Is Cut

The tape hides waits: for the run's queue to be ready, for the laptop to take tasks, and for the run to finish. The terminals go on while it is hidden, so what the GIF shows is real output, with gaps. A typed comment says so for the end. `laptop.cjs` shows the host name `laptop`, and `env.sh` keeps the cache directory out of the home directory, so that the recording shows neither.
