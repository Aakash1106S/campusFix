import 'server-only';
import nodemailer from 'nodemailer';
import { getAppUrl } from '@/lib/env';

/**
 * Sends an administrator invitation without exposing
 * the bearer token to the browser or application logs.
 */
export async function sendOrganisationInvitation(
  email: string,
  token: string
): Promise<boolean> {
  const from = process.env.CAMPUSFIX_EMAIL_FROM?.trim();

  if (!from || /[\r\n]/.test(from) || /[\r\n]/.test(email)) {
    return false;
  }

  try {
    const app = new URL(getAppUrl());

    if (app.username || app.password || app.search || app.hash) {
      return false;
    }

    if (!['http:', 'https:'].includes(app.protocol)) {
      return false;
    }

    if (
      process.env.NODE_ENV === 'production' &&
      (
        app.protocol !== 'https:' ||
        ['localhost', '127.0.0.1', '[::1]'].includes(app.hostname)
      )
    ) {
      return false;
    }

    const link = new URL('/admin/invitation', app);
    link.hash = `invitation=${token}`;

    const subject = 'CampusFix administrator invitation';

    const text = [
      'You have been invited to administer an organisation in CampusFix.',
      'Open this link after signing in with the invited email address:',
      '',
      link.toString(),
      '',
      'The invitation expires after 24 hours.',
      '',
      'CampusFix',
    ].join('\n');

    // Preserve the isolated local email test provider.
    const mockUrl = process.env.CAMPUSFIX_EMAIL_API_URL;

    if (mockUrl && process.env.NODE_ENV !== 'production') {
      const provider = new URL(mockUrl);

      if (
        provider.protocol !== 'http:' ||
        !['127.0.0.1', 'localhost', '[::1]'].includes(provider.hostname) ||
        provider.username ||
        provider.password
      ) {
        return false;
      }

      const key = process.env.RESEND_API_KEY?.trim();
      if (!key) return false;

      const response = await fetch(provider, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${key}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from,
          to: [email],
          subject,
          text,
        }),
        signal: AbortSignal.timeout(10000),
        cache: 'no-store',
      });

      return response.ok;
    }

    // Gmail SMTP configuration.
    const user = process.env.SMTP_USER?.trim();
    const pass = process.env.SMTP_PASS?.replace(/\s/g, '');

    if (!user || !pass) {
      console.error('[CampusFix SMTP] Missing configuration', {
        hasUser: Boolean(user),
        hasPassword: Boolean(pass),
      });
      return false;
    }

    const transporter = nodemailer.createTransport({
      host: 'smtp.gmail.com',
      port: 465,
      secure: true,
      auth: {
        user,
        pass,
      },
      connectionTimeout: 5000,
      greetingTimeout: 5000,
      socketTimeout: 10000,
      tls: {
        rejectUnauthorized: true,
        minVersion: 'TLSv1.2',
      },
      logger: false,
      debug: false,
    });

    try {
      const result = await transporter.sendMail({
        from: {
          name: 'CampusFix',
          address: user,
        },
        to: email,
        subject,
        text,
      });

      return result.accepted.length > 0;
    } finally {
      transporter.close();
    }
  } catch (error: unknown) {
    const smtpError = error as {
      code?: string;
      responseCode?: number;
      command?: string;
    };

    console.error('[CampusFix SMTP] Delivery failed', {
      code: smtpError?.code ?? 'UNKNOWN',
      responseCode: smtpError?.responseCode ?? null,
      command: smtpError?.command ?? null,
    });

    return false;
  }
}
