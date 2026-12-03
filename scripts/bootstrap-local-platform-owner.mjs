// One-time bootstrap for the disposable 64321 replay project only.
import { createClient } from '@supabase/supabase-js';

const url = process.env.API_URL;
const serviceKey = process.env.SERVICE_ROLE_KEY;
const [userId, flag] = process.argv.slice(2);
if (url !== 'http://127.0.0.1:64321' || !serviceKey || !/^[0-9a-f-]{36}$/.test(userId ?? '')) {
  throw new Error('Refusing: supply an existing disposable local 64321 user UUID.');
}
const service = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
const account = await service.auth.admin.getUserById(userId);
const profile = await service.from('profiles').select('id,is_active').eq('id', userId).maybeSingle();
if (account.error || !account.data.user?.email_confirmed_at || profile.error || !profile.data?.is_active) throw new Error('The local account is not verified and active.');
if (flag !== '--execute') {
  process.stdout.write('Verified a disposable local account. Add --execute to request one-time local bootstrap.\n');
} else {
  const result = await service.rpc('bootstrap_platform_owner', { p_user_id: userId });
  if (result.error || result.data !== true) throw new Error('Local bootstrap was not performed; an owner may already exist.');
  process.stdout.write('Disposable local platform owner bootstrapped.\n');
}
