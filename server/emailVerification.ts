import crypto from 'node:crypto';
import net from 'node:net';
import tls from 'node:tls';

export interface EmailVerificationConfig {
  resendApiKey?: string;
  brevoApiKey?: string;
  smtpHost?: string;
  smtpPort?: string;
  smtpUser?: string;
  smtpPass?: string;
  smtpFrom?: string;
  secret?: string;
}

export interface SendCodeResult {
  ok: true;
  challengeToken: string;
  expiresAt: number;
  deliveryMode: 'email' | 'demo';
  provider?: 'resend' | 'brevo' | 'smtp';
  demoCode?: string;
}

export interface VerifyCodeResult {
  ok: boolean;
  error?: string;
}

const CODE_TTL_MS = 10 * 60 * 1000; // 10 minut

function normalizeEmail(raw: string): string {
  return raw.trim().toLowerCase();
}

function isValidEmail(raw: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(normalizeEmail(raw));
}

function resolveSecret(config: EmailVerificationConfig): string {
  return (
    config.secret?.trim() ||
    config.resendApiKey?.trim() ||
    config.brevoApiKey?.trim() ||
    config.smtpPass?.trim() ||
    'trend-local-verification-secret-v1'
  );
}

function signChallenge(
  email: string,
  code: string,
  expiresAt: number,
  secret: string
): string {
  return crypto
    .createHmac('sha256', secret)
    .update(`${normalizeEmail(email)}|${code.trim()}|${expiresAt}`)
    .digest('hex');
}

