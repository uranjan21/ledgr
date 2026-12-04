/**
 * LoginPage — fully migrated to @ledgr/ui.
 * No Tailwind, no shadcn. Every visual decision flows through the theme.
 */
import { useState, useCallback } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import styled from 'styled-components';
import {
  Button,
  Input,
  Label,
  Checkbox,
  Stack,
  toast,
} from '@ledgr/ui';
import { Eye, EyeOff, ArrowRight, Sparkles, Building2, ShieldCheck, CheckCircle2, AlertCircle } from 'lucide-react';
import { useAuth } from '@/lib/auth';
import { firstNameOf } from '@/lib/name';
import { api } from '@/api/client';

/* ── Validation ─────────────────────────────────────────────────────── */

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
interface RegisterFields {
  firm_name: string; ca_name: string; email: string;
  password: string; confirm_password: string; agree_terms: boolean;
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

/* ── Styled layout (no Tailwind) ────────────────────────────────────── */

const Page = styled.div`
  display: flex;
  min-height: 100vh;
  background: ${({ theme }) => theme.color.background};
`;

const BrandPanel = styled.aside`
  display: none;
  width: 480px;
  flex-shrink: 0;
  background: ${({ theme }) => theme.palette.teal[800]};
  color: ${({ theme }) => theme.color.primaryForeground};
  position: relative;
  overflow: hidden;
  padding: ${({ theme }) => theme.spacing[10]};
  flex-direction: column;
  justify-content: space-between;

  @media (min-width: ${({ theme }) => theme.breakpoint.lg}) {
    display: flex;
  }

  &::before {
    content: '';
    position: absolute;
    inset: 0;
    background: radial-gradient(ellipse 80% 50% at 50% -20%, rgba(200, 164, 73, 0.25), transparent);
    pointer-events: none;
  }
  &::after {
    content: '';
    position: absolute;
    inset: 0;
    background:
      linear-gradient(to right, rgba(255,255,255,0.04) 1px, transparent 1px),
      linear-gradient(to bottom, rgba(255,255,255,0.04) 1px, transparent 1px);
    background-size: 40px 40px;
    pointer-events: none;
  }
`;

const BrandInner = styled.div`
  position: relative;
  z-index: 1;
  display: flex;
  flex-direction: column;
  height: 100%;
  gap: ${({ theme }) => theme.spacing[10]};
`;

const BrandLogo = styled.div`
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.spacing[3]};
`;

const LogoBadge = styled.div`
  width: 40px;
  height: 40px;
  background: ${({ theme }) => theme.color.accent};
  color: ${({ theme }) => theme.palette.gold[900]};
  border-radius: ${({ theme }) => theme.radii.lg};
  display: flex;
  align-items: center;
  justify-content: center;
  font-family: ${({ theme }) => theme.typography.fontFamily.serif};
  font-size: ${({ theme }) => theme.typography.fontSize.lg};
  font-weight: ${({ theme }) => theme.typography.fontWeight.bold};
  box-shadow: ${({ theme }) => theme.shadow.lg};
`;

const BrandName = styled.span`
  font-size: ${({ theme }) => theme.typography.fontSize.lg};
  font-weight: ${({ theme }) => theme.typography.fontWeight.bold};
  letter-spacing: ${({ theme }) => theme.typography.letterSpacing.tight};
`;

const BetaChip = styled.span`
  margin-left: ${({ theme }) => theme.spacing[1]};
  font-size: 10px;
  font-weight: ${({ theme }) => theme.typography.fontWeight.semibold};
  text-transform: uppercase;
  letter-spacing: ${({ theme }) => theme.typography.letterSpacing.wider};
  padding: 2px 6px;
  border-radius: ${({ theme }) => theme.radii.sm};
  background: ${({ theme }) => theme.color.accent}26;
  color: ${({ theme }) => theme.color.accent};
`;

const BrandBody = styled.div`
  flex: 1;
  display: flex;
  flex-direction: column;
  justify-content: center;
`;

const BrandEyebrow = styled.p`
  color: ${({ theme }) => theme.color.accent};
  font-size: ${({ theme }) => theme.typography.fontSize.xs};
  font-weight: ${({ theme }) => theme.typography.fontWeight.semibold};
  text-transform: uppercase;
  letter-spacing: ${({ theme }) => theme.typography.letterSpacing.wider};
  margin: 0 0 ${({ theme }) => theme.spacing[4]};
`;

const BrandTitle = styled.h1`
  font-family: ${({ theme }) => theme.typography.fontFamily.serif};
  font-size: ${({ theme }) => theme.typography.fontSize['4xl']};
  font-weight: ${({ theme }) => theme.typography.fontWeight.bold};
  line-height: ${({ theme }) => theme.typography.lineHeight.tight};
  margin: 0 0 ${({ theme }) => theme.spacing[5]};
  color: ${({ theme }) => theme.color.primaryForeground};
`;

const BrandLead = styled.p`
  font-size: ${({ theme }) => theme.typography.fontSize.md};
  line-height: ${({ theme }) => theme.typography.lineHeight.relaxed};
  color: ${({ theme }) => theme.palette.teal[100]};
  max-width: 28rem;
  margin: 0;
`;

const FeatureList = styled.ul`
  margin: ${({ theme }) => theme.spacing[10]} 0 0;
  padding: 0;
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.spacing[4]};
`;

const FeatureItem = styled.li`
  display: flex;
  align-items: flex-start;
  gap: ${({ theme }) => theme.spacing[3]};
`;

const FeatureIcon = styled.div`
  width: 28px;
  height: 28px;
  flex-shrink: 0;
  border-radius: ${({ theme }) => theme.radii.md};
  background: ${({ theme }) => theme.color.accent}26;
  color: ${({ theme }) => theme.color.accent};
  display: flex;
  align-items: center;
  justify-content: center;
  & svg { width: 14px; height: 14px; }
`;

const FeatureText = styled.p`
  margin: 0;
  font-size: ${({ theme }) => theme.typography.fontSize.base};
  color: ${({ theme }) => theme.palette.teal[100]};
`;

const BrandFooter = styled.div`
  position: relative;
  z-index: 1;
  font-size: 11px;
  color: ${({ theme }) => theme.palette.teal[200]}80;
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.spacing[1]};

  a {
    color: inherit;
    text-decoration: none;
    margin-right: ${({ theme }) => theme.spacing[3]};
    transition: color ${({ theme }) => theme.motion.duration.fast} ${({ theme }) => theme.motion.easing.standard};
  }
  a:hover { color: ${({ theme }) => theme.palette.teal[100]}; }
`;

const FormPanel = styled.section`
  flex: 1;
  display: flex;
  flex-direction: column;
`;

const MobileLogo = styled.div`
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.spacing[2]};
  padding: ${({ theme }) => theme.spacing[5]};
  border-bottom: 1px solid ${({ theme }) => theme.color.border};

  @media (min-width: ${({ theme }) => theme.breakpoint.lg}) {
    display: none;
  }
`;

const MobileLogoBadge = styled.div`
  width: 32px;
  height: 32px;
  background: ${({ theme }) => theme.color.primary};
  color: ${({ theme }) => theme.color.primaryForeground};
  border-radius: ${({ theme }) => theme.radii.md};
  display: flex;
  align-items: center;
  justify-content: center;
  font-family: ${({ theme }) => theme.typography.fontFamily.serif};
  font-weight: ${({ theme }) => theme.typography.fontWeight.bold};
`;

const FormBody = styled.div`
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: ${({ theme }) => `${theme.spacing[6]} ${theme.spacing[6]}`};

  @media (min-width: ${({ theme }) => theme.breakpoint.sm}) {
    padding: ${({ theme }) => theme.spacing[10]};
  }
`;

const FormCol = styled.div`
  width: 100%;
  max-width: 28rem;
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.spacing[6]};
`;

const FormHeading = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.spacing[1]};
`;
const FormTitle = styled.h2`
  font-family: ${({ theme }) => theme.typography.fontFamily.serif};
  font-size: ${({ theme }) => theme.typography.fontSize['2xl']};
  font-weight: ${({ theme }) => theme.typography.fontWeight.bold};
  color: ${({ theme }) => theme.color.foreground};
  margin: 0;
