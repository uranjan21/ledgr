import { useState, forwardRef, useCallback } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { useAuth } from '@/lib/auth';
import { api } from '@/api/client';
import { Eye, EyeOff, ArrowRight, Sparkles, Building2, ShieldCheck, CheckCircle2 } from 'lucide-react';

// ── Validation helpers (no external library — plain functions) ────────────────
function validateEmail(v: string) {
  if (!v.trim()) return 'Email is required';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) return 'Enter a valid email address';
  return '';
}
function validatePassword(v: string) {
  if (!v) return 'Password is required';
  if (v.length < 6) return 'Password must be at least 6 characters';
  return '';
}
function validateRegister(f: RegisterFields) {
  const errs: Partial<Record<keyof RegisterFields, string>> = {};
  if (!f.firm_name.trim() || f.firm_name.length < 2) errs.firm_name = 'Firm name must be at least 2 characters';
  if (!f.ca_name.trim() || f.ca_name.length < 2) errs.ca_name = 'Your name must be at least 2 characters';
  const emailErr = validateEmail(f.email);
  if (emailErr) errs.email = emailErr;
  if (!f.password) errs.password = 'Password is required';
  else if (f.password.length < 8) errs.password = 'Password must be at least 8 characters';
  else if (!/[A-Z]/.test(f.password)) errs.password = 'Include at least one uppercase letter';
  else if (!/[0-9]/.test(f.password)) errs.password = 'Include at least one number';
  else if (!/[^A-Za-z0-9]/.test(f.password)) errs.password = 'Include at least one special character';
  if (!f.confirm_password) errs.confirm_password = 'Please confirm your password';
  else if (f.password !== f.confirm_password) errs.confirm_password = 'Passwords do not match';
  if (!f.agree_terms) errs.agree_terms = 'You must accept the terms to continue';
  return errs;
}

interface RegisterFields {
  firm_name: string; ca_name: string; email: string;
  password: string; confirm_password: string; agree_terms: boolean;
}

// ── Password strength ─────────────────────────────────────────────────────────
function PasswordStrength({ password }: { password: string }) {
  if (!password) return null;
  const checks = [
    { label: '8+ chars',  ok: password.length >= 8 },
    { label: 'Uppercase', ok: /[A-Z]/.test(password) },
    { label: 'Number',    ok: /[0-9]/.test(password) },
    { label: 'Symbol',    ok: /[^A-Za-z0-9]/.test(password) },
  ];
  const score = checks.filter(c => c.ok).length;
  const barColor = ['bg-destructive', 'bg-destructive', 'bg-orange-400', 'bg-yellow-400', 'bg-success'][score];
  const label = ['', 'Weak', 'Fair', 'Good', 'Strong'][score];
  return (
    <div className="space-y-1.5 mt-1">
      <div className="flex gap-1">
        {[1,2,3,4].map(i => (
          <div key={i} className={`h-1 flex-1 rounded-full transition-colors duration-300 ${i <= score ? barColor : 'bg-border'}`} />
        ))}
      </div>
      <div className="flex items-center justify-between">
        <div className="flex flex-wrap gap-x-3 gap-y-0.5">
          {checks.map(c => (
            <span key={c.label} className={`text-[10px] flex items-center gap-1 ${c.ok ? 'text-success' : 'text-muted-foreground'}`}>
              <CheckCircle2 className={`h-2.5 w-2.5 ${c.ok ? 'text-success' : 'text-muted-foreground/40'}`} />
              {c.label}
            </span>
          ))}
        </div>
        {score > 0 && <span className={`text-[11px] font-semibold ${barColor.replace('bg-', 'text-')}`}>{label}</span>}
      </div>
    </div>
  );
}

