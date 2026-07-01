/**
 * WhatsAppSettings — the firm's WhatsApp connection, in the global Settings page.
 *
 * Each firm connects its OWN number (Embedded Signup one-click, or manual Meta
 * Cloud API credentials). Secrets are encrypted server-side and never returned.
 */
import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import styled from 'styled-components';
import {
  Card, CardHeader, CardTitle, Button, Badge, Input, Label, Switch, Stack, toast,
} from '@ledgr/ui';
import { ShieldCheck, Plug, Copy, ChevronDown } from 'lucide-react';
import { api } from '@/api/client';

interface WaConfig {
  enabled: boolean;
  provider: string;
  phone_number_id: string | null;
  business_number: string | null;
  waba_id: string | null;
  auto_send_reminders: boolean;
  connected: boolean;
  access_token_last4: string | null;
  app_secret_set: boolean;
  verify_token: string | null;
  webhook_path: string;
  embedded_signup_available: boolean;
  meta_app_id: string | null;
  meta_config_id: string | null;
}

/** Lazy-load the Facebook JS SDK once, init with the firm-app id, resolve when ready. */
function loadFacebookSdk(appId: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const w = window as unknown as { FB?: unknown; fbAsyncInit?: () => void };
    if (w.FB) return resolve();
    if (document.getElementById('facebook-jssdk')) {
      const t = setInterval(() => { if (w.FB) { clearInterval(t); resolve(); } }, 100);
      setTimeout(() => { clearInterval(t); w.FB ? resolve() : reject(new Error('FB SDK timeout')); }, 8000);
      return;
    }
    w.fbAsyncInit = () => {
      (w.FB as { init: (o: object) => void }).init({ appId, autoLogAppEvents: true, xfbml: false, version: 'v21.0' });
      resolve();
    };
    const s = document.createElement('script');
    s.id = 'facebook-jssdk';
    s.src = 'https://connect.facebook.net/en_US/sdk.js';
    s.async = true; s.defer = true; s.crossOrigin = 'anonymous';
    s.onerror = () => reject(new Error('Failed to load FB SDK'));
    document.body.appendChild(s);
  });
}

/* ── Styled ───────────────────────────────────────────────────────────── */
const ConfigGrid = styled.div`display: grid; gap: ${({ theme }) => theme.spacing[4]}; max-width: 560px;`;
const ConfigRow = styled.div`display: flex; align-items: center; justify-content: space-between; gap: ${({ theme }) => theme.spacing[3]};`;
const ConnPanel = styled.div<{ $connected: boolean }>`
  border: 1px solid ${({ theme, $connected }) => ($connected ? theme.color.success + '66' : theme.color.border)};
  background: ${({ theme, $connected }) => ($connected ? theme.color.success + '0d' : theme.color.muted + '40')};
  border-radius: ${({ theme }) => theme.radii.lg};
  padding: ${({ theme }) => theme.spacing[4]};
  display: grid;
  gap: ${({ theme }) => theme.spacing[3]};
`;
const ConnHead = styled.div`display: flex; align-items: center; justify-content: space-between; gap: ${({ theme }) => theme.spacing[3]};`;
const Mono = styled.code`
  font-family: ${({ theme }) => theme.typography.fontFamily.mono};
  font-size: 12px;
  background: ${({ theme }) => theme.color.muted};
  border: 1px solid ${({ theme }) => theme.color.border};
  border-radius: ${({ theme }) => theme.radii.sm};
  padding: 2px 6px;
  word-break: break-all;
`;
const Disclose = styled.button<{ $open: boolean }>`
  display: flex; align-items: center; gap: ${({ theme }) => theme.spacing[2]};
  width: 100%;
  background: none; border: none; cursor: pointer; padding: ${({ theme }) => theme.spacing[2]} 0;
  font-size: 13px; font-weight: 600; color: ${({ theme }) => theme.color.foreground};
  & svg { width: 15px; height: 15px; transition: transform 150ms ease; transform: rotate(${({ $open }) => ($open ? '180deg' : '0')}); }
`;
const FieldGrid = styled.div`display: grid; gap: ${({ theme }) => theme.spacing[3]}; padding-top: ${({ theme }) => theme.spacing[2]};`;
const HelpRow = styled.div`
  display: flex; align-items: center; justify-content: space-between; gap: ${({ theme }) => theme.spacing[2]};
  font-size: 12px; color: ${({ theme }) => theme.color.mutedForeground};
`;
const CopyBtn = styled.button`
  display: inline-flex; align-items: center; gap: 4px; background: none; border: none; cursor: pointer;
  color: ${({ theme }) => theme.color.primary}; font-size: 12px; font-weight: 600; padding: 4px;
  & svg { width: 13px; height: 13px; }
  @media (pointer: coarse) { min-height: 36px; }
`;
const FieldHint = styled.p`margin: 2px 0 0; font-size: 11px; color: ${({ theme }) => theme.color.mutedForeground};`;
const Muted = styled.span`color: ${({ theme }) => theme.color.mutedForeground}; font-weight: 400;`;