`;
const FormSubtitle = styled.p`
  font-size: ${({ theme }) => theme.typography.fontSize.base};
  color: ${({ theme }) => theme.color.mutedForeground};
  margin: 0;
`;

const Divider = styled.div`
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.spacing[3]};
  margin: ${({ theme }) => theme.spacing[3]} 0;

  &::before, &::after {
    content: '';
    flex: 1;
    height: 1px;
    background: ${({ theme }) => theme.color.border};
  }
`;

const DividerText = styled.span`
  font-size: ${({ theme }) => theme.typography.fontSize.xs};
  font-weight: ${({ theme }) => theme.typography.fontWeight.medium};
  color: ${({ theme }) => theme.color.mutedForeground};
`;

const SocialBtn = styled.button`
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: ${({ theme }) => theme.spacing[2]};
  width: 100%;
  height: 40px;
  font-size: ${({ theme }) => theme.typography.fontSize.base};
  font-weight: ${({ theme }) => theme.typography.fontWeight.medium};
  color: ${({ theme }) => theme.color.mutedForeground};
  background: ${({ theme }) => theme.color.card};
  border: 1px solid ${({ theme }) => theme.color.border};
  border-radius: ${({ theme }) => theme.radii.lg};
  opacity: 0.5;
  cursor: not-allowed;
