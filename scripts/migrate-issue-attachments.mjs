// Explicitly invoked maintenance utility. Never deletes objects.
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { createClient } from '@supabase/supabase-js';

const [mode, issueId, path] = process.argv.slice(2);
const target = process.env.CAMPUSFIX_MIGRATION_SUPABASE_URL;
const key = process.env.CAMPUSFIX_MIGRATION_SERVICE_KEY;
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
if (!['inventory', 'apply', 'rollback'].includes(mode) || !uuid.test(issueId ?? '') || !path || !target || !key) throw new Error('Usage: set CAMPUSFIX_MIGRATION_SUPABASE_URL and CAMPUSFIX_MIGRATION_SERVICE_KEY; run inventory|apply|rollback ISSUE_UUID MANIFEST.');
const url = new URL(target);
if (url.username || url.password || url.search || url.hash || url.pathname !== '/' || !(url.protocol === 'https:' || (url.protocol === 'http:' && url.hostname === '127.0.0.1'))) throw new Error('Target must be an HTTPS project origin or an explicit loopback HTTP origin.');
if (mode !== 'inventory' && process.env.CAMPUSFIX_MIGRATION_CONFIRM_TARGET !== url.origin) throw new Error('Mutation requires CAMPUSFIX_MIGRATION_CONFIRM_TARGET matching the project origin.');
const service = createClient(url.origin, key, { auth: { persistSession: false, autoRefreshToken: false } });
const bucket = service.storage.from('issue-attachments');
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const equal = (a, b) => JSON.stringify(a) === JSON.stringify(b);
async function download(name) {
  const { data, error } = await bucket.download(name);
  if (error || !data) throw new Error(`Unable to read object ${name}`);
  return Buffer.from(await data.arrayBuffer());
}
async function current() {
  const { data, error } = await service.from('issues').select('id,organisation_id,photo_urls,resolution_photo_urls').eq('id', issueId).single();
  if (error || !data || !uuid.test(data.organisation_id ?? '')) throw new Error('Issue or verified tenant ownership unavailable.');
  return data;
}
function validate(m) {
  if (m.version !== 1 || m.target !== url.origin || m.issueId !== issueId || !uuid.test(m.organisationId ?? '') || !Array.isArray(m.objects) || !Array.isArray(m.oldPhotos) || !Array.isArray(m.oldResolution) || !Array.isArray(m.newPhotos) || !Array.isArray(m.newResolution)) throw new Error('Manifest identity or shape mismatch.');
  const seen = new Set();
  for (const o of m.objects) {
    const prefix = `issues/${issueId}/`;
    if (typeof o.oldPath !== 'string' || !o.oldPath.startsWith(prefix)) throw new Error('Invalid source path.');
    const file = o.oldPath.slice(prefix.length);
    const type = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp' }[file.split('.').pop()?.toLowerCase()];
    if (!/^[A-Za-z0-9._-]{1,200}$/.test(file) || file.includes('..') || !type || o.contentType !== type || o.newPath !== `organisations/${m.organisationId}/issues/${issueId}/${file}` || !/^[a-f0-9]{64}$/.test(o.sha256) || seen.has(o.oldPath)) throw new Error('Invalid manifest object.');
    seen.add(o.oldPath);
  }
  const originals = [...m.oldPhotos, ...m.oldResolution];
  if (originals.some(p => !seen.has(p)) || seen.size !== new Set(originals).size) throw new Error('Manifest object inventory is incomplete.');
  const replace = p => m.objects.find(o => o.oldPath === p).newPath;
  if (!equal(m.newPhotos, m.oldPhotos.map(replace)) || !equal(m.newResolution, m.oldResolution.map(replace))) throw new Error('Manifest references do not match object mappings.');
}
async function swap(m, rollback) {
  const { data, error } = await service.rpc('replace_issue_attachment_references', { p_issue_id: issueId, p_organisation_id: m.organisationId, p_old_photos: rollback ? m.newPhotos : m.oldPhotos, p_old_resolution: rollback ? m.newResolution : m.oldResolution, p_new_photos: rollback ? m.oldPhotos : m.newPhotos, p_new_resolution: rollback ? m.oldResolution : m.newResolution });
  if (error || data !== true) throw new Error('References changed concurrently; no references were overwritten.');
}
if (mode === 'inventory') {
  const issue = await current();
  const objects = [];
  for (const oldPath of new Set([...issue.photo_urls, ...issue.resolution_photo_urls])) {
    const prefix = `issues/${issueId}/`;
    if (!oldPath.startsWith(prefix)) throw new Error('Non-legacy or unexpected source path requires manual review.');
    const file = oldPath.slice(prefix.length);
    const type = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp' }[file.split('.').pop()?.toLowerCase()];
    if (!type) throw new Error('Unsupported file type requires manual review.');
    objects.push({ oldPath, newPath: `organisations/${issue.organisation_id}/issues/${issueId}/${file}`, sha256: digest(await download(oldPath)), contentType: type });
  }
  const replace = p => objects.find(o => o.oldPath === p).newPath;
  const manifest = { version: 1, target: url.origin, issueId, organisationId: issue.organisation_id, oldPhotos: issue.photo_urls, oldResolution: issue.resolution_photo_urls, newPhotos: issue.photo_urls.map(replace), newResolution: issue.resolution_photo_urls.map(replace), objects };
  validate(manifest);
  await writeFile(path, JSON.stringify(manifest, null, 2), { flag: 'wx', mode: 0o600 });
  console.log(`Read-only inventory recorded for ${objects.length} objects; no remote data changed.`);
} else {
  const manifest = JSON.parse(await readFile(path, 'utf8')); validate(manifest);
  const issue = await current();
  if (issue.organisation_id !== manifest.organisationId) throw new Error('Issue ownership changed.');
  const sourcePhotos = mode === 'apply' ? manifest.oldPhotos : manifest.newPhotos;
  const sourceResolution = mode === 'apply' ? manifest.oldResolution : manifest.newResolution;
  const targetPhotos = mode === 'apply' ? manifest.newPhotos : manifest.oldPhotos;
  const targetResolution = mode === 'apply' ? manifest.newResolution : manifest.oldResolution;
  const already = equal(issue.photo_urls, targetPhotos) && equal(issue.resolution_photo_urls, targetResolution);
  if (!already && (!equal(issue.photo_urls, sourcePhotos) || !equal(issue.resolution_photo_urls, sourceResolution))) throw new Error('Issue references differ from the recorded state.');
  for (const item of manifest.objects) {
    const bytes = await download(item.oldPath);
    if (digest(bytes) !== item.sha256) throw new Error('Original object integrity mismatch.');
    if (mode === 'apply') {
      const result = await bucket.upload(item.newPath, bytes, { contentType: item.contentType, upsert: false });
      if (result.error && !/already exists|duplicate/i.test(result.error.message)) throw new Error('Object copy failed.');
      if (digest(await download(item.newPath)) !== item.sha256) throw new Error('Destination integrity mismatch.');
    }
  }
  if (!already) await swap(manifest, mode === 'rollback');
  console.log(`${mode} ${already ? 'already complete' : 'complete'}; original and copied objects retained.`);
}
