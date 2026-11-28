import { defineConfig, loadEnv, Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import type { IncomingMessage } from 'node:http';
import { fetchEvidenceDorostEvents } from './server/evidenceSync';
import {
  sendVerificationCode,
  verifyVerificationCode,
} from './server/emailVerification';
import { analyzeShootingSheetOnServer } from './server/shootingAi';

function readJsonBody(req: IncomingMessage): Promise<Record<string, unknown>> {
  return new Promise((resolve) => {
    const chunks: Buffer[] = [];
    req.on('data', (chunk: Buffer | string) => {
      chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
    });
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8');
      if (!raw.trim()) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(raw));
      } catch {
        resolve({});
      }
    });
    req.on('error', () => resolve({}));
  });
}

function evidenceApiPlugin(mode: string): Plugin {
  const env = loadEnv(mode, process.cwd(), '');

  const emailConfig = {
    resendApiKey: env.RESEND_API_KEY,
    brevoApiKey: env.BREVO_API_KEY,
    smtpHost: env.SMTP_HOST,
    smtpPort: env.SMTP_PORT,
    smtpUser: env.SMTP_USER,
    smtpPass: env.SMTP_PASS,
    smtpFrom: env.SMTP_FROM,
    secret: env.AUTH_CODE_SECRET,
  };

  const attachMiddleware = (middlewares: {
    use: (
      path: string,
      handler: (
        req: IncomingMessage,
        res: {
          statusCode: number;
          setHeader: (name: string, value: string) => void;
          end: (body: string) => void;
        },
        next: () => void
      ) => void
    ) => void;
  }) => {
    middlewares.use('/api/evidence/events', async (req, res, next) => {
      if (req.method !== 'GET') {
        next();
        return;
      }
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      try {
        const result = await fetchEvidenceDorostEvents({
          loginUrl: env.EVIDENCE_LOGIN_URL,
          eventsUrl: env.EVIDENCE_EVENTS_URL,
          username: env.EVIDENCE_USERNAME,
          password: env.EVIDENCE_PASSWORD,
          authMode: env.EVIDENCE_AUTH_MODE,
          detailBaseUrl: env.EVIDENCE_DETAIL_BASE_URL,
        });
        res.statusCode = 200;
        res.end(JSON.stringify(result));
      } catch (err) {
        const message =
          err instanceof Error
            ? err.message
            : 'Nepodařilo se načíst události z evidence.biatlon.cz.';
        console.error('[Evidence Sync] Chyba:', message);
        res.statusCode = 502;
        res.end(JSON.stringify({ error: message }));
      }
    });

    middlewares.use('/api/auth/send-code', async (req, res, next) => {
      if (req.method !== 'POST') {
        next();
        return;
      }
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      try {
        const payload = await readJsonBody(req);
        const result = await sendVerificationCode({
          email: String(payload.email || ''),
          name: String(payload.name || ''),
          config: emailConfig,
        });
        res.statusCode = 200;
        res.end(JSON.stringify(result));
      } catch (err) {
        const message =
          err instanceof Error
            ? err.message
            : 'Nepodařilo se odeslat ověřovací kód.';
        console.error('[Auth Send Code] Chyba:', message);
        res.statusCode = 400;
        res.end(JSON.stringify({ ok: false, error: message }));
      }
    });

    middlewares.use('/api/auth/verify-code', async (req, res, next) => {
      if (req.method !== 'POST') {
        next();
        return;
      }
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      const payload = await readJsonBody(req);
      const result = verifyVerificationCode({
        email: String(payload.email || ''),
        code: String(payload.code || ''),
        challengeToken: String(payload.challengeToken || ''),
        config: emailConfig,
      });
      res.statusCode = result.ok ? 200 : 400;
      res.end(JSON.stringify(result.ok ? { ok: true, verified: true } : result));
    });

    middlewares.use('/api/shooting/analyze', async (req, res, next) => {
      if (req.method !== 'POST') {
        next();
        return;
      }
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      try {
        const payload = await readJsonBody(req);
        const result = await analyzeShootingSheetOnServer({
          imageDataUrl: String(payload.imageDataUrl || ''),
          athleteName: String(payload.athleteName || ''),
          apiKey: env.GEMINI_API_KEY,
        });
        res.statusCode = result.ok ? 200 : result.code === 'MISSING_API_KEY' ? 401 : 400;
        res.end(JSON.stringify(result));
      } catch (err) {
        const message =
          err instanceof Error
            ? err.message
            : 'Nepodařilo se rozpoznat střelbu z fotky.';
        res.statusCode = 500;
        res.end(JSON.stringify({ ok: false, error: message }));
      }
    });
  };

  return {
    name: 'evidence-biatlon-api',
    configureServer(server) {
      attachMiddleware(server.middlewares);
    },
    configurePreviewServer(server) {
      attachMiddleware(server.middlewares);
    },
  };
}

export default defineConfig(({ mode }) => ({
  plugins: [react(), evidenceApiPlugin(mode)],
}));