`;

const SoonChip = styled.span`
  position: absolute;
  right: 8px;
  top: 50%;
  transform: translateY(-50%);
  font-size: 9px;
  font-weight: ${({ theme }) => theme.typography.fontWeight.medium};
  letter-spacing: ${({ theme }) => theme.typography.letterSpacing.wide};
  text-transform: uppercase;
  padding: 2px 6px;
  border-radius: ${({ theme }) => theme.radii.sm};
  background: ${({ theme }) => theme.color.muted};
  color: ${({ theme }) => theme.color.mutedForeground};
`;

/* ── Auth tab switcher ──────────────────────────────────────────────── */
const AuthTabsRoot = styled.div`
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 4px;
  padding: 4px;
  background: ${({ theme }) => theme.color.muted};
  border-radius: ${({ theme }) => theme.radii.xl};
  border: 1px solid ${({ theme }) => theme.color.border};
`;

const AuthTabBtn = styled.button<{ $active: boolean }>`
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  height: 40px;
  font-size: ${({ theme }) => theme.typography.fontSize.base};
  font-weight: ${({ $active, theme }) => ($active ? theme.typography.fontWeight.semibold : theme.typography.fontWeight.medium)};
  font-family: ${({ theme }) => theme.typography.fontFamily.sans};
  border-radius: ${({ theme }) => theme.radii.lg};
  border: none;
  cursor: pointer;
  transition:
    background ${({ theme }) => theme.motion.duration.fast} ${({ theme }) => theme.motion.easing.standard},
    color ${({ theme }) => theme.motion.duration.fast} ${({ theme }) => theme.motion.easing.standard},
    box-shadow ${({ theme }) => theme.motion.duration.fast} ${({ theme }) => theme.motion.easing.standard};

  background: ${({ $active, theme }) => ($active ? theme.color.primary : 'transparent')};
  color: ${({ $active, theme }) => ($active ? theme.color.primaryForeground : theme.color.mutedForeground)};
  box-shadow: ${({ $active, theme }) => ($active ? theme.shadow.sm : 'none')};

  &:focus-visible {
    outline: 2px solid ${({ theme }) => theme.color.ring};
    outline-offset: 2px;
  }

  &:hover:not([data-active='true']) {
    background: ${({ theme }) => theme.color.card};
    color: ${({ theme }) => theme.color.foreground};
  }
`;

const FormField = styled.div`
  display: flex;
  flex-direction: column;
  gap: 6px;
`;

const FieldError = styled.p`
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.spacing[1]};
  margin: 0;
  font-size: ${({ theme }) => theme.typography.fontSize.xs};
  color: ${({ theme }) => theme.color.destructive};

  & svg { width: 12px; height: 12px; flex-shrink: 0; }
`;

const ServerError = styled.div`
  display: flex;
  align-items: flex-start;
  gap: ${({ theme }) => theme.spacing[2]};
  padding: ${({ theme }) => `${theme.spacing[2]} ${theme.spacing[3]}`};
  background: ${({ theme }) => theme.color.destructive}1A;
  border: 1px solid ${({ theme }) => theme.color.destructive}33;
  border-radius: ${({ theme }) => theme.radii.md};
  font-size: ${({ theme }) => theme.typography.fontSize.base};
  color: ${({ theme }) => theme.color.destructive};

  & svg { width: 16px; height: 16px; flex-shrink: 0; margin-top: 2px; }
`;

const PwdInputWrap = styled.div`
  position: relative;
