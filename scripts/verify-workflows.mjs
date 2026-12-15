import { spawnSync } from 'node:child_process'

function check(command, ...args) {
  console.log('>', command, ...args)
  const child = spawnSync(command, args, { stdio: 'inherit', windowsHide: true })
  if (child.error) throw child.error
  if (child.status !== 0) process.exit(child.status ?? 1)
}

check('bun', 'run', 'typecheck')
check('bun', 'run', 'build')
check(process.execPath, 'dist/cli.mjs', '--version')
check(process.execPath, 'dist/cli.mjs', 'project-records', '--help')
check(process.execPath, 'scripts/check-release-docs.mjs')
check(process.execPath, 'scripts/verify-quality-pack.mjs')
check(process.env.AMIRAHCO_PYTHON || (process.platform === 'win32' ? 'python' : 'python3'),
  '-I', '-B', '-m', 'unittest', 'discover', '-s', 'vendor/amirahco-core-foundry/tests', '-v')
check('bun', 'run', 'test:intake-storage')
check(process.execPath, '--test', 'bin/startup-loading.test.mjs', 'tests/windows-updater.test.mjs', 'tests/windows-update-release.test.mjs')

// Isolate native UI mocks and provider setup so one suite cannot supply another's dependencies.
const test = (...args) => check('bun', 'test', '--feature=UNATTENDED_RETRY', '--max-concurrency=1', ...args)
test('src/skills/bundled/amirahcoCore.test.ts', 'src/skills/bundled/amirahcoQuality.test.ts')
test('src/commands.test.ts', '-t', 'reserved AmirahCo|project skills take precedence|bundled skill localization')
test('src/services/projectRecords/command.test.ts')
test('src/commands/start/', 'src/commands/resume/projectReview.test.ts')
test('src/components/NativeStartup.test.tsx')
test('src/keybindings/defaultBindings.test.ts')
test('src/components/ProviderManager.test.tsx')
test('src/components/TesterAccessSetup.test.tsx')
test('src/services/hostedTesterAccess.test.ts')
test('src/services/api/openaiShim.hostedTester.test.ts')
test('src/utils/amirahcoUpdaterRouting.test.ts')
