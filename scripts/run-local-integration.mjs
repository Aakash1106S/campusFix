import { spawn, spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import process from 'node:process';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const integrationDir = path.join(root, 'tests', 'integration');
const ports = {
  legacy: { api: '60321', db: '60322' },
  tenant: { api: '60321', db: '60322' },
  phase3: { api: '59321', db: '59322' },
};
const baseFiles = ['supabase-local.test.ts'];
const phase3Files = ['phase3-backfill.test.ts'];
const finalFiles = readdirSync(integrationDir)
  .filter((name) => name.endsWith('.test.ts'))
  .filter((name) => !['supabase-local.test.ts', ...phase3Files].includes(name))
  .sort();
const failures = [];

function command(args, options = {}) {
  const result = spawnSync('npx', args, {
    cwd: root,
    encoding: 'utf8',
    maxBuffer: 8 * 1024 * 1024,
    ...options,
  });
  if (result.error) throw result.error;
  return result;
}

function printRedacted(output, env = process.env) {
  const credentials = [
    env.ANON_KEY,
    env.SERVICE_ROLE_KEY,
    env.PUBLISHABLE_KEY,
    env.SECRET_KEY,
    env.JWT_SECRET,
  ].filter(Boolean);
  let text = output;
  for (const credential of credentials) text = text.replaceAll(credential, '[REDACTED]');
  text = text
    .replace(/\beyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/g, '[REDACTED JWT]')
    .replace(/((?:token|password|secret|api[_-]?key)\s*[:=]\s*["']?)[^"'\\s,}]+/gi, '$1[REDACTED]');
  if (text) process.stdout.write(text);
}

function assertLoopbackUrl(value, label, expectedPort) {
  let parsed;
  try {
    parsed = new URL(value);
  } catch {
    throw new Error(`${label} is missing or invalid.`);
  }
  if (!['127.0.0.1', 'localhost', '[::1]'].includes(parsed.hostname) || parsed.port !== expectedPort) {
    throw new Error(`${label} is not the expected loopback endpoint on port ${expectedPort}.`);
  }
}

function parseStatusEnvironment(output) {
  const values = {};
  for (const line of output.split(/\r?\n/)) {
    const match = line.trim().match(/^(?:export\s+)?([A-Z][A-Z0-9_]*)=(.*)$/);
    if (!match) continue;
    const raw = match[2];
    if (raw.startsWith('"') && raw.endsWith('"')) values[match[1]] = JSON.parse(raw);
    else if (raw.startsWith("'") && raw.endsWith("'")) values[match[1]] = raw.slice(1, -1);
    else values[match[1]] = raw;
  }
  return values;
}

function readStatus(workdir, projectId) {
  const result = command(['supabase', '--workdir', workdir, 'status', '-o', 'env']);
  if (result.status !== 0) throw new Error(`Could not read local Supabase status (exit ${result.status}).`);
  const status = parseStatusEnvironment(result.stdout);
  const group = projectId === 'CampusFixStabPhase3' ? 'phase3' : projectId === 'CampusFixStabLegacy' ? 'legacy' : 'tenant';
  assertLoopbackUrl(status.API_URL, 'API_URL', ports[group].api);
  assertLoopbackUrl(status.DB_URL, 'DB_URL', ports[group].db);
  if (!status.ANON_KEY || !status.SERVICE_ROLE_KEY) {
    throw new Error('Supabase status omitted required local integration keys.');
  }
  return {
    ...process.env,
    ...status,
    CAMPUSFIX_INTEGRATION_PROJECT_ID: projectId,
    CAMPUSFIX_EXPECTED_API_PORT: ports[group].api,
    LOCAL_AI_TEST_DB_CONTAINER: `supabase_db_${projectId}`,
  };
}

function prepareProject(group) {
  const projectId = {
    legacy: 'CampusFixStabLegacy',
    tenant: 'CampusFixStabInventory',
    e2e: 'CampusFixStabInventory',
    phase3: 'CampusFixStabPhase3',
  }[group];
  const workdir = mkdtempSync(path.join(os.tmpdir(), `campusfix-${group}-integration-`));
  const supabaseDir = path.join(workdir, 'supabase');
  const migrationDir = path.join(supabaseDir, 'migrations');
  cpSync(path.join(root, 'supabase', 'migrations'), migrationDir, { recursive: true });

  if (group === 'legacy') {
    for (const name of readdirSync(migrationDir)) {
      if (/^\d{14}_.*\.sql$/.test(name) && name.slice(0, 14) >= '20261203000001') rmSync(path.join(migrationDir, name));
    }
  } else if (group === 'phase3') {
    for (const name of readdirSync(migrationDir)) {
      if (/^\d{14}_.*\.sql$/.test(name) && name.slice(0, 14) > '20261203000002') {
        rmSync(path.join(migrationDir, name));
      }
    }
  }

  let config = readFileSync(path.join(root, 'supabase', 'config.jsonc'), 'utf8');
  config = config.replace('"project_id": "CampusFix"', `"project_id": "${projectId}"`);
  config = config.replace(/\b543(\d{2})\b/g, (_, suffix) => `603${suffix}`);
  if (group === 'phase3') config = config.replace(/\b603(\d{2})\b/g, (_, suffix) => `593${suffix}`);
  if (group === 'e2e') {
    config = config.replace('"enable_confirmations": false', '"enable_confirmations": true');
    config = config.replace(
      '"additional_redirect_urls": ["https://127.0.0.1:3000"]',
      '"additional_redirect_urls": ["https://127.0.0.1:3000", "http://localhost:3000/auth/callback", "http://localhost:3000/auth/callback?next=%2Freset-password%3Fportal%3Dstudent", "http://localhost:3000/auth/callback?next=%2Freset-password%3Fportal%3Dadmin"]',
    );
  }
  config = config.replace(/("seed"\s*:\s*\{[\s\S]*?"enabled"\s*:\s*)true/, '$1false');
  writeFileSync(path.join(supabaseDir, 'config.jsonc'), config, { mode: 0o600 });
  return { projectId, workdir };
}

function assertNoConflictingSupabaseProject(projectId) {
  const result = spawnSync('docker', ['ps', '--format', '{{.Names}}'], {
    encoding: 'utf8',
    maxBuffer: 1024 * 1024,
  });
  if (result.status !== 0) throw new Error('Unable to verify running Docker containers.');
  const otherProjects = result.stdout
    .split(/\r?\n/)
    .filter((name) => name.startsWith('supabase_'))
    .filter((name) => !name.endsWith('_CampusFix') && !name.endsWith(`_${projectId}`));
  if (otherProjects.length > 0) {
    throw new Error(`Refusing to start while another disposable Supabase project is running: ${otherProjects.join(', ')}`);
  }
}

function resetDatabase(workdir) {
  const result = command(['supabase', '--workdir', workdir, 'db', 'reset'], { stdio: 'inherit' });
  if (result.status !== 0) throw new Error(`Isolated migration replay failed (exit ${result.status}).`);
}

async function portIsAvailable(port) {
  return new Promise((resolve) => {
    const socket = net.createConnection({ host: '127.0.0.1', port });
    socket.once('connect', () => {
      socket.destroy();
      resolve(false);
    });
    socket.once('error', () => resolve(true));
  });
}

async function withWebServer(env, callback) {
  if (!(await portIsAvailable(3005))) throw new Error('Refusing to start the integration web server: port 3005 is already in use.');
  const server = spawn('npm', ['run', 'dev', '--', '--hostname', '127.0.0.1', '--port', '3005'], {
    cwd: root,
    detached: true,
    stdio: 'ignore',
    env: {
      ...env,
      NEXT_PUBLIC_SUPABASE_URL: env.API_URL,
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: env.PUBLISHABLE_KEY ?? env.ANON_KEY,
      NEXT_PUBLIC_SUPABASE_ANON_KEY: env.ANON_KEY,
      NEXT_PUBLIC_APP_URL: 'http://localhost:3005',
      SUPABASE_SERVICE_ROLE_KEY: env.SERVICE_ROLE_KEY,
      GEMINI_API_KEY: '',
      NODE_OPTIONS: '--max-old-space-size=1536',
    },
  });

  try {
    let ready = false;
    for (let attempt = 0; attempt < 90; attempt += 1) {
      if (server.exitCode !== null) throw new Error(`Integration web server exited with code ${server.exitCode}.`);
      try {
        const response = await fetch('http://127.0.0.1:3005/');
        if (response.ok) {
          ready = true;
          break;
        }
      } catch {
        await delay(1000);
      }
    }
    if (!ready) throw new Error('Integration web server did not become ready within 90 seconds.');
    await callback();
  } finally {
    try {
      process.kill(-server.pid, 'SIGTERM');
    } catch (error) {
      if (error.code !== 'ESRCH') throw error;
    }
  }
}

async function runSuite(file, workdir, env, reset = true) {
  if (reset) resetDatabase(workdir);
  const execute = () => {
    console.log(`\nRunning tests/integration/${file}`);
    const result = spawnSync('npx', ['vitest', 'run', '--config', 'vitest.integration.config.ts', `tests/integration/${file}`], {
      cwd: root,
      env,
      encoding: 'utf8',
      maxBuffer: 8 * 1024 * 1024,
    });
    const code = result.status ?? 1;
    printRedacted(result.stdout ?? '', env);
    printRedacted(result.stderr ?? '', env);
    console.log(`RESULT tests/integration/${file}: exit ${code}`);
    if (code !== 0) failures.push({ file, code });
  };

  if (file === 'tenant-issue-creation.test.ts') {
    await withWebServer(env, async () => execute());
  } else {
    execute();
  }
}

async function runBrowserSuite(env, onlyFile) {
  const projectId = env.CAMPUSFIX_INTEGRATION_PROJECT_ID;
  if (!(await portIsAvailable(3000))) throw new Error('Refusing to run browser tests: port 3000 is already in use.');
  if (!(await portIsAvailable(60555))) throw new Error('Refusing to run browser tests: local email sink port 60555 is already in use.');
  const containers = spawnSync('docker', ['ps', '--format', '{{.Names}}'], {
    encoding: 'utf8',
    maxBuffer: 1024 * 1024,
  });
  if (containers.status !== 0) throw new Error('Unable to verify the disposable Auth email container.');
  const mailContainer = containers.stdout
    .split(/\r?\n/)
    .find((name) => new RegExp(`^supabase_(?:inbucket|mailpit)_${projectId}$`).test(name));
  if (!mailContainer) throw new Error('The disposable Supabase Auth email service is not running.');
  const mailImage = spawnSync('docker', ['inspect', '--format', '{{.Config.Image}}', mailContainer], {
    encoding: 'utf8',
    maxBuffer: 1024 * 1024,
  });
  if (mailImage.status !== 0) throw new Error('Unable to verify the disposable Auth email service image.');
  const imageName = mailImage.stdout.trim().toLowerCase();
  const mailKind = imageName.includes('mailpit') ? 'mailpit' : imageName.includes('inbucket') ? 'inbucket' : undefined;
  if (!mailKind) throw new Error('The disposable Auth email service image is not recognized.');
  console.log(`Using local Auth email service: ${mailKind} (${mailContainer})`);

  console.log('\nRunning the complete Playwright browser suite against the disposable final schema');
  const browserEnv = {
    ...env,
    LOCAL_TEST_SUPABASE_URL: env.API_URL,
    LOCAL_TEST_ANON_KEY: env.ANON_KEY,
    LOCAL_TEST_SERVICE_ROLE_KEY: env.SERVICE_ROLE_KEY,
    LOCAL_AUTH_MAIL_KIND: mailKind,
    LOCAL_AUTH_MAIL_CONTAINER: mailContainer,
    CAMPUSFIX_EMAIL_API_URL: 'http://127.0.0.1:60555/emails',
    RESEND_API_KEY: 'local-disposable-test-key',
    CAMPUSFIX_EMAIL_FROM: 'CampusFix Local Test <noreply@example.test>',
    NEXT_PUBLIC_SUPABASE_URL: env.API_URL,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: env.PUBLISHABLE_KEY ?? env.ANON_KEY,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: env.ANON_KEY,
    NEXT_PUBLIC_APP_URL: 'http://localhost:3000',
    SUPABASE_SERVICE_ROLE_KEY: env.SERVICE_ROLE_KEY,
    GEMINI_API_KEY: '',
    NODE_OPTIONS: '--max-old-space-size=1536',
    PLAYWRIGHT_REQUIRE_FRESH_SERVER: '1',
    NEXT_TELEMETRY_DISABLED: '1',
    CI: '1',
  };
  const browserFiles = readdirSync(path.join(root, 'tests', 'e2e'))
    .filter((name) => name.endsWith('.spec.ts'))
    .filter((name) => !onlyFile || name === onlyFile)
    .sort();
  if (browserFiles.length === 0) throw new Error('Unknown browser test file.');
  for (const file of browserFiles) {
    console.log(`\nRunning tests/e2e/${file}`);
    const result = spawnSync('npx', [
      'playwright',
      'test',
      `tests/e2e/${file}`,
      '--workers=1',
      '--retries=0',
      '--reporter=list',
    ], {
      cwd: root,
      env: browserEnv,
      encoding: 'utf8',
      maxBuffer: 8 * 1024 * 1024,
    });
    const code = result.status ?? 1;
    printRedacted(result.stdout ?? '', browserEnv);
    printRedacted(result.stderr ?? '', browserEnv);
    console.log(`RESULT tests/e2e/${file}: exit ${code}`);
    if (code !== 0) failures.push({ file: `Playwright ${file}`, code });
  }
}

async function runGroup(group, onlyFile) {
  const { projectId, workdir } = prepareProject(group);
  assertNoConflictingSupabaseProject(projectId);

  const childArgs = [
    '--child-group',
    group,
    '--workdir',
    workdir,
  ];
  if (onlyFile) childArgs.push('--only-file', onlyFile);
  const guard = spawnSync('bash', [
    path.join(root, 'scripts', 'guard-local-test-project.sh'),
    projectId,
    process.execPath,
    fileURLToPath(import.meta.url),
    ...childArgs,
  ], {
    cwd: root,
    stdio: 'inherit',
  });
  if (guard.status !== 0) failures.push({ file: `${group} test-project guard`, code: guard.status ?? 1 });
  else rmSync(workdir, { recursive: true, force: true });
}

async function runChild(group, workdir, onlyFile) {
  const config = readFileSync(path.join(workdir, 'supabase', 'config.jsonc'), 'utf8');
  const projectMatch = config.match(/"project_id"\s*:\s*"([^"]+)"/);
  const projectId = projectMatch?.[1];
  if (!projectId || !/^CampusFixStab[A-Za-z0-9]+$/.test(projectId)) {
    throw new Error('The isolated Supabase project identity could not be verified.');
  }
  assertNoConflictingSupabaseProject(projectId);

  const start = command([
    'supabase',
    '--workdir',
    workdir,
    'start',
    '--exclude',
    'studio,realtime,edge-runtime,logflare,vector,supavisor,postgres-meta',
  ], { stdio: 'ignore' });
  if (start.status !== 0) throw new Error(`Disposable Supabase startup failed (exit ${start.status}).`);
  try {
    let env = readStatus(workdir, projectId);
    const preflight = spawnSync(process.execPath, ['scripts/check-local-supabase-env.mjs'], {
      cwd: root,
      env,
      stdio: 'inherit',
    });
    if (preflight.status !== 0) throw new Error(`Local integration target preflight failed (exit ${preflight.status}).`);

    let availableFiles;
    if (group === 'legacy') {
      availableFiles = baseFiles;
    } else if (group === 'phase3') {
      resetDatabase(workdir);
      const fixture = readFileSync(path.join(root, 'supabase', 'tests', 'phase3_legacy_fixtures.sql'));
      const inserted = spawnSync('docker', [
        'exec',
        '-i',
        `supabase_db_${projectId}`,
        'psql',
        '-X',
        '-U',
        'postgres',
        '-d',
        'postgres',
        '-v',
        'ON_ERROR_STOP=1',
      ], {
        cwd: root,
        input: fixture,
        encoding: 'utf8',
        maxBuffer: 8 * 1024 * 1024,
      });
      if (inserted.status !== 0) throw new Error(`Phase 3 legacy fixture setup failed (exit ${inserted.status}).`);
      for (const name of readdirSync(path.join(root, 'supabase', 'migrations'))) {
        if (/^\d{14}_.*\.sql$/.test(name) && name.slice(0, 14) > '20261203000002') {
          cpSync(path.join(root, 'supabase', 'migrations', name), path.join(workdir, 'supabase', 'migrations', name));
        }
      }
      const replay = command(['supabase', '--workdir', workdir, 'migration', 'up', '--include-all'], { stdio: 'ignore' });
      if (replay.status !== 0) throw new Error(`Phase 3 forward migration replay failed (exit ${replay.status}).`);
      availableFiles = phase3Files;
    } else if (group === 'e2e') {
      resetDatabase(workdir);
      env = readStatus(workdir, projectId);
      await runBrowserSuite(env, onlyFile);
      availableFiles = [];
    } else {
      availableFiles = finalFiles;
    }
    if (group !== 'e2e') {
      const files = onlyFile ? availableFiles.filter((file) => file === onlyFile) : availableFiles;
      if (files.length === 0) throw new Error(`${onlyFile} is not part of the ${group} integration group.`);
      for (const file of files) {
        env = readStatus(workdir, projectId);
        await runSuite(file, workdir, env, group !== 'phase3');
      }
    }
  } finally {
    const stopped = command(['supabase', '--workdir', workdir, 'stop'], { stdio: 'ignore' });
    if (stopped.status !== 0) failures.push({ file: `${group} isolated project stop`, code: stopped.status ?? 1 });
  }
  if (failures.some((failure) =>
    failure.file.startsWith('tests/integration/') ||
    failure.file.startsWith('Playwright ')
  )) {
    process.exitCode = 1;
  }
}

const childIndex = process.argv.indexOf('--child-group');
if (childIndex !== -1) {
  const group = process.argv[childIndex + 1];
  const workdirIndex = process.argv.indexOf('--workdir');
  const workdir = workdirIndex === -1 ? undefined : process.argv[workdirIndex + 1];
  const onlyFileIndex = process.argv.indexOf('--only-file');
  const onlyFile = onlyFileIndex === -1 ? undefined : process.argv[onlyFileIndex + 1];
  if (!['legacy', 'tenant', 'phase3', 'e2e'].includes(group) || !workdir || !existsSync(path.join(workdir, 'supabase', 'config.jsonc'))) {
    console.error('Invalid guarded integration child invocation.');
    process.exit(2);
  }
  await runChild(group, workdir, onlyFile);
} else {
  const group = process.argv.find((arg) => arg.startsWith('--group='))?.split('=')[1] ?? 'all';
  const onlyFileArg = process.argv.find((arg) => arg.startsWith('--file='))?.split('=')[1];
  if (!['legacy', 'tenant', 'phase3', 'e2e', 'all'].includes(group)) {
    console.error('Expected --group=legacy, --group=tenant, --group=phase3, --group=e2e, or --group=all.');
    process.exit(2);
  }
  if (onlyFileArg && !/^[a-z0-9-]+\.(test|spec)\.ts$/.test(onlyFileArg)) {
    console.error('Invalid integration filename.');
    process.exit(2);
  }
  const groups = group === 'all' ? ['legacy', 'tenant', 'phase3'] : [group];
  const onlyFileGroup = baseFiles.includes(onlyFileArg)
    ? 'legacy'
    : finalFiles.includes(onlyFileArg)
      ? 'tenant'
      : phase3Files.includes(onlyFileArg)
        ? 'phase3'
        : undefined;
  if (onlyFileArg && (group === 'e2e'
    ? !onlyFileArg.endsWith('.spec.ts') || !existsSync(path.join(root, 'tests', 'e2e', onlyFileArg))
    : !onlyFileGroup)) {
    console.error('Unknown integration suite.');
    process.exit(2);
  }
  for (const item of groups) {
    if (onlyFileArg && item !== 'e2e' && item !== onlyFileGroup) continue;
    await runGroup(item, onlyFileArg);
  }
  if (failures.length > 0) {
    console.error('\nIntegration failures:');
    for (const failure of failures) console.error(`- ${failure.file}: exit ${failure.code}`);
    process.exit(1);
  }
  console.log('\nAll selected isolated integration suites passed.');
}