`;

const ShowToggle = styled.button`
  position: absolute;
  right: 8px;
  top: 50%;
  transform: translateY(-50%);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 6px;
  border-radius: ${({ theme }) => theme.radii.sm};
  color: ${({ theme }) => theme.color.mutedForeground};
  background: transparent;
  cursor: pointer;

  &:hover { color: ${({ theme }) => theme.color.foreground}; background: ${({ theme }) => theme.color.muted}; }
  &:focus-visible { outline: 2px solid ${({ theme }) => theme.color.ring}; outline-offset: 2px; }
  & svg { width: 16px; height: 16px; }
`;

const StrengthBars = styled.div`
  display: flex;
  gap: 4px;
  margin-top: 6px;
`;

const StrengthBar = styled.div<{ $color: string; $active: boolean }>`
  height: 4px;
  flex: 1;
  border-radius: 9999px;
  background: ${({ $color, $active, theme }) => ($active ? $color : theme.color.border)};
  transition: background ${({ theme }) => theme.motion.duration.normal} ${({ theme }) => theme.motion.easing.standard};
`;

const StrengthRow = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-top: 6px;
`;

const StrengthChecks = styled.div`
  display: flex;
  flex-wrap: wrap;
  column-gap: ${({ theme }) => theme.spacing[3]};
  row-gap: 2px;
`;

const StrengthCheck = styled.span<{ $ok: boolean }>`
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 10px;
  color: ${({ theme, $ok }) => ($ok ? theme.color.success : theme.color.mutedForeground)};
  & svg { width: 10px; height: 10px; }
`;

const StrengthLabel = styled.span<{ $color: string }>`
  font-size: 11px;
  font-weight: ${({ theme }) => theme.typography.fontWeight.semibold};
  color: ${({ $color }) => $color};
`;

const FineCopy = styled.p`
  font-size: ${({ theme }) => theme.typography.fontSize.xs};
  color: ${({ theme }) => theme.color.mutedForeground};
  line-height: ${({ theme }) => theme.typography.lineHeight.snug};
  margin: 0;

  a { color: ${({ theme }) => theme.color.primary}; text-decoration: none; }
  a:hover { text-decoration: underline; }
`;

const MobileFooter = styled.p`
  text-align: center;
  font-size: ${({ theme }) => theme.typography.fontSize.xs};
  color: ${({ theme }) => theme.color.mutedForeground};
  margin-top: ${({ theme }) => theme.spacing[6]};

  a { color: inherit; text-decoration: none; }
  a:hover { color: ${({ theme }) => theme.color.foreground}; }

  @media (min-width: ${({ theme }) => theme.breakpoint.lg}) {
    display: none;
  }
`;

/* ── Components ─────────────────────────────────────────────────────── */

function PasswordStrength({ password }: { password: string }) {
  if (!password) return null;
  const checks = [
    { label: '8+ chars',  ok: password.length >= 8 },
    { label: 'Uppercase', ok: /[A-Z]/.test(password) },
    { label: 'Number',    ok: /[0-9]/.test(password) },
    { label: 'Symbol',    ok: /[^A-Za-z0-9]/.test(password) },
  ];
  const score = checks.filter(c => c.ok).length;
  const colors = ['#ef4444', '#ef4444', '#f59e0b', '#eab308', '#22c55e'];
  const labels = ['', 'Weak', 'Fair', 'Good', 'Strong'];
  const color = colors[score];
  return (
    <div>
      <StrengthBars>
        {[1, 2, 3, 4].map(i => (
          <StrengthBar key={i} $color={color} $active={i <= score} />
        ))}
      </StrengthBars>
      <StrengthRow>
        <StrengthChecks>
          {checks.map(c => (
            <StrengthCheck key={c.label} $ok={c.ok}>
              <CheckCircle2 />{c.label}
            </StrengthCheck>
          ))}
        </StrengthChecks>
        {score > 0 && <StrengthLabel $color={color}>{labels[score]}</StrengthLabel>}
      </StrengthRow>
    </div>
  );
}

