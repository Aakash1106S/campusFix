// Disposable local replay project only. Original objects are never deleted.
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { createClient } from '@supabase/supabase-js';

const target = process.env.API_URL;
const key = process.env.SERVICE_ROLE_KEY;
if (target !== 'http://127.0.0.1:60321' || !key) throw new Error('Refusing: this utility only operates on the disposable local 60321 project.');
const [mode, issueId, manifestPath] = process.argv.slice(2);
if (!['copy', 'rollback'].includes(mode) || !/^[0-9a-f-]{36}$/.test(issueId ?? '') || !manifestPath || !resolve(manifestPath).startsWith('/tmp/')) {
  throw new Error('Usage: node scripts/migrate-local-issue-attachments.mjs <copy|rollback> <issue-uuid> </tmp/new-manifest.json>');
}
const service = createClient(target, key, { auth: { persistSession: false, autoRefreshToken: false } });
const bucket = service.storage.from('issue-attachments');
const hash = data => createHash('sha256').update(data).digest('hex');
async function download(path) {
  const result = await bucket.download(path);
  if (result.error || !result.data) throw new Error(`Unable to read local object: ${path}`);
  return Buffer.from(await result.data.arrayBuffer());
}
async function swap(manifest, rollback) {
  const { data, error } = await service.rpc('replace_issue_attachment_references', {
    p_issue_id: issueId, p_organisation_id: manifest.organisationId,
    p_old_photos: rollback ? manifest.newPhotos : manifest.oldPhotos,
    p_old_resolution: rollback ? manifest.newResolution : manifest.oldResolution,
    p_new_photos: rollback ? manifest.oldPhotos : manifest.newPhotos,
    p_new_resolution: rollback ? manifest.oldResolution : manifest.newResolution,
  });
  if (error || data !== true) throw new Error('Attachment references changed or the update failed; no references were overwritten.');
}
if (mode === 'rollback') {
  const manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
  if (manifest.issueId !== issueId || manifest.target !== target) throw new Error('Manifest does not match this local issue.');
  for (const item of manifest.objects) {
    if (hash(await download(item.oldPath)) !== item.sha256) throw new Error('Original object differs from the recorded hash.');
  }
  await swap(manifest, true);
  process.stdout.write('Local references rolled back; all original and copied objects retained.\n');
} else {
  const { data: issue, error } = await service.from('issues').select('id,organisation_id,photo_urls,resolution_photo_urls').eq('id', issueId).single();
  if (error || !issue?.organisation_id) throw new Error('Local issue or verified organisation ownership is unavailable.');
  const prefix = `issues/${issueId}/`;
  const objects = [];
  for (const oldPath of new Set([...issue.photo_urls, ...issue.resolution_photo_urls])) {
    if (!oldPath.startsWith(prefix)) throw new Error('Every source object must have a verified legacy issue path.');
    const file = oldPath.slice(prefix.length);
    if (!/^[A-Za-z0-9._-]{1,200}$/.test(file) || file.includes('..')) throw new Error('Invalid legacy filename.');
    const ext = file.split('.').pop()?.toLowerCase();
    const contentType = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp' }[ext];
    if (!contentType) throw new Error('Unsupported legacy object type requires manual review.');
    const bytes = await download(oldPath);
    objects.push({ oldPath, newPath: `organisations/${issue.organisation_id}/issues/${issueId}/${file}`, sha256: hash(bytes), contentType });
  }
  const replace = path => objects.find(item => item.oldPath === path)?.newPath ?? path;
  const manifest = { target, issueId, organisationId: issue.organisation_id, oldPhotos: issue.photo_urls, oldResolution: issue.resolution_photo_urls, newPhotos: issue.photo_urls.map(replace), newResolution: issue.resolution_photo_urls.map(replace), objects };
  await writeFile(manifestPath, JSON.stringify(manifest, null, 2), { flag: 'wx', mode: 0o600 });
  for (const item of objects) {
    const bytes = await download(item.oldPath);
    if (hash(bytes) !== item.sha256) throw new Error('Source object changed during inventory.');
    const uploaded = await bucket.upload(item.newPath, bytes, { contentType: item.contentType, upsert: false });
    if (uploaded.error && !/already exists|duplicate/i.test(uploaded.error.message)) throw new Error('Unable to copy a local object.');
    if (hash(await download(item.newPath)) !== item.sha256) throw new Error('Copied object failed integrity verification.');
  }
  await swap(manifest, false);
  process.stdout.write(`Verified and migrated ${objects.length} local objects; originals retained.\n`);
}
