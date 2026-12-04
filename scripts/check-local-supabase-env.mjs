import { URL } from 'node:url';

const required = ['API_URL', 'ANON_KEY', 'SERVICE_ROLE_KEY'];
const missing = required.filter((name) => !process.env[name]);
const projectId = process.env.CAMPUSFIX_INTEGRATION_PROJECT_ID;

if (missing.length > 0) {
  console.error(
    `Local Supabase integration environment missing: ${missing.join(', ')}. ` +
      'Run "npx supabase start" and source only the output from "npx supabase status -o env".'
  );
  process.exit(1);
}

if (!projectId || !/^CampusFixStab[A-Za-z0-9]+$/.test(projectId)) {
  console.error('CAMPUSFIX_INTEGRATION_PROJECT_ID must identify an isolated CampusFixStab project.');
  process.exit(1);
}

let apiUrl;
try {
  apiUrl = new URL(process.env.API_URL);
} catch {
  console.error('API_URL must be a valid local Supabase URL.');
  process.exit(1);
}

if (!['127.0.0.1', 'localhost', '[::1]'].includes(apiUrl.hostname)) {
  console.error('Refusing hosted or non-local API_URL for the integration suite.');
  process.exit(1);
}

if (apiUrl.port !== process.env.CAMPUSFIX_EXPECTED_API_PORT) {
  console.error('API_URL does not match the explicitly verified disposable project port.');
  process.exit(1);
}

if (process.env.DB_URL) {
  let databaseUrl;
  try {
    databaseUrl = new URL(process.env.DB_URL);
  } catch {
    console.error('DB_URL must be a valid local database URL.');
    process.exit(1);
  }
  if (!['127.0.0.1', 'localhost', '[::1]'].includes(databaseUrl.hostname)) {
    console.error('Refusing a hosted or non-local DB_URL for the integration suite.');
    process.exit(1);
  }
}
