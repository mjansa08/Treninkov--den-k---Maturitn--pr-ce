import React, { useEffect, useState } from 'react';
import {
  Activity,
  ArrowRight,
  Check,
  Eye,
  EyeOff,
  Lock,
  Mail,
  User,
  Users,
  X,
} from 'lucide-react';
import { UserAccount, UserRole } from '../../types/auth';
import {
  hasGuestDiaryData,
  loginAccount,
  registerAccount,
} from '../../utils/authStorage';

interface AuthModalProps {
  initialMode?: 'login' | 'register';
  onClose: () => void;
  onAuthSuccess: (user: UserAccount) => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  initialMode = 'login',
  onClose,
  onAuthSuccess,
}) => {
  const [mode, setMode] = useState<'login' | 'register'>(initialMode);

  const [role, setRole] = useState<UserRole>('athlete');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [migrateGuest, setMigrateGuest] = useState<boolean>(() =>
    hasGuestDiaryData()
  );

  const [error, setError] = useState<string | null>(null);

  const guestHasData = hasGuestDiaryData();

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const switchMode = (next: 'login' | 'register') => {
    setMode(next);
    setError(null);
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (mode === 'login') {
      const res = loginAccount({ email, password });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      onAuthSuccess(res.user);
      onClose();
      return;
    }

    const regRes = registerAccount({
      name,
      email,
      password,
      role,
      migrateGuestData: migrateGuest,
      emailVerified: false,
    });

    if (!regRes.ok) {
      setError(regRes.error);
      return;
    }

    onAuthSuccess(regRes.user);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-[4px] p-4 animate-trend-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bento-card relative w-full max-w-[445px] max-h-[92vh] overflow-y-auto shadow-2xl animate-trend-modal">
        {/* Horní hlavička */}
        <div className="px-6 pt-6 pb-4 flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-[12px] bg-[var(--accent)] text-[var(--accent-fg)] shadow-[var(--glow-active)] flex items-center justify-center font-semibold text-sm tracking-tight shrink-0">
              TR
            </div>
            <div>
              <h2 className="text-[18px] font-semibold tracking-[-0.015em] text-[var(--text-primary)] leading-tight">
                {mode === 'login' ? 'Přihlášení do TREND' : 'Vytvořit účet TREND'}
              </h2>
              <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                {mode === 'login'
                  ? 'Pokračuj do svého tréninkového deníku'
                  : 'Vyber si roli sportovce nebo trenéra'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Zavřít"
            className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Přepínač Přihlášení / Vytvořit účet s posuvným indikátorem */}
        <div className="px-6 pb-4">
          <div className="relative grid grid-cols-2 p-1 rounded-full bg-[var(--bg-input)] border border-[var(--border-subtle)]">
            <div
              className={`absolute left-1 top-1 bottom-1 w-[calc(50%-4px)] rounded-full bg-[var(--accent-soft)] border border-[var(--accent-border)] shadow-[var(--glow-active)] transition-transform duration-200 ease-out ${
                mode === 'register' ? 'translate-x-full' : 'translate-x-0'
              }`}
            />
            <button
              type="button"
              onClick={() => switchMode('login')}
              className={`btn-plain relative z-10 py-1.5 text-xs rounded-full transition-colors ${
                mode === 'login'
                  ? 'font-medium text-[var(--text-primary)]'
                  : 'font-normal text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              Přihlášení
            </button>
            <button
              type="button"
              onClick={() => switchMode('register')}
              className={`btn-plain relative z-10 py-1.5 text-xs rounded-full transition-colors ${
                mode === 'register'
                  ? 'font-medium text-[var(--text-primary)]'
                  : 'font-normal text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              Vytvořit účet
            </button>
          </div>
        </div>

        {/* Formulář přihlášení / registrace */}
        <form onSubmit={handleFormSubmit} className="px-6 pb-6 space-y-3.5">
          {mode === 'register' && (
            <>
              {/* Výběr role: Sportovec vs Trenér */}
              <div>
                <label className="block trend-section-label mb-2">
                  Jak budeš deník používat?
                </label>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setRole('athlete')}
                    className={`group relative text-left p-3 rounded-[12px] border transition ${
                      role === 'athlete'
                        ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] shadow-[var(--glow-active)] text-[var(--text-primary)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-panel)] text-[var(--text-secondary)] hover:border-[var(--border-default)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1.5">
                      <div
                        className={`w-7 h-7 rounded-[8px] flex items-center justify-center ${
                          role === 'athlete'
                            ? 'bg-[var(--accent-soft-strong)] text-[var(--accent)]'
                            : 'bg-[var(--bg-input)] text-[var(--text-secondary)]'
                        }`}
                      >
                        <Activity className="w-4 h-4" />
                      </div>
                      {role === 'athlete' && (
                        <span className="w-4 h-4 rounded-full bg-[var(--accent)] text-[var(--accent-fg)] flex items-center justify-center">
                          <Check className="w-2.5 h-2.5 stroke-[3]" />
                        </span>
                      )}
                    </div>
                    <div className="text-sm font-semibold leading-tight text-[var(--text-primary)]">
                      Sportovec
                    </div>
                    <div className="text-[11px] mt-0.5 leading-snug text-[var(--text-secondary)]">
                      Vlastní deník a sdílení s trenérem
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setRole('coach')}
                    className={`group relative text-left p-3 rounded-[12px] border transition ${
                      role === 'coach'
                        ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] shadow-[var(--glow-active)] text-[var(--text-primary)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-panel)] text-[var(--text-secondary)] hover:border-[var(--border-default)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1.5">
                      <div
                        className={`w-7 h-7 rounded-[8px] flex items-center justify-center ${
                          role === 'coach'
                            ? 'bg-[var(--accent-soft-strong)] text-[var(--accent)]'
                            : 'bg-[var(--bg-input)] text-[var(--text-secondary)]'
                        }`}
                      >
                        <Users className="w-4 h-4" />
                      </div>
                      {role === 'coach' && (
                        <span className="w-4 h-4 rounded-full bg-[var(--accent)] text-[var(--accent-fg)] flex items-center justify-center">
                          <Check className="w-2.5 h-2.5 stroke-[3]" />
                        </span>
                      )}
                    </div>
                    <div className="text-sm font-semibold leading-tight text-[var(--text-primary)]">
                      Trenér
                    </div>
                    <div className="text-[11px] mt-0.5 leading-snug text-[var(--text-secondary)]">
                      Přehled svěřenců podle e-mailu
                    </div>
                  </button>
                </div>
              </div>

              {/* Jméno */}
              <div>
                <label className="block trend-section-label mb-1.5">
                  Jméno a příjmení
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder={
                      role === 'coach'
                        ? 'např. Petr Novotný'
                        : 'např. Matěj Novák'
                    }
                    className="trend-input w-full pl-9 pr-3 py-2 text-sm"
                  />
                </div>
              </div>
            </>
          )}

          {/* E-mail */}
          <div>
            <label className="block trend-section-label mb-1.5">
              E-mailová adresa
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="jmeno@email.cz"
                className="trend-input w-full pl-9 pr-3 py-2 text-sm"
              />
            </div>
          </div>

          {/* Heslo */}
          <div>
            <label className="block trend-section-label mb-1.5">
              Heslo
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type={showPassword ? 'text' : 'password'}
                required
                minLength={4}
                autoComplete={
                  mode === 'login' ? 'current-password' : 'new-password'
                }
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={
                  mode === 'register' ? 'Alespoň 4 znaky' : '••••••••'
                }
                className="trend-input w-full pl-9 pr-10 py-2 text-sm"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                tabIndex={-1}
                aria-label={showPassword ? 'Skrýt heslo' : 'Zobrazit heslo'}
                className="btn-plain absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                {showPassword ? (
                  <EyeOff className="w-4 h-4" />
                ) : (
                  <Eye className="w-4 h-4" />
                )}
              </button>
            </div>
          </div>

          {/* Převod stávajících záznamů při registraci */}
          {mode === 'register' && guestHasData && (
            <label className="flex items-start gap-2.5 p-3 rounded-[10px] bg-[var(--bg-panel)] border border-[var(--border-subtle)] cursor-pointer">
              <input
                type="checkbox"
                checked={migrateGuest}
                onChange={(e) => setMigrateGuest(e.target.checked)}
                className="mt-0.5 rounded accent-[var(--accent)]"
              />
              <span className="text-xs text-[var(--text-secondary)] leading-snug">
                Přenést dosud zapsané tréninky z tohoto prohlížeče do nového
                účtu
              </span>
            </label>
          )}

          {/* Chybová hláška */}
          {error && (
            <div className="px-3 py-2 rounded-[10px] border border-[var(--zone-i5p)]/30 zone-pill-I5plus text-xs font-medium">
              {error}
            </div>
          )}

          {/* Odeslání */}
          <button
            type="submit"
            className="group w-full h-10 px-4 rounded-full bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] shadow-[var(--glow-active)] text-sm font-medium flex items-center justify-center gap-2"
          >
            <span>
              {mode === 'login' ? 'Přihlásit se' : 'Vytvořit účet'}
            </span>
            <ArrowRight className="w-4 h-4 transition-transform duration-150 group-hover:translate-x-0.5" />
          </button>

          <p className="text-center text-xs text-[var(--text-secondary)] pt-0.5">
            {mode === 'login' ? (
              <>
                Ještě nemáš účet?{' '}
                <button
                  type="button"
                  onClick={() => switchMode('register')}
                  className="btn-plain font-medium text-[var(--accent)] hover:underline underline-offset-2"
                >
                  Zaregistruj se
                </button>
              </>
            ) : (
              <>
                Už máš účet?{' '}
                <button
                  type="button"
                  onClick={() => switchMode('login')}
                  className="btn-plain font-medium text-[var(--accent)] hover:underline underline-offset-2"
                >
                  Přihlas se
                </button>
              </>
            )}
          </p>
        </form>
      </div>
    </div>
  );
};
