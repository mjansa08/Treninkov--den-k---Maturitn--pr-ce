import {
  EmailJsConfig,
  isEmailJsConfigured,
  loadEmailJsConfig,
} from '../config/emailConfig';
import { UserRole } from '../types/auth';
import { hashPassword, normalizeEmail } from './authStorage';

export interface SendVerificationCodeResponse {
  ok: true;
  challengeToken: string;
  expiresAt: number;
  deliveryMode: 'email' | 'demo';
  provider?: 'resend' | 'brevo' | 'smtp' | 'emailjs';
  demoCode?: string;
}

export interface SendVerificationCodeError {
  ok: false;
  error: string;
}

export interface VerifyCodeClientResult {
  ok: boolean;
  error?: string;
}

const LOCAL_TTL_MS = 10 * 60 * 1000;

function generateSixDigitCode(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const arr = new Uint32Array(1);
    crypto.getRandomValues(arr);
    return String(100000 + (arr[0] % 900000));
  }
  return String(Math.floor(100000 + Math.random() * 900000));
}

function buildLocalToken(email: string, code: string, expiresAt: number): string {
  const sig = hashPassword(`${code}::${expiresAt}`, normalizeEmail(email));
  return `local::${expiresAt}::${sig}`;
}

function createOfflineChallenge(email: string): SendVerificationCodeResponse {
  const code = generateSixDigitCode();
  const expiresAt = Date.now() + LOCAL_TTL_MS;
  return {
    ok: true,
    challengeToken: buildLocalToken(email, code, expiresAt),
    expiresAt,
    deliveryMode: 'demo',
    demoCode: code,
  };
}

function formatExpiryClock(expiresAt: number): string {
  const d = new Date(expiresAt);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

async function sendViaEmailJs(params: {
  email: string;
  name: string;
  role: UserRole;
  config: EmailJsConfig;
}): Promise<SendVerificationCodeResponse | SendVerificationCodeError> {
  const cleanEmail = normalizeEmail(params.email);
  const code = generateSixDigitCode();
  const expiresAt = Date.now() + LOCAL_TTL_MS;
  const expiryClock = formatExpiryClock(expiresAt);

  try {
    const res = await fetch('https://api.emailjs.com/api/v1.0/email/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        service_id: params.config.serviceId.trim(),
        template_id: params.config.templateId.trim(),
        user_id: params.config.publicKey.trim(),
        template_params: {
          email: cleanEmail,
          to_email: cleanEmail,
          name: params.name.trim() || 'Sportovec',
          to_name: params.name.trim() || 'Sportovec',
          passcode: code,
          code,
          time: expiryClock,
          role: params.role === 'coach' ? 'Trenér' : 'Sportovec',
          app_name: 'TREND — Tréninkový deník',
        },
      }),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      return {
        ok: false,
        error: `EmailJS nedokázalo odeslat e-mail (${res.status}): ${
          errText.slice(0, 160) || 'Zkontroluj Service ID, Template ID a Public Key.'
        }`,
      };
    }

    return {
      ok: true,
      challengeToken: buildLocalToken(cleanEmail, code, expiresAt),
      expiresAt,
      deliveryMode: 'email',
      provider: 'emailjs',
    };
  } catch {
    return {
      ok: false,
      error:
        'Nepodařilo se spojit s EmailJS. Zkontroluj připojení k internetu a klíče v nastavení e-mailu.',
    };
  }
}

export async function requestEmailVerificationCode(
  email: string,
  name: string,
  role: UserRole = 'athlete'
): Promise<SendVerificationCodeResponse | SendVerificationCodeError> {
  const cleanEmail = normalizeEmail(email);

  // 1. Pokud je nastaven EmailJS (funguje přímo z index.html přes file:// i na webu pro Gmail a Seznam)
  const emailJsCfg = loadEmailJsConfig();
  if (isEmailJsConfigured(emailJsCfg)) {
    return sendViaEmailJs({
      email: cleanEmail,
      name,
      role,
      config: emailJsCfg,
    });
  }

  // 2. Přímé otevření souboru index.html bez EmailJS -> lokální demo režim
  if (typeof window !== 'undefined' && window.location.protocol === 'file:') {
    return createOfflineChallenge(cleanEmail);
  }

  // 3. Lokální server (spustit-aplikaci.bat / Vite) nebo Vercel -> /api/auth/send-code (SMTP Gmail/Seznam, Brevo, Resend)
  try {
    const res = await fetch('/api/auth/send-code', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: cleanEmail, name }),
    });

    const contentType = res.headers.get('content-type') || '';
    if (
      res.status === 404 ||
      res.status === 405 ||
      !contentType.includes('application/json')
    ) {
      return createOfflineChallenge(cleanEmail);
    }

    const data = await res.json().catch(() => null);
    if (!data) {
      return createOfflineChallenge(cleanEmail);
    }

    if (!res.ok || !data.ok) {
      return {
        ok: false,
        error:
          data.error ||
          'Nepodařilo se odeslat ověřovací kód. Zkontroluj e-mail a zkus to znovu.',
      };
    }

    return data as SendVerificationCodeResponse;
  } catch {
    return createOfflineChallenge(cleanEmail);
  }
}

export async function verifyEmailVerificationCode(params: {
  email: string;
  code: string;
  challengeToken: string;
}): Promise<VerifyCodeClientResult> {
  const cleanEmail = normalizeEmail(params.email);
  const cleanCode = params.code.replace(/\s+/g, '');

  if (!/^\d{6}$/.test(cleanCode)) {
    return { ok: false, error: 'Zadej všech 6 číslic ověřovacího kódu.' };
  }

  if (params.challengeToken.startsWith('local::')) {
    const [, expiresStr, expectedSig] = params.challengeToken.split('::');
    const expiresAt = Number(expiresStr);
    if (!Number.isFinite(expiresAt) || Date.now() > expiresAt) {
      return {
        ok: false,
        error: 'Platnost ověřovacího kódu vypršela. Pošli si nový kód.',
      };
    }
    const providedSig = hashPassword(`${cleanCode}::${expiresAt}`, cleanEmail);
    if (providedSig !== expectedSig) {
      return {
        ok: false,
        error: 'Nesprávný ověřovací kód. Zkontroluj číslice a zkus to znovu.',
      };
    }
    return { ok: true };
  }

  try {
    const res = await fetch('/api/auth/verify-code', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: cleanEmail,
        code: cleanCode,
        challengeToken: params.challengeToken,
      }),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok || !data?.ok) {
      return {
        ok: false,
        error: data?.error || 'Nesprávný ověřovací kód.',
      };
    }
    return { ok: true };
  } catch {
    return {
      ok: false,
      error: 'Nepodařilo se spojit se serverem pro ověření kódu.',
    };
  }
}
