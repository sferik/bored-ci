# Types in two terminals that screen shows one above the other. Hide stops the recording while the terminals go on.
Output local-worker.gif
Set Shell bash
Set FontSize 14
Set Width 1300
Set Height 1000
Set Padding 12
Set TypingSpeed 22ms
Set Theme "Dracula"

Hide
Type "cd $BORED_CI_ROOT && source docs/media/local-worker/env.sh && screen -c $BORED_CI_ROOT/docs/media/local-worker/screenrc" Enter
Sleep 2s
Show

Type "# The laptop waits for a pull request of mine to help." Enter
Type "bored-ci work dblock/bored-ci" Enter
Sleep 4s

Ctrl+A
Tab
Type "# In another terminal: change a test and open a pull request." Enter
Type "git switch -q -c dblock/local-worker-demo-edit" Enter
Type "echo '// Takes the cart total.' >> demo/local-worker/test/cart.test.js" Enter
Type 'git commit -q -a -m "Described the cart test."' Enter
Sleep 1s
Type "git push -q -u origin HEAD" Enter
Sleep 5s
Type 'gh pr create --base dblock/local-worker-demo --fill --body "A throwaway pull request of the demo recording. Written by an AI (Claude) acting on behalf of @dblock."' Enter
Sleep 5s
Type "gh run list -R dblock/bored-ci --workflow demo-local-worker.yml -L 1" Enter
Sleep 4s

Ctrl+A
Tab
Hide
Sleep 24s
Show
Sleep 3s
Type "y" Enter
Sleep 8s
Hide
Sleep 30s
Show
Sleep 8s
Hide
Sleep 40s
Ctrl+A
Tab
Type "export RUN_URL=$(run_url)" Enter
Sleep 4s
Show
Type "# The run is done. The report lists the laptop's worker." Enter
Type "bored-ci status $RUN_URL" Enter
Sleep 8s
