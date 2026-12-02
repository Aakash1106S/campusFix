import { URL } from 'node:url';

const required = ['API_URL', 'ANON_KEY', 'SERVICE_ROLE_KEY'];
const missing = required.filter((name) => !process.env[name]);

if (missing.length > 0) {
  console.error(
    `Local Supabase integration environment missing: ${missing.join(', ')}. ` +
      'Run "npx supabase start" and source only the output from "npx supabase status -o env".'
  );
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