interface PasswordInputProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'size'> {
  invalid?: boolean;
  id: string;
}
function PasswordInput({ invalid, id, ...rest }: PasswordInputProps) {
  const [show, setShow] = useState(false);
  return (
    <PwdInputWrap>
      <Input
        id={id}
        size="lg"
        invalid={invalid}
        {...rest}
        type={show ? 'text' : 'password'}
        style={{ paddingRight: 40 }}
      />
      <ShowToggle
        type="button"
        onClick={() => setShow(s => !s)}
        aria-label={show ? 'Hide password' : 'Show password'}
      >
        {show ? <EyeOff /> : <Eye />}
      </ShowToggle>
    </PwdInputWrap>
  );
}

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
    const newErrors = { email: validateEmail(email), password: validatePassword(password) };
    setErrors(newErrors);
    if (newErrors.email || newErrors.password) return;

    setLoading(true);
    setServerError('');
    try {
      const res = await api.post<{ access_token: string; user_id: string; firm_id: string; role: string; name: string; email: string }>(
        '/auth/login', { email: email.trim(), password }
      );
      login(res);
      toast.success('Signed in', { description: `Welcome back, ${firstNameOf(res.name)}` });
      navigate('/');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Invalid credentials. Please try again.';
      setServerError(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} noValidate>
      <Stack gap={4}>
        <FormField>
          <Label htmlFor="login-email" required>Email address</Label>
          <Input
            id="login-email"
            type="email"
            value={email}
            onChange={e => { setEmail(e.target.value); setErrors(p => ({ ...p, email: '' })); }}
            autoComplete="email"
            placeholder="you@yourfirm.com"
            invalid={!!errors.email}
            size="lg"
            aria-describedby={errors.email ? 'login-email-error' : undefined}
          />
          <AnimatePresence>
            {errors.email && (
              <motion.div initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }}>
                <FieldError id="login-email-error" role="alert">
                  <AlertCircle />{errors.email}
                </FieldError>
              </motion.div>
            )}
          </AnimatePresence>
        </FormField>

        <FormField>
          <Label htmlFor="login-password" required>Password</Label>
          <PasswordInput
            id="login-password"
            value={password}
            onChange={e => { setPassword(e.target.value); setErrors(p => ({ ...p, password: '' })); }}
            autoComplete="current-password"
            placeholder="Enter your password"
            invalid={!!errors.password}
            aria-describedby={errors.password ? 'login-password-error' : undefined}
          />
          <AnimatePresence>
            {errors.password && (
              <motion.div initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }}>
                <FieldError id="login-password-error" role="alert">
                  <AlertCircle />{errors.password}
                </FieldError>
              </motion.div>
            )}
          </AnimatePresence>
        </FormField>

        {serverError && (
          <motion.div initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }}>
            <ServerError role="alert"><AlertCircle />{serverError}</ServerError>
          </motion.div>
        )}

        <Button
          type="submit"
          size="lg"
          fullWidth
          loading={loading}
          endIcon={!loading && <ArrowRight />}
        >
          {loading ? 'Signing in…' : 'Sign In'}
        </Button>
      </Stack>
    </form>
  );
}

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
      toast.success('Workspace created', { description: 'Welcome to Ledgr!' });
      navigate('/');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Registration failed. Please try again.';
      setServerError(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} noValidate>
      <Stack gap={4}>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
          <FormField>
            <Label htmlFor="reg-firm" required>Firm Name</Label>
            <Input
              id="reg-firm"
              value={fields.firm_name}
              onChange={e => set('firm_name', e.target.value)}
              placeholder="Sharma & Associates"
              invalid={!!errors.firm_name}
              size="lg"
            />
            {errors.firm_name && <FieldError role="alert"><AlertCircle />{errors.firm_name}</FieldError>}
          </FormField>
          <FormField>
            <Label htmlFor="reg-name" required>Your Name</Label>
            <Input
              id="reg-name"
              value={fields.ca_name}
              onChange={e => set('ca_name', e.target.value)}
              placeholder="CA Rajesh Sharma"
              invalid={!!errors.ca_name}
              size="lg"
            />
            {errors.ca_name && <FieldError role="alert"><AlertCircle />{errors.ca_name}</FieldError>}
          </FormField>
        </div>

        <FormField>
          <Label htmlFor="reg-email" required>Work Email</Label>
          <Input
            id="reg-email"
            type="email"
            value={fields.email}
            onChange={e => set('email', e.target.value)}
            autoComplete="email"
            placeholder="ca@yourfirm.com"
            invalid={!!errors.email}
            size="lg"
          />
          {errors.email && <FieldError role="alert"><AlertCircle />{errors.email}</FieldError>}
        </FormField>

        <FormField>
          <Label htmlFor="reg-password" required>Password</Label>
          <PasswordInput
            id="reg-password"
            value={fields.password}
            onChange={e => set('password', e.target.value)}
            autoComplete="new-password"
            placeholder="Create a strong password"
            invalid={!!errors.password}
          />
          <PasswordStrength password={fields.password} />
          {errors.password && <FieldError role="alert"><AlertCircle />{errors.password}</FieldError>}
        </FormField>

        <FormField>
          <Label htmlFor="reg-confirm" required>Confirm Password</Label>
          <PasswordInput
            id="reg-confirm"
            value={fields.confirm_password}
            onChange={e => set('confirm_password', e.target.value)}
            autoComplete="new-password"
            placeholder="Repeat your password"
            invalid={!!errors.confirm_password}
          />
          {errors.confirm_password && <FieldError role="alert"><AlertCircle />{errors.confirm_password}</FieldError>}
        </FormField>

        <FormField>
          <label style={{ display: 'flex', alignItems: 'flex-start', gap: 10, cursor: 'pointer' }}>
            <Checkbox
              checked={fields.agree_terms}
              onChange={e => set('agree_terms', e.target.checked)}
              size="md"
            />
            <FineCopy style={{ marginTop: 1 }}>
              I agree to Ledgr's{' '}
              <Link to="/privacy" target="_blank">Privacy Policy</Link>{' '}and{' '}
              <Link to="/privacy#terms" target="_blank">Terms of Service</Link>
            </FineCopy>
          </label>
          {errors.agree_terms && <FieldError role="alert"><AlertCircle />{errors.agree_terms}</FieldError>}
        </FormField>

        {serverError && (
          <motion.div initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }}>
            <ServerError role="alert"><AlertCircle />{serverError}</ServerError>
          </motion.div>
        )}

        <Button
          type="submit"
          size="lg"
          fullWidth
          loading={loading}
          endIcon={!loading && <ArrowRight />}
        >
          {loading ? 'Creating workspace…' : 'Create Workspace'}
        </Button>
      </Stack>
    </form>
  );
}

