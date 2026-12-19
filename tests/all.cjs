// Start the loopback server documented in README first.
const { execFileSync } = require('node:child_process')
for (const engine of ['chromium', 'webkit'])
  for (const name of [
    'render-stream',
    'browser',
    'contact',
    'fair',
    'order',
    'storage',
    'boot',
    'compat',
    'realtime',
    'round',
    'audio',
    'finale',
    'trivia',
    'starts',
    'intake',
    'preflight',
    'recovery',
    'locales',
    'deadline',
    'controls',
    'in-app',
    'release',
    'audio-memory',
  ]) {
    console.log(engine, name)
    execFileSync(process.execPath, [`tests/${name}.cjs`, engine], { stdio: 'inherit' })
  }
