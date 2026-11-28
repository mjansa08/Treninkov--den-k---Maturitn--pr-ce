import { verifyVerificationCode } from '../../server/emailVerification';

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

  const payload = parseBody(req.body);
  const result = verifyVerificationCode({
    email: String(payload.email || ''),
    code: String(payload.code || ''),
    challengeToken: String(payload.challengeToken || ''),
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

  if (!result.ok) {
    res.status(400).json(result);
    return;
  }

  res.status(200).json({ ok: true, verified: true });
}
