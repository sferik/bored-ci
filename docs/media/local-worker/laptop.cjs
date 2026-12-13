// Preloaded by env.sh so that the recording shows the host name "laptop" in place of the machine's own.
const os = require('node:os');
os.hostname = () => 'laptop';
require('node:module').syncBuiltinESMExports();