/* ── Component ────────────────────────────────────────────────────────── */
export function WhatsAppSettings() {
  const qc = useQueryClient();
  const [showManual, setShowManual] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [creds, setCreds] = useState({ access_token: '', phone_number_id: '', waba_id: '', app_secret: '', verify_token: '' });

  const { data: config } = useQuery<WaConfig>({ queryKey: ['wa-config'], queryFn: () => api.get('/whatsapp/config') });
  const saveConfig = useMutation({
    mutationFn: (patch: Partial<WaConfig>) => api.put('/whatsapp/config', patch),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['wa-config'] }); toast.success('WhatsApp settings saved'); },
  });

  const openManual = () => {
    setCreds({
      access_token: '', app_secret: '',
      phone_number_id: config?.phone_number_id ?? '',
      waba_id: config?.waba_id ?? '',
      verify_token: config?.verify_token ?? '',
    });
    setShowManual(true);
  };
  const saveCreds = () => {
    const patch: Record<string, string | null> = {
      phone_number_id: creds.phone_number_id || null,
      waba_id: creds.waba_id || null,
      verify_token: creds.verify_token || null,
    };
    if (creds.access_token) patch.access_token = creds.access_token;
    if (creds.app_secret) patch.app_secret = creds.app_secret;
    saveConfig.mutate(patch as Partial<WaConfig>, {
      onSuccess: () => setCreds(c => ({ ...c, access_token: '', app_secret: '' })),
    });
  };

  const copy = (text: string, label: string) => {
    navigator.clipboard?.writeText(text).then(() => toast.success(`${label} copied`)).catch(() => {});
  };
  const webhookUrl = config ? `${window.location.origin}${config.webhook_path}` : '';

  const launchEmbeddedSignup = async () => {
    if (!config?.meta_app_id) return;
    setConnecting(true);
    try {
      await loadFacebookSdk(config.meta_app_id);
      type FBLoginResponse = { authResponse?: { code?: string } };
      type FBOptions = { config_id?: string; response_type: string; override_default_response_type: boolean; scope: string; };
      type FacebookSDK = { login: (cb: (r: FBLoginResponse) => void, opts: FBOptions) => void };
      
      const FB = (window as unknown as { FB?: FacebookSDK }).FB;
      if (!FB) throw new Error('Facebook SDK failed to load');
      let signup: { phone_number_id?: string; waba_id?: string } = {};
      const onMessage = (e: MessageEvent) => {
        // Only trust messages from Facebook's embedded-signup origin — otherwise
        // any open tab could post a forged phone_number_id/waba_id.
        if (e.origin !== 'https://www.facebook.com') return;
        if (typeof e.data !== 'string') return;
        try {
          const d = JSON.parse(e.data);
          if (d.type === 'WA_EMBEDDED_SIGNUP' && d.event === 'FINISH') {
            signup = { phone_number_id: d.data?.phone_number_id, waba_id: d.data?.waba_id };
          }
        } catch { /* ignore non-JSON messages */ }
      };
      window.addEventListener('message', onMessage);
      FB.login((resp: FBLoginResponse) => {
        window.removeEventListener('message', onMessage);
        const code = resp?.authResponse?.code;
        if (!code) { setConnecting(false); return; }
        api.post('/whatsapp/connect/exchange', { code, ...signup })
          .then(() => { qc.invalidateQueries({ queryKey: ['wa-config'] }); toast.success('WhatsApp connected'); })
          .catch((err: { message?: string }) => toast.error(err?.message || 'Could not connect'))
          .finally(() => setConnecting(false));
      }, {
        config_id: config.meta_config_id || undefined,
        response_type: 'code',
        override_default_response_type: true,
        scope: 'whatsapp_business_management,whatsapp_business_messaging',
      });
    } catch {
      toast.error('Could not start WhatsApp connection');
      setConnecting(false);
    }
  };

  if (!config) return null;

  return (
    <Card>
      <CardHeader>
        <CardTitle><Stack direction="row" align="center" gap={2}><Plug style={{ width: 18, height: 18 }} />WhatsApp Connection</Stack></CardTitle>
      </CardHeader>
      <ConfigGrid>
        <ConnPanel $connected={config.connected}>
          <ConnHead>
            <Stack direction="row" align="center" gap={2}>
              {config.connected
                ? <Badge tone="success" size="sm"><ShieldCheck style={{ width: 12, height: 12, marginRight: 3 }} />Connected</Badge>
                : <Badge tone="neutral" size="sm">Not connected</Badge>}
              {config.connected && config.access_token_last4 && (
                <span style={{ fontSize: 12, color: 'var(--ledgr-muted-foreground)' }}>
                  token ••••{config.access_token_last4}{config.phone_number_id ? ` · #${config.phone_number_id}` : ''}
                </span>
              )}
            </Stack>
          </ConnHead>

          {config.embedded_signup_available ? (
            <Button size="sm" startIcon={<Plug />} loading={connecting} onClick={launchEmbeddedSignup}>
              {config.connected ? 'Reconnect WhatsApp' : 'Connect with WhatsApp'}
            </Button>
          ) : (
            <p style={{ margin: 0, fontSize: 12, color: 'var(--ledgr-muted-foreground)' }}>
              Connect your firm’s own WhatsApp Business number by entering its Meta Cloud API credentials below. Your token is encrypted and never shown again.
            </p>
          )}

          <div>
            <Disclose $open={showManual} type="button" onClick={() => (showManual ? setShowManual(false) : openManual())}>
              <ChevronDown /> {config.embedded_signup_available ? 'Or enter credentials manually' : 'Enter WhatsApp credentials'}
            </Disclose>
            {showManual && (
              <FieldGrid>
                <Stack gap={1}>
                  <Label>Access token {config.connected && <Muted>(leave blank to keep current)</Muted>}</Label>
                  <Input type="password" autoComplete="off" placeholder="EAAG…" value={creds.access_token}
                    onChange={e => setCreds(c => ({ ...c, access_token: e.target.value }))} />
                </Stack>
                <Stack gap={1}>
                  <Label>Phone number ID</Label>
                  <Input placeholder="1029384756" value={creds.phone_number_id}
                    onChange={e => setCreds(c => ({ ...c, phone_number_id: e.target.value }))} />
                  <FieldHint>From Meta → WhatsApp → API Setup. Used to route incoming messages to your firm.</FieldHint>
                </Stack>
                <Stack gap={1}>
                  <Label>WhatsApp Business Account ID <Muted>(optional)</Muted></Label>
                  <Input placeholder="WABA id" value={creds.waba_id}
                    onChange={e => setCreds(c => ({ ...c, waba_id: e.target.value }))} />
                </Stack>
                <Stack gap={1}>
                  <Label>App secret {config.app_secret_set && <Muted>(saved — blank to keep)</Muted>}</Label>
                  <Input type="password" autoComplete="off" placeholder="App secret (for webhook signature)" value={creds.app_secret}
                    onChange={e => setCreds(c => ({ ...c, app_secret: e.target.value }))} />
                </Stack>
                <Stack gap={1}>
                  <Label>Verify token</Label>
                  <Input placeholder="A phrase you choose" value={creds.verify_token}
                    onChange={e => setCreds(c => ({ ...c, verify_token: e.target.value }))} />
                  <FieldHint>You choose this — paste the same value into Meta’s webhook setup.</FieldHint>
                </Stack>
                <Button size="sm" onClick={saveCreds} loading={saveConfig.isPending}>Save credentials</Button>
              </FieldGrid>
            )}
          </div>

          <div style={{ borderTop: '1px solid var(--ledgr-border)', paddingTop: 10 }}>
            <HelpRow>
              <span>Callback URL</span>
              <CopyBtn type="button" onClick={() => copy(webhookUrl, 'Webhook URL')}><Copy /> Copy</CopyBtn>
            </HelpRow>
            <Mono>{webhookUrl}</Mono>
            <FieldHint>Register this in Meta → WhatsApp → Configuration → Webhook (use your server’s public URL in production).</FieldHint>
          </div>
        </ConnPanel>

        <ConfigRow>
          <div>
            <strong style={{ fontSize: 14 }}>Enable WhatsApp</strong>
            <p style={{ margin: '2px 0 0', fontSize: 12, color: 'var(--ledgr-muted-foreground)' }}>Receive documents + send notices/reminders.</p>
          </div>
          <Switch checked={config.enabled} onChange={e => saveConfig.mutate({ enabled: e.target.checked })} />
        </ConfigRow>
        <ConfigRow>
          <div>
            <strong style={{ fontSize: 14 }}>Auto-send reminders</strong>
            <p style={{ margin: '2px 0 0', fontSize: 12, color: 'var(--ledgr-muted-foreground)' }}>Nudge clients on their filing cadence.</p>
          </div>
          <Switch checked={config.auto_send_reminders} onChange={e => saveConfig.mutate({ auto_send_reminders: e.target.checked })} />
        </ConfigRow>
        <Stack gap={1}>
          <Label>Business WhatsApp number <Muted>(display only)</Muted></Label>
          <Input defaultValue={config.business_number ?? ''} placeholder="+91 98765 43210"
            onBlur={e => { if (e.target.value !== (config.business_number ?? '')) saveConfig.mutate({ business_number: e.target.value }); }} />
        </Stack>
        <p style={{ margin: 0, fontSize: 12, color: 'var(--ledgr-muted-foreground)' }}>
          Mode: <strong>{config.provider}</strong>{config.provider === 'mock' && ' — test mode, no real messages sent. Connect above to go live.'}
        </p>
      </ConfigGrid>
    </Card>
  );
}