// ── Password input with show/hide ─────────────────────────────────────────────
const PasswordInput = forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement> & { hasError?: boolean }>(
  ({ hasError, ...props }, ref) => {
    const [show, setShow] = useState(false);
    return (
      <div className="relative">
        <input
          {...props}
          ref={ref}
          type={show ? 'text' : 'password'}
          className={`w-full h-11 px-4 pr-11 rounded-xl border text-sm bg-card text-foreground placeholder:text-muted-foreground/60 focus:outline-none focus:ring-2 transition-all ${
            hasError ? 'border-destructive focus:ring-destructive/30' : 'border-border focus:ring-ring/30 focus:border-ring'
          }`}
        />
        <button
          type="button"
          onClick={() => setShow(s => !s)}
          className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground p-1"
        >
          {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
        </button>
      </div>
    );
  }
);
PasswordInput.displayName = 'PasswordInput';

// ── Social button ─────────────────────────────────────────────────────────────
function SocialButton({ icon, label }: { icon: React.ReactNode; label: string }) {
  return (
    <button type="button" disabled
      className="relative flex items-center justify-center gap-2 w-full h-10 rounded-xl border border-border bg-card text-sm font-medium text-muted-foreground disabled:opacity-40 disabled:cursor-not-allowed"
    >
      {icon} {label}
      <span className="absolute right-2 top-1/2 -translate-y-1/2 text-[9px] bg-muted text-muted-foreground px-1.5 py-0.5 rounded font-medium uppercase tracking-wide">
        Soon
      </span>
    </button>
  );
}

// ── Field wrapper ─────────────────────────────────────────────────────────────
function Field({ label, error, required, children }: { label: string; error?: string; required?: boolean; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      {label && (
        <label className="text-sm font-medium text-foreground">
          {label}{required && <span className="text-destructive ml-0.5">*</span>}
        </label>
      )}
      {children}
      <AnimatePresence>
        {error && (
          <motion.p initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }}
            className="text-xs text-destructive flex items-center gap-1"
          >
            <span>⚠</span> {error}
          </motion.p>
        )}
      </AnimatePresence>
    </div>
  );
}

// ── Input base styles ─────────────────────────────────────────────────────────
const inputCls = (hasErr: boolean) =>
  `w-full h-11 px-4 rounded-xl border text-sm bg-card text-foreground placeholder:text-muted-foreground/60 focus:outline-none focus:ring-2 transition-all ${
    hasErr ? 'border-destructive focus:ring-destructive/30' : 'border-border focus:ring-ring/30 focus:border-ring'
  }`;

// ── Login form ────────────────────────────────────────────────────────────────
function LoginForm() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<{ email?: string; password?: string }>({});
  const [serverError, setServerError] = useState('');
  const [loading, setLoading] = useState(false);
  const { login } = useAuth();
  const navigate = useNavigate();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const newErrors = {
      email: validateEmail(email),
      password: validatePassword(password),
    };
    setErrors(newErrors);
    if (newErrors.email || newErrors.password) return;

    setLoading(true);
    setServerError('');
    try {
      const res = await api.post<{ access_token: string; user_id: string; firm_id: string; role: string; name: string; email: string }>(
        '/auth/login', { email: email.trim(), password }
      );
      login(res);
      navigate('/');
    } catch (err) {
      setServerError(err instanceof Error ? err.message : 'Invalid credentials. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4" noValidate>
      <Field label="Email address" required error={errors.email}>
        <input
          type="email"
          value={email}
          onChange={e => { setEmail(e.target.value); setErrors(p => ({ ...p, email: '' })); }}
          autoComplete="email"
          placeholder="you@yourfirm.com"
          className={inputCls(!!errors.email)}
        />
      </Field>

      <Field label="Password" required error={errors.password}>
        <PasswordInput
          value={password}
          onChange={e => { setPassword((e.target as HTMLInputElement).value); setErrors(p => ({ ...p, password: '' })); }}
          autoComplete="current-password"
          placeholder="Enter your password"
          hasError={!!errors.password}
        />
      </Field>

      {serverError && (
        <motion.div initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }}
          className="flex items-start gap-2 text-sm text-destructive bg-destructive/10 border border-destructive/20 rounded-xl px-3 py-2.5"
        >
          <span className="shrink-0">⚠</span> {serverError}
        </motion.div>
      )}

      <button type="submit" disabled={loading}
        className="w-full h-11 rounded-xl bg-primary text-primary-foreground font-semibold text-sm flex items-center justify-center gap-2 hover:opacity-90 active:scale-[0.99] transition-all disabled:opacity-60"
      >
        {loading
          ? <><span className="h-4 w-4 rounded-full border-2 border-primary-foreground/30 border-t-primary-foreground animate-spin" /> Signing in…</>
          : <>Sign In <ArrowRight className="h-4 w-4" /></>}
      </button>
    </form>
  );
}

