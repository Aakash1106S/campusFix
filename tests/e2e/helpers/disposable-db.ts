import { execFileSync } from 'node:child_process';

const project = 'CampusFixStabInventory';
const database = `supabase_db_${project}`;
const gateway = `supabase_kong_${project}`;

function assertDisposableTarget() {
  if (
    process.env.CAMPUSFIX_INTEGRATION_PROJECT_ID !== project ||
    process.env.LOCAL_TEST_SUPABASE_URL !==
      'http://127.0.0.1:60321'
  ) {
    throw new Error('Refusing non-disposable database access.');
  }

  const dbPort = execFileSync(
    'docker', ['port', database, '5432/tcp'],
    { encoding: 'utf8' }
  );

  const apiPort = execFileSync(
    'docker', ['port', gateway, '8000/tcp'],
    { encoding: 'utf8' }
  );

  if (
    !/(?:^|:)60322(?:\s|$)/m.test(dbPort) ||
    !/(?:^|:)60321(?:\s|$)/m.test(apiPort)
  ) {
    throw new Error('Unexpected disposable database ports.');
  }
}

function literal(value: string): string {
  if (value.includes('\0')) {
    throw new Error('Invalid SQL fixture value.');
  }

  return "'" + value.replaceAll("'", "''") + "'";
}

function execute(sql: string): string {
  assertDisposableTarget();

  return execFileSync(
    'docker',
    [
      'exec', '-i', database,
      'psql', '-X', '-q', '-A', '-t',
      '-U', 'postgres',
      '-d', 'postgres',
      '-v', 'ON_ERROR_STOP=1',
    ],
    {
      input: `SET standard_conforming_strings = on;\n${sql}\n`,
      encoding: 'utf8',
      timeout: 15000,
      stdio: ['pipe', 'pipe', 'pipe'],
    }
  ).trim();
}

type CategoryFixture = {
  organisation_id: string;
  code: string;
  name: string;
};

export function insertCategoryFixtures(
  input: CategoryFixture | CategoryFixture[]
): void {
  const rows = Array.isArray(input) ? input : [input];

  if (rows.length === 0) {
    throw new Error('No category fixtures supplied.');
  }

  const values = rows.map(row =>
    `(${literal(row.organisation_id)}::uuid,` +
    `${literal(row.code)},${literal(row.name)})`
  ).join(',');

  execute(`
    INSERT INTO public.categories
      (organisation_id, code, name)
    VALUES ${values};
  `);
}

type ProfileField = 'id' | 'role' | 'is_active';

type ProfileFields = {
  id: string;
  role: string;
  is_active: boolean;
};

export function readProfileFixture<K extends ProfileField>(
  field: K,
  filter: 'id' | 'email',
  value: string
): Pick<ProfileFields, K> {
  if (
    !['id', 'role', 'is_active'].includes(field) ||
    !['id', 'email'].includes(filter)
  ) {
    throw new Error('Unsupported profile fixture query.');
  }

  const output = execute(`
    SELECT json_build_object('${field}', ${field})
    FROM public.profiles
    WHERE ${filter} = ${literal(value)};
  `);

  const rows = output.split('\n').filter(Boolean);

  if (rows.length !== 1) {
    throw new Error('Expected exactly one disposable profile.');
  }

  return JSON.parse(rows[0]) as Pick<ProfileFields, K>;
}