/* ── Page ───────────────────────────────────────────────────────────── */

export function LoginPage() {
  // The URL is the single source of truth for which tab is shown, so the address
  // bar and the form never disagree:
  //   /login                -> Sign In
  //   /login?mode=register  -> Create Account  (landing "Start free" links here)
  // Tab clicks update the query param (replace, so back-button isn't polluted),
  // which re-derives `mode` — no stale state when navigating within the SPA.
  const [params, setParams] = useSearchParams();
  const mode: 'login' | 'register' = params.get('mode') === 'register' ? 'register' : 'login';
  const setMode = (next: 'login' | 'register') =>
    setParams(next === 'register' ? { mode: 'register' } : {}, { replace: true });

  return (
    <Page>
      <BrandPanel>
        <BrandInner>
          <BrandLogo>
            <LogoBadge>L</LogoBadge>
            <div>
              <BrandName>Ledgr</BrandName>
              <BetaChip>Beta</BetaChip>
            </div>
          </BrandLogo>

          <BrandBody>
            <BrandEyebrow>Practice Management</BrandEyebrow>
            <BrandTitle>Your entire CA<br />practice, unified.</BrandTitle>
            <BrandLead>
              Clients, compliance deadlines, documents, tasks and billing — every part of the practice in one place.
            </BrandLead>
            <FeatureList>
              {[
                { Icon: Sparkles,    text: 'Clients send documents over WhatsApp, straight into your review queue' },
                { Icon: ShieldCheck, text: 'Role-based access for owner, maintainer and staff' },
                { Icon: Building2,   text: 'Multi-client compliance calendar for GST, TDS, ITR & ROC' },
              ].map(({ Icon, text }) => (
                <FeatureItem key={text}>
                  <FeatureIcon><Icon /></FeatureIcon>
                  <FeatureText>{text}</FeatureText>
                </FeatureItem>
              ))}
            </FeatureList>
          </BrandBody>
        </BrandInner>

        <BrandFooter>
          <p>© 2026 Ledgr Technologies Pvt. Ltd. · All rights reserved.</p>
          <div>
            <Link to="/privacy">Privacy Policy</Link>
            <Link to="/support">Support</Link>
          </div>
        </BrandFooter>
      </BrandPanel>

      <FormPanel>
        <MobileLogo>
          <MobileLogoBadge>L</MobileLogoBadge>
          <strong>Ledgr</strong>
        </MobileLogo>

        <FormBody>
          <FormCol>
            <AuthTabsRoot role="tablist" aria-label="Authentication mode">
              <AuthTabBtn
                type="button"
                role="tab"
                $active={mode === 'login'}
                data-active={mode === 'login' || undefined}
                aria-selected={mode === 'login'}
                onClick={() => setMode('login')}
              >
                Sign In
              </AuthTabBtn>
              <AuthTabBtn
                type="button"
                role="tab"
                $active={mode === 'register'}
                data-active={mode === 'register' || undefined}
                aria-selected={mode === 'register'}
                onClick={() => setMode('register')}
              >
                Create Account
              </AuthTabBtn>
            </AuthTabsRoot>

            <AnimatePresence mode="wait">
              {mode === 'login' ? (
                <motion.div key="login" initial={{ opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -16 }} transition={{ duration: 0.2 }}>
                  <Stack gap={5}>
                    <FormHeading>
                      <FormTitle>Welcome back</FormTitle>
                      <FormSubtitle>Sign in to your Ledgr workspace</FormSubtitle>
                    </FormHeading>
                    <Stack gap={2}>
                      <SocialBtn type="button" disabled>
                        <GoogleIcon /> Continue with Google <SoonChip>Soon</SoonChip>
                      </SocialBtn>
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                        <SocialBtn type="button" disabled><AppleIcon />Apple<SoonChip>Soon</SoonChip></SocialBtn>
                        <SocialBtn type="button" disabled><PhoneIcon />Phone<SoonChip>Soon</SoonChip></SocialBtn>
                      </div>
                    </Stack>
                    <Divider><DividerText>or with email</DividerText></Divider>
                    <LoginForm />
                  </Stack>
                </motion.div>
              ) : (
                <motion.div key="register" initial={{ opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -16 }} transition={{ duration: 0.2 }}>
                  <Stack gap={5}>
                    <FormHeading>
                      <FormTitle>Create your workspace</FormTitle>
                      <FormSubtitle>Set up Ledgr for your firm — takes under 2 minutes</FormSubtitle>
                    </FormHeading>
                    <SocialBtn type="button" disabled>
                      <GoogleIcon /> Sign up with Google <SoonChip>Soon</SoonChip>
                    </SocialBtn>
                    <Divider><DividerText>or with email</DividerText></Divider>
                    <RegisterForm />
                  </Stack>
                </motion.div>
              )}
            </AnimatePresence>

            <MobileFooter>
              © 2026 Ledgr Technologies ·{' '}
              <Link to="/privacy">Privacy</Link>
              {' · '}
              <Link to="/support">Support</Link>
            </MobileFooter>
          </FormCol>
        </FormBody>
      </FormPanel>
    </Page>
  );
}

