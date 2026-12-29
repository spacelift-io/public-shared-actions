const { execSync } = require('child_process');

const script = process.env.INPUT_AFTER;
if (script) {
  execSync(script, { stdio: 'inherit', shell: '/bin/bash' });
}
