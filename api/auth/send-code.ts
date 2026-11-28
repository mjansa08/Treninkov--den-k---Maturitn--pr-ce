import { sendVerificationCode } from '../../server/emailVerification';

interface ServerlessReq {
  method?: string;
  body?: unknown;
}

interface ServerlessRes {
  status: (code: number) => ServerlessRes;
  setHeader: (name: string, value: string) => void;
  json: (body: unknown) => void;
}

function parseBody(body: unknown): Record<string, unknown> {
  if (!body) return {};
  if (typeof body === 'string') {
    try {
      return JSON.parse(body);
    } catch {
      return {};
    }
  }
  if (typeof body === 'object') return body as Record<string, unknown>;
  return {};
}

export default async function handler(req: ServerlessReq, res: ServerlessRes) {
  if (req.method !== 'POST') {
    res.status(405).json({ ok: false, error: 'Method Not Allowed' });
    return;
  }

  res.setHeader('Cache-Control', 'no-store');

  try {
    const payload = parseBody(req.body);
    const email = String(payload.email || '');
    const name = String(payload.name || '');

    const result = await sendVerificationCode({
      email,
      name,
      config: {
        resendApiKey: process.env.RESEND_API_KEY,
        brevoApiKey: process.env.BREVO_API_KEY,
        smtpHost: process.env.SMTP_HOST,
        smtpPort: process.env.SMTP_PORT,
        smtpUser: process.env.SMTP_USER,
        smtpPass: process.env.SMTP_PASS,
        smtpFrom: process.env.SMTP_FROM,
        secret: process.env.AUTH_CODE_SECRET,
      },
    });

    res.status(200).json(result);
  } catch (err) {
    const message =
      err instanceof Error
        ? err.message
        : 'Nepodařilo se odeslat ověřovací kód na e-mail.';
    console.error('[Auth Send Code] Chyba:', message);
    res.status(400).json({ ok: false, error: message });
  }
}