/* ── Icon SVGs (unchanged) ──────────────────────────────────────────── */

function GoogleIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4" />
      <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853" />
      <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05" />
      <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335" />
    </svg>
  );
}
function AppleIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M12.152 6.896c-.948 0-2.415-1.078-3.96-1.04-2.04.027-3.91 1.183-4.961 3.014-2.117 3.675-.546 9.103 1.519 12.09 1.013 1.454 2.208 3.09 3.792 3.039 1.52-.065 2.09-.987 3.935-.987 1.831 0 2.35.987 3.96.948 1.637-.026 2.676-1.48 3.676-2.948 1.156-1.688 1.636-3.325 1.662-3.415-.039-.013-3.182-1.221-3.22-4.857-.026-3.04 2.48-4.494 2.597-4.559-1.429-2.09-3.623-2.324-4.39-2.376-2-.156-3.675 1.09-4.61 1.09zM15.53 3.83c.843-1.012 1.4-2.427 1.245-3.83-1.207.052-2.662.805-3.532 1.818-.78.896-1.454 2.338-1.273 3.714 1.338.104 2.715-.688 3.559-1.701z" />
    </svg>
  );
}
function PhoneIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path d="M22 16.92v3a2 2 0 01-2.18 2 19.79 19.79 0 01-8.63-3.07A19.5 19.5 0 013.1 10.83a19.79 19.79 0 01-3.07-8.67A2 2 0 012 0h3a2 2 0 012 1.72c.127.96.361 1.903.7 2.81a2 2 0 01-.45 2.11L6.09 7.91a16 16 0 006 6l1.27-1.27a2 2 0 012.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0122 14.92z" />
    </svg>
  );
}
