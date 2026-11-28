export interface EmailJsConfig {
  serviceId: string;
  templateId: string;
  publicKey: string;
}

const STORAGE_KEY_EMAILJS = 'trend_emailjs_config_v1';

/**
 * Volitelně můžeš své EmailJS klíče napsat natvrdo přímo sem,
 * pak bude reálné odesílání fungovat na všech počítačích rovnou po otevření index.html.
 */
const DEFAULT_EMAILJS_CONFIG: EmailJsConfig = {
  serviceId: '',
  templateId: '',
  publicKey: '',
};

export function loadEmailJsConfig(): EmailJsConfig {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_EMAILJS);
    if (raw) {
      const parsed = JSON.parse(raw);
      const serviceId = String(parsed?.serviceId || '').trim();
      const templateId = String(parsed?.templateId || '').trim();
      const publicKey = String(parsed?.publicKey || '').trim();
      if (serviceId && templateId && publicKey) {
        return { serviceId, templateId, publicKey };
      }
    }
  } catch {}

  return {
    serviceId: DEFAULT_EMAILJS_CONFIG.serviceId.trim(),
    templateId: DEFAULT_EMAILJS_CONFIG.templateId.trim(),
    publicKey: DEFAULT_EMAILJS_CONFIG.publicKey.trim(),
  };
}

export function isEmailJsConfigured(cfg?: EmailJsConfig): boolean {
  const c = cfg ?? loadEmailJsConfig();
  return Boolean(c.serviceId.trim() && c.templateId.trim() && c.publicKey.trim());
}

export function saveEmailJsConfig(cfg: EmailJsConfig): void {
  const clean: EmailJsConfig = {
    serviceId: cfg.serviceId.trim(),
    templateId: cfg.templateId.trim(),
    publicKey: cfg.publicKey.trim(),
  };
  try {
    if (clean.serviceId && clean.templateId && clean.publicKey) {
      localStorage.setItem(STORAGE_KEY_EMAILJS, JSON.stringify(clean));
    } else {
      localStorage.removeItem(STORAGE_KEY_EMAILJS);
    }
  } catch {}
}

export function clearEmailJsConfig(): void {
  try {
    localStorage.removeItem(STORAGE_KEY_EMAILJS);
  } catch {}
}