function escapeHtml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function buildVerificationEmailHtml(name: string, code: string): string {
  const safeName = escapeHtml(name.trim() || 'sportovče');
  const spacedCode = code.split('').join('&nbsp;');
  return `<!doctype html>
<html lang="cs">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Ověřovací kód TREND</title>
</head>
<body style="margin:0;padding:32px 16px;background-color:#efece6;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#171614;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:480px;margin:0 auto;background-color:#f9f8f5;border:1px solid #dcd7ce;border-radius:16px;overflow:hidden;">
    <tr>
      <td style="padding:28px 28px 20px;">
        <table role="presentation" cellspacing="0" cellpadding="0">
          <tr>
            <td style="width:36px;height:36px;border-radius:10px;background-color:#171614;color:#f9f8f5;font-weight:900;font-size:13px;text-align:center;vertical-align:middle;letter-spacing:-0.5px;">
              TR
            </td>
            <td style="padding-left:10px;">
              <div style="font-size:16px;font-weight:900;letter-spacing:-0.3px;color:#171614;">TREND</div>
              <div style="font-size:11px;font-weight:700;color:#6e685f;">Tréninkový deník</div>
            </td>
          </tr>
        </table>
      </td>
    </tr>
    <tr>
      <td style="padding:0 28px 24px;">
        <h1 style="margin:0 0 8px;font-size:20px;font-weight:800;color:#171614;">Ověření e-mailové adresy</h1>
        <p style="margin:0 0 20px;font-size:14px;line-height:1.55;color:#524d46;">
          Ahoj <strong>${safeName}</strong>, pro dokončení registrace v aplikaci <strong>TREND</strong> zadej prosím následující 6místný ověřovací kód:
        </p>
        <div style="background-color:#eae6df;border:1px solid #dcd7ce;border-radius:14px;padding:18px;text-align:center;margin-bottom:20px;">
          <div style="font-family:ui-monospace,SFMono-Regular,Consolas,monospace;font-size:32px;font-weight:900;letter-spacing:6px;color:#171614;">
            ${spacedCode}
          </div>
        </div>
        <p style="margin:0;font-size:12px;line-height:1.5;color:#6e685f;">
          Platnost kódu je <strong>10 minut</strong>. Pokud sis účet v TREND nevytvářel/a, tento e-mail můžeš klidně ignorovat.
        </p>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

function buildVerificationEmailText(name: string, code: string): string {
  const safeName = name.trim() || 'sportovče';
  return `Ahoj ${safeName},\n\ntvůj ověřovací kód pro TREND — Tréninkový deník je: ${code}\n\nPlatnost kódu je 10 minut.\nPokud sis účet nevytvářel/a, tento e-mail ignoruj.`;
}

function encodeMimeHeaderUtf8(value: string): string {
  return `=?UTF-8?B?${Buffer.from(value, 'utf8').toString('base64')}?=`;
}

function chunkBase64(b64: string): string {
  return b64.replace(/.{1,76}/g, '$&\r\n').trimEnd();
}

function extractAddress(fromHeader: string): string {
  const m = fromHeader.match(/<([^>]+)>/);
  return (m ? m[1] : fromHeader).trim();
}

async function sendViaResend(params: {
  apiKey: string;
  from: string;
  to: string;
  subject: string;
  html: string;
  text: string;
}): Promise<void> {
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${params.apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: params.from,
      to: [params.to],
      subject: params.subject,
      html: params.html,
      text: params.text,
    }),
  });
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`Resend API odmítlo odeslání (${res.status}): ${body.slice(0, 180)}`);
  }
}

async function sendViaBrevo(params: {
  apiKey: string;
  from: string;
  to: string;
  toName: string;
  subject: string;
  html: string;
  text: string;
}): Promise<void> {
  const senderEmail = extractAddress(params.from);
  const res = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: {
      'api-key': params.apiKey,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      sender: { name: 'TREND — Tréninkový deník', email: senderEmail },
      to: [{ email: params.to, name: params.toName || params.to }],
      subject: params.subject,
      htmlContent: params.html,
      textContent: params.text,
    }),
  });
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`Brevo API odmítlo odeslání (${res.status}): ${body.slice(0, 180)}`);
  }
}

/** Minimalistický, bez-závislostní SMTP klient (TLS port 465 i STARTTLS port 587) */
async function sendViaSmtp(params: {
  host: string;
  port: number;
  user: string;
  pass: string;
  from: string;
  to: string;
  subject: string;
  html: string;
  text: string;
}): Promise<void> {
  const useImplicitTls = params.port === 465;

  let socket: net.Socket | tls.TLSSocket = useImplicitTls
    ? tls.connect({
        host: params.host,
        port: params.port,
        servername: params.host,
      })
    : net.connect({
        host: params.host,
        port: params.port,
      });

  socket.setTimeout(15000);

  let buffer = '';
  let waiter: ((res: { code: number; lines: string[] }) => void) | null = null;
  let errorWaiter: ((err: Error) => void) | null = null;
  const queuedResponses: Array<{ code: number; lines: string[] }> = [];

  const attachListeners = (sock: net.Socket | tls.TLSSocket) => {
    sock.setEncoding('utf8');
    sock.on('data', (chunk: string) => {
      buffer += chunk;
      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() ?? '';

      let currentLines: string[] = [];
      for (const line of lines) {
        if (!line) continue;
        currentLines.push(line);
        if (/^\d{3} /.test(line)) {
          const code = Number(line.slice(0, 3));
          const response = { code, lines: currentLines };
          currentLines = [];
          if (waiter) {
            const resolve = waiter;
            waiter = null;
            errorWaiter = null;
            resolve(response);
          } else {
            queuedResponses.push(response);
          }
        }
      }
      if (currentLines.length > 0) {
        buffer = currentLines.join('\r\n') + (buffer ? `\r\n${buffer}` : '\r\n');
      }
    });

    sock.on('error', (err: Error) => {
      if (errorWaiter) {
        const reject = errorWaiter;
        waiter = null;
        errorWaiter = null;
        reject(err);
      }
    });

    sock.on('timeout', () => {
      const err = new Error('Vypršel časový limit při spojení se SMTP serverem.');
      sock.destroy(err);
      if (errorWaiter) {
        const reject = errorWaiter;
        waiter = null;
        errorWaiter = null;
        reject(err);
      }
    });
  };

  attachListeners(socket);

  const readResponse = (): Promise<{ code: number; lines: string[] }> => {
    const queued = queuedResponses.shift();
    if (queued) return Promise.resolve(queued);
    return new Promise((resolve, reject) => {
      waiter = resolve;
      errorWaiter = reject;
    });
  };

  const sendCmd = async (
    cmd: string,
    expectedCodes: number[]
  ): Promise<{ code: number; lines: string[] }> => {
    socket.write(`${cmd}\r\n`);
    const resp = await readResponse();
    if (!expectedCodes.includes(resp.code)) {
      throw new Error(`SMTP chyba (${resp.code}): ${resp.lines.join(' ')}`);
    }
    return resp;
  };

  try {
    const greeting = await readResponse();
    if (greeting.code !== 220) {
      throw new Error(`Neplatná SMTP uvítací odpověď (${greeting.code}).`);
    }

    await sendCmd('EHLO trend-denik.local', [250]);

    if (!useImplicitTls) {
      await sendCmd('STARTTLS', [220]);
      socket.removeAllListeners('data');
      socket.removeAllListeners('error');
      socket.removeAllListeners('timeout');
      socket = tls.connect({
        socket,
        servername: params.host,
      });
      socket.setTimeout(15000);
      attachListeners(socket);
      await new Promise<void>((resolve, reject) => {
        socket.once('secureConnect', () => resolve());
        socket.once('error', reject);
      });
      await sendCmd('EHLO trend-denik.local', [250]);
    }

    await sendCmd('AUTH LOGIN', [334]);
    await sendCmd(Buffer.from(params.user, 'utf8').toString('base64'), [334]);
    await sendCmd(Buffer.from(params.pass, 'utf8').toString('base64'), [235]);

    const fromAddr = extractAddress(params.from);
    await sendCmd(`MAIL FROM:<${fromAddr}>`, [250]);
    await sendCmd(`RCPT TO:<${params.to}>`, [250, 251]);
    await sendCmd('DATA', [354]);

    const boundary = `trend_${crypto.randomBytes(10).toString('hex')}`;
    const messageLines = [
      `From: ${encodeMimeHeaderUtf8('TREND — Tréninkový deník')} <${fromAddr}>`,
      `To: <${params.to}>`,
      `Subject: ${encodeMimeHeaderUtf8(params.subject)}`,
      `Date: ${new Date().toUTCString()}`,
      'MIME-Version: 1.0',
      `Content-Type: multipart/alternative; boundary="${boundary}"`,
      '',
      `--${boundary}`,
      'Content-Type: text/plain; charset="UTF-8"',
      'Content-Transfer-Encoding: base64',
      '',
      chunkBase64(Buffer.from(params.text, 'utf8').toString('base64')),
      '',
      `--${boundary}`,
      'Content-Type: text/html; charset="UTF-8"',
      'Content-Transfer-Encoding: base64',
      '',
      chunkBase64(Buffer.from(params.html, 'utf8').toString('base64')),
      '',
      `--${boundary}--`,
      '.',
    ];

    socket.write(messageLines.join('\r\n') + '\r\n');
    const dataResp = await readResponse();
    if (dataResp.code !== 250) {
      throw new Error(`SMTP odmítlo zprávu (${dataResp.code}): ${dataResp.lines.join(' ')}`);
    }

    await sendCmd('QUIT', [221, 250]).catch(() => {});
  } finally {
    socket.end();
    socket.destroy();
  }
}

export async function sendVerificationCode(params: {
  email: string;
  name?: string;
  config: EmailVerificationConfig;
}): Promise<SendCodeResult> {
  const email = normalizeEmail(params.email);
  if (!isValidEmail(email)) {
    throw new Error('Zadej prosím platnou e-mailovou adresu.');
  }

  const name = (params.name || '').trim();
  const code = String(crypto.randomInt(100000, 1000000));
  const expiresAt = Date.now() + CODE_TTL_MS;
  const secret = resolveSecret(params.config);
  const signature = signChallenge(email, code, expiresAt, secret);
  const challengeToken = `${expiresAt}.${signature}`;

  const subject = `${code} — Ověřovací kód pro TREND`;
  const html = buildVerificationEmailHtml(name, code);
  const text = buildVerificationEmailText(name, code);

  const resendKey = params.config.resendApiKey?.trim();
  const brevoKey = params.config.brevoApiKey?.trim();
  const smtpHost = params.config.smtpHost?.trim();
  const smtpUser = params.config.smtpUser?.trim();
  const smtpPass = params.config.smtpPass?.trim();
  const smtpPort = Number(params.config.smtpPort || 465) || 465;

  if (resendKey) {
    const from =
      params.config.smtpFrom?.trim() || 'TREND Deník <onboarding@resend.dev>';
    await sendViaResend({ apiKey: resendKey, from, to: email, subject, html, text });
    return {
      ok: true,
      challengeToken,
      expiresAt,
      deliveryMode: 'email',
      provider: 'resend',
    };
  }

  if (brevoKey) {
    const from =
      params.config.smtpFrom?.trim() ||
      smtpUser ||
      'noreply@trend-denik.cz';
    await sendViaBrevo({
      apiKey: brevoKey,
      from,
      to: email,
      toName: name,
      subject,
      html,
      text,
    });
    return {
      ok: true,
      challengeToken,
      expiresAt,
      deliveryMode: 'email',
      provider: 'brevo',
    };
  }

  if (smtpHost && smtpUser && smtpPass) {
    const from = params.config.smtpFrom?.trim() || smtpUser;
    await sendViaSmtp({
      host: smtpHost,
      port: smtpPort,
      user: smtpUser,
      pass: smtpPass,
      from,
      to: email,
      subject,
      html,
      text,
    });
    return {
      ok: true,
      challengeToken,
      expiresAt,
      deliveryMode: 'email',
      provider: 'smtp',
    };
  }

  // Pokud v .env není nastavený žádný e-mailový poskytovatel, běží v lokálním demo režimu
  return {
    ok: true,
    challengeToken,
    expiresAt,
    deliveryMode: 'demo',
    demoCode: code,
  };
}

export function verifyVerificationCode(params: {
  email: string;
  code: string;
  challengeToken: string;
  config: EmailVerificationConfig;
}): VerifyCodeResult {
  const email = normalizeEmail(params.email || '');
  const cleanCode = String(params.code || '').replace(/\s+/g, '');
  const token = String(params.challengeToken || '').trim();

  if (!/^\d{6}$/.test(cleanCode)) {
    return { ok: false, error: 'Zadej celý 6místný ověřovací kód.' };
  }

  const parts = token.split('.');
  if (parts.length !== 2) {
    return { ok: false, error: 'Ověřovací relace je neplatná. Vyžádej si nový kód.' };
  }

  const expiresAt = Number(parts[0]);
  const providedSig = parts[1];

  if (!Number.isFinite(expiresAt) || !/^[a-f0-9]{64}$/i.test(providedSig)) {
    return { ok: false, error: 'Ověřovací relace je neplatná. Vyžádej si nový kód.' };
  }

  if (Date.now() > expiresAt) {
    return {
      ok: false,
      error: 'Platnost ověřovacího kódu vypršela. Pošli si prosím nový kód.',
    };
  }

  const secret = resolveSecret(params.config);
  const expectedSig = signChallenge(email, cleanCode, expiresAt, secret);

  const a = Buffer.from(providedSig, 'hex');
  const b = Buffer.from(expectedSig, 'hex');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return { ok: false, error: 'Nesprávný ověřovací kód. Zkontroluj číslice a zkus to znovu.' };
  }

  return { ok: true };
}