// ── Register form ─────────────────────────────────────────────────────────────
function RegisterForm() {
  const [fields, setFields] = useState<RegisterFields>({
    firm_name: '', ca_name: '', email: '', password: '', confirm_password: '', agree_terms: false,
  });
  const [errors, setErrors] = useState<Partial<Record<keyof RegisterFields, string>>>({});
  const [serverError, setServerError] = useState('');
  const [loading, setLoading] = useState(false);
  const { login } = useAuth();
  const navigate = useNavigate();

  const set = useCallback((key: keyof RegisterFields, value: string | boolean) => {
    setFields(p => ({ ...p, [key]: value }));
    setErrors(p => ({ ...p, [key]: '' }));
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const newErrors = validateRegister(fields);
    setErrors(newErrors);
    if (Object.values(newErrors).some(Boolean)) return;

    setLoading(true);
    setServerError('');
    try {
      const res = await api.post<{ access_token: string; user_id: string; firm_id: string; role: string; name: string; email: string }>(
        '/auth/register', { firm_name: fields.firm_name, ca_name: fields.ca_name, email: fields.email.trim(), password: fields.password }
      );
      login(res);
      navigate('/');
    } catch (err) {
      setServerError(err instanceof Error ? err.message : 'Registration failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4" noValidate>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Firm Name" required error={errors.firm_name}>
          <input value={fields.firm_name} onChange={e => set('firm_name', e.target.value)}
            placeholder="Sharma & Associates" className={inputCls(!!errors.firm_name)} />
        </Field>
        <Field label="Your Name" required error={errors.ca_name}>
          <input value={fields.ca_name} onChange={e => set('ca_name', e.target.value)}
            placeholder="CA Rajesh Sharma" className={inputCls(!!errors.ca_name)} />
        </Field>
      </div>

      <Field label="Work Email" required error={errors.email}>
        <input type="email" value={fields.email} onChange={e => set('email', e.target.value)}
          autoComplete="email" placeholder="ca@yourfirm.com" className={inputCls(!!errors.email)} />
      </Field>

      <Field label="Password" required error={errors.password}>
        <PasswordInput value={fields.password} onChange={e => set('password', (e.target as HTMLInputElement).value)}
          autoComplete="new-password" placeholder="Create a strong password" hasError={!!errors.password} />
        <PasswordStrength password={fields.password} />
      </Field>

      <Field label="Confirm Password" required error={errors.confirm_password}>
        <PasswordInput value={fields.confirm_password} onChange={e => set('confirm_password', (e.target as HTMLInputElement).value)}
          autoComplete="new-password" placeholder="Repeat your password" hasError={!!errors.confirm_password} />
      </Field>

      <Field label="" error={errors.agree_terms}>
        <label className="flex items-start gap-2.5 cursor-pointer">
          <input type="checkbox" checked={fields.agree_terms} onChange={e => set('agree_terms', e.target.checked)}
            className="mt-0.5 h-4 w-4 rounded border-border accent-primary" />
          <span className="text-sm text-muted-foreground leading-snug">
            I agree to Ledgr's{' '}
            <Link to="/privacy" className="text-primary hover:underline" target="_blank">Privacy Policy</Link>
            {' '}and{' '}
            <Link to="/privacy#terms" className="text-primary hover:underline" target="_blank">Terms of Service</Link>
          </span>
        </label>
      </Field>

      {serverError && (
        <motion.div initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }}
          className="flex items-start gap-2 text-sm text-destructive bg-destructive/10 border border-destructive/20 rounded-xl px-3 py-2.5"
        >
          <span className="shrink-0">⚠</span> {serverError}
        </motion.div>
      )}

      <button type="submit" disabled={loading}
        className="w-full h-11 rounded-xl bg-primary text-primary-foreground font-semibold text-sm flex items-center justify-center gap-2 hover:opacity-90 active:scale-[0.99] transition-all disabled:opacity-60"
      >
        {loading
          ? <><span className="h-4 w-4 rounded-full border-2 border-primary-foreground/30 border-t-primary-foreground animate-spin" /> Creating workspace…</>
          : <>Create Workspace <ArrowRight className="h-4 w-4" /></>}
      </button>
    </form>
  );
}

// ── Main page ─────────────────────────────────────────────────────────────────
export function LoginPage() {
  const [mode, setMode] = useState<'login' | 'register'>('login');

  return (
    <div className="min-h-screen flex">
      {/* ── Left branding panel ── */}
      <div className="hidden lg:flex flex-col w-[480px] shrink-0 bg-[#0b2d25] relative overflow-hidden">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_80%_50%_at_50%_-20%,rgba(200,164,73,0.25),transparent)]" />
        <div className="absolute inset-0 opacity-[0.04] bg-[linear-gradient(to_right,#ffffff_1px,transparent_1px),linear-gradient(to_bottom,#ffffff_1px,transparent_1px)] bg-[size:40px_40px]" />
        <div className="absolute bottom-0 left-0 right-0 h-48 bg-gradient-to-t from-[#061a15] to-transparent" />

        <div className="relative z-10 flex flex-col h-full p-10">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-[#e0c781] flex items-center justify-center shadow-lg">
              <span className="text-[#3a2c08] font-serif font-bold text-lg">L</span>
            </div>
            <div>
              <span className="text-white font-bold text-lg tracking-tight">Ledgr</span>
              <span className="ml-1.5 text-[10px] text-[#e0c781] bg-[#e0c781]/15 px-1.5 py-0.5 rounded font-semibold uppercase tracking-widest">Beta</span>
            </div>
          </div>

          <div className="flex-1 flex flex-col justify-center">
            <p className="text-[#e0c781] text-sm font-semibold uppercase tracking-[0.2em] mb-4">Practice Management</p>
            <h1 className="text-4xl font-bold text-white leading-tight mb-6">
              Your entire CA<br />practice, unified.
            </h1>
            <p className="text-[#9bbfb0] text-base leading-relaxed max-w-sm">
              Clients, compliance deadlines, documents, tasks and billing — all in one intelligent workspace supercharged by AI.
            </p>
            <div className="mt-10 space-y-4">
              {[
                { icon: Sparkles,    text: 'AI agents that extract, classify and summarize documents' },
                { icon: ShieldCheck, text: 'Role-based access for owner, maintainer and staff' },
                { icon: Building2,   text: 'Multi-client compliance calendar for GST, TDS, ITR & ROC' },
              ].map(({ icon: Icon, text }) => (
                <div key={text} className="flex items-start gap-3">
                  <div className="h-7 w-7 rounded-lg bg-[#e0c781]/15 flex items-center justify-center shrink-0 mt-0.5">
                    <Icon className="h-3.5 w-3.5 text-[#e0c781]" />
                  </div>
                  <p className="text-sm text-[#9bbfb0] leading-relaxed">{text}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="text-[11px] text-[#4d7a6a] space-y-1">
            <p>© 2026 Ledgr Technologies Pvt. Ltd. · All rights reserved.</p>
            <div className="flex gap-3">
              <Link to="/privacy" className="hover:text-[#9bbfb0] transition-colors">Privacy Policy</Link>
              <Link to="/support" className="hover:text-[#9bbfb0] transition-colors">Support</Link>
            </div>
          </div>
        </div>
      </div>

      {/* ── Right form panel ── */}
      <div className="flex-1 flex flex-col bg-background">
        <div className="lg:hidden flex items-center gap-2 p-5 border-b border-border">
          <div className="h-8 w-8 rounded-lg bg-primary flex items-center justify-center">
            <span className="text-primary-foreground font-serif font-bold">L</span>
          </div>
          <span className="font-bold text-foreground">Ledgr</span>
        </div>

        <div className="flex-1 flex items-center justify-center p-6 sm:p-10">
          <div className="w-full max-w-md">
            {/* Tab switcher */}
            <div className="flex rounded-xl border border-border bg-muted/40 p-1 mb-8">
              {(['login', 'register'] as const).map(m => (
                <button key={m} type="button" onClick={() => setMode(m)}
                  className={`flex-1 py-2 text-sm font-semibold rounded-lg transition-all duration-200 ${
                    mode === m ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  {m === 'login' ? 'Sign In' : 'Create Account'}
                </button>
              ))}
            </div>

            <AnimatePresence mode="wait">
              {mode === 'login' ? (
                <motion.div key="login" initial={{ opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -16 }} transition={{ duration: 0.2 }}>
                  <div className="mb-6">
                    <h2 className="text-2xl font-bold text-foreground">Welcome back</h2>
                    <p className="text-sm text-muted-foreground mt-1">Sign in to your Ledgr workspace</p>
                  </div>
                  <div className="space-y-2 mb-6">
                    <SocialButton icon={<GoogleIcon />} label="Continue with Google" />
                    <div className="grid grid-cols-2 gap-2">
                      <SocialButton icon={<AppleIcon />} label="Apple" />
                      <SocialButton icon={<PhoneIcon />} label="Phone" />
                    </div>
                  </div>
                  <div className="flex items-center gap-3 mb-6">
                    <div className="flex-1 h-px bg-border" />
                    <span className="text-xs text-muted-foreground font-medium">or with email</span>
                    <div className="flex-1 h-px bg-border" />
                  </div>
                  <LoginForm />
                </motion.div>
              ) : (
                <motion.div key="register" initial={{ opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -16 }} transition={{ duration: 0.2 }}>
                  <div className="mb-6">
                    <h2 className="text-2xl font-bold text-foreground">Create your workspace</h2>
                    <p className="text-sm text-muted-foreground mt-1">Set up Ledgr for your firm — takes under 2 minutes</p>
                  </div>
                  <div className="space-y-2 mb-6">
                    <SocialButton icon={<GoogleIcon />} label="Sign up with Google" />
                  </div>
                  <div className="flex items-center gap-3 mb-6">
                    <div className="flex-1 h-px bg-border" />
                    <span className="text-xs text-muted-foreground font-medium">or with email</span>
                    <div className="flex-1 h-px bg-border" />
                  </div>
                  <RegisterForm />
                </motion.div>
              )}
            </AnimatePresence>

            <p className="text-center text-xs text-muted-foreground mt-6 lg:hidden">
              © 2026 Ledgr Technologies ·{' '}
              <Link to="/privacy" className="hover:text-foreground">Privacy</Link>
              {' · '}
              <Link to="/support" className="hover:text-foreground">Support</Link>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

// ── Icon SVGs ─────────────────────────────────────────────────────────────────
function GoogleIcon() {
  return (
    <svg className="h-4 w-4" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
      <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/>
      <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
      <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/>
      <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
    </svg>
  );
}
function AppleIcon() {
  return (
    <svg className="h-4 w-4" viewBox="0 0 24 24" fill="currentColor">
      <path d="M12.152 6.896c-.948 0-2.415-1.078-3.96-1.04-2.04.027-3.91 1.183-4.961 3.014-2.117 3.675-.546 9.103 1.519 12.09 1.013 1.454 2.208 3.09 3.792 3.039 1.52-.065 2.09-.987 3.935-.987 1.831 0 2.35.987 3.96.948 1.637-.026 2.676-1.48 3.676-2.948 1.156-1.688 1.636-3.325 1.662-3.415-.039-.013-3.182-1.221-3.22-4.857-.026-3.04 2.48-4.494 2.597-4.559-1.429-2.09-3.623-2.324-4.39-2.376-2-.156-3.675 1.09-4.61 1.09zM15.53 3.83c.843-1.012 1.4-2.427 1.245-3.83-1.207.052-2.662.805-3.532 1.818-.78.896-1.454 2.338-1.273 3.714 1.338.104 2.715-.688 3.559-1.701z"/>
    </svg>
  );
}
function PhoneIcon() {
  return (
    <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M22 16.92v3a2 2 0 01-2.18 2 19.79 19.79 0 01-8.63-3.07A19.5 19.5 0 013.1 10.83a19.79 19.79 0 01-3.07-8.67A2 2 0 012 0h3a2 2 0 012 1.72c.127.96.361 1.903.7 2.81a2 2 0 01-.45 2.11L6.09 7.91a16 16 0 006 6l1.27-1.27a2 2 0 012.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0122 14.92z"/>
    </svg>
  );
}
