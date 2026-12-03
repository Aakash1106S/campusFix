import { mkdtempSync, readFileSync, writeFileSync, chmodSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';

describe('disposable Supabase project guard', () => {
  it.each([
    ['success', ['true'], 0],
    ['nonzero exit', ['bash', '-c', 'exit 7'], 7],
    ['interruption', ['bash', '-c', 'kill -TERM "$PPID"; sleep 5'], 130],
    ['detached child interruption', ['bash', '-c', 'setsid sleep 30 & echo $! > "$MOCK_DIR/detached"; sleep 0.2; kill -TERM "$PPID"; sleep 5'], 130],
  ])('cleans up only the disposable project on %s', (_name, command, expectedStatus) => {
    const dir = mkdtempSync(join(tmpdir(), 'campusfix-guard-test-'));
    try {
      const docker = join(dir, 'docker');
      writeFileSync(docker, `#!/usr/bin/env bash
case "$1" in
  ps)
    count=0; [[ ! -f "$MOCK_DIR/count" ]] || count=$(cat "$MOCK_DIR/count")
    count=$((count+1)); echo "$count" > "$MOCK_DIR/count"
    printf '%s\\n' supabase_storage_CampusFix supabase_pg_meta_CampusFix supabase_db_CampusFix
    if ((count >= 3)); then printf '%s\\n' supabase_db_CampusFixStabFinalNoInvite; fi
    ;;
  inspect) printf '%s\\n' true ;;
  stop) shift; printf '%s\\n' "$@" > "$MOCK_DIR/stopped" ;;
  *) exit 1 ;;
esac
`);
      chmodSync(docker, 0o700);
      let status = 0;
      try {
        execFileSync('bash', ['scripts/guard-local-test-project.sh', 'CampusFixStabFinalNoInvite', ...command], {
          env: { ...process.env, PATH: `${dir}:${process.env.PATH}`, MOCK_DIR: dir },
          stdio: 'pipe',
        });
      } catch (error) {
        status = error.status;
      }
      expect(status).toBe(expectedStatus);
      expect(readFileSync(join(dir, 'stopped'), 'utf8').trim()).toBe('supabase_db_CampusFixStabFinalNoInvite');
      if (_name === 'detached child interruption') {
        const pid = readFileSync(join(dir, 'detached'), 'utf8').trim();
        let state = '';
        try { state = execFileSync('ps', ['-o', 'stat=', '-p', pid], { encoding: 'utf8' }).trim(); } catch { /* stopped */ }
        expect(state === '' || state.startsWith('Z')).toBe(true);
      }
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
