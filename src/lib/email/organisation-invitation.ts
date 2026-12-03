import 'server-only';
import { getAppUrl } from '@/lib/env';

/** Sends a bearer link only in the message body; it is never returned to the browser. */
export async function sendOrganisationInvitation(email: string, token: string): Promise<boolean> {
  const key = process.env.RESEND_API_KEY?.trim();
  const from = process.env.CAMPUSFIX_EMAIL_FROM?.trim();
  if (!key || !from || /[\r\n]/.test(from)) return false;
  try {
    const app = new URL(getAppUrl());
    const provider = new URL(process.env.CAMPUSFIX_EMAIL_API_URL || 'https://api.resend.com/emails');
    const localProvider = process.env.NODE_ENV !== 'production' && provider.protocol === 'http:' && ['127.0.0.1', 'localhost', '[::1]'].includes(provider.hostname);
    if ((!localProvider && provider.href !== 'https://api.resend.com/emails') || app.username || app.password || app.search || app.hash) return false;
    if (process.env.NODE_ENV === 'production' && (app.protocol !== 'https:' || ['localhost', '127.0.0.1', '[::1]'].includes(app.hostname))) return false;
    if (!['http:', 'https:'].includes(app.protocol)) return false;
    const link = new URL('/admin/invitation', app);
    link.hash = `invitation=${token}`;
    const response = await fetch(provider, {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from, to: [email], subject: 'CampusFix administrator invitation', text: `You have been invited to administer an organisation in CampusFix. Open this link after signing in with the invited email address:\n\n${link.toString()}\n\nThe invitation expires after 24 hours.` }),
      signal: AbortSignal.timeout(10000),
      cache: 'no-store',
    });
    return response.ok;
  } catch {
    return false;
  }
}
