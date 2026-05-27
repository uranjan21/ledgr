/**
 * MultiDocAnalysis — fully migrated to @ledgr/ui.
 * Selection toolbar + consolidated report panel.
 */
import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import styled, { keyframes, css } from 'styled-components';
import { Input, Sheet, Button, Badge, Stack } from '@ledgr/ui';
import {
  Sparkles, X, Table, FileText, AlertTriangle,
  ClipboardList, Zap, ChevronDown, ChevronRight, Copy, Check,
} from 'lucide-react';
import { api } from '@/api/client';
import type { Document as Doc } from '@/types';

interface ConsolidatedReport {
  summary: string;
  consolidated_table: Array<{ property: string; value: string; source: string; doc_type: string }>;
  cross_document_insights: string[];
  checklist: Array<{ item: string; status: 'available' | 'missing' | 'needs_verification'; source: string | null }>;
  action_items: Array<{ priority: 'high' | 'medium' | 'low'; action: string; reason: string }>;
  missing_information: string[];
  warnings: string[];
}

interface AnalysisResult {
  report: ConsolidatedReport;
  documents_analyzed: Array<{ id: string; filename: string; type: string }>;
  tokens_used: number;
  purpose: string;
}

const STATUS_META: Record<string, { tone: 'success' | 'destructive' | 'warning'; icon: string }> = {
  available:          { tone: 'success',     icon: '✓' },
  missing:            { tone: 'destructive', icon: '✗' },
  needs_verification: { tone: 'warning',     icon: '?' },
};

const PRIORITY_TONE: Record<string, 'destructive' | 'warning' | 'neutral'> = {
  high: 'destructive', medium: 'warning', low: 'neutral',
};

/* ── Styled ─────────────────────────────────────────────────────────── */

const SectionRoot = styled.div`
  border: 1px solid ${({ theme }) => theme.color.border};
  border-radius: ${({ theme }) => theme.radii.lg};
  overflow: hidden;
`;

const SectionHead = styled.button`
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: ${({ theme }) => `${theme.spacing[3]} ${theme.spacing[4]}`};
  background: ${({ theme }) => theme.color.muted + '80'};
  border: none;
  text-align: left;
  cursor: pointer;
  transition: background-color ${({ theme }) => theme.motion.duration.fast} ${({ theme }) => theme.motion.easing.standard};
  &:hover { background: ${({ theme }) => theme.color.muted}; }
  & svg { width: 16px; height: 16px; color: ${({ theme }) => theme.color.mutedForeground}; }
`;

const SectionTitle = styled.span`
  font-size: ${({ theme }) => theme.typography.fontSize.base};
  font-weight: ${({ theme }) => theme.typography.fontWeight.semibold};
  display: inline-flex;
  align-items: center;
  gap: ${({ theme }) => theme.spacing[2]};
`;

const SectionBody = styled.div`
  padding: ${({ theme }) => `${theme.spacing[3]} ${theme.spacing[4]}`};
  background: ${({ theme }) => theme.color.card};
`;

const CopyBtnRoot = styled.button`
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: ${({ theme }) => theme.typography.fontSize.xs};
  color: ${({ theme }) => theme.color.mutedForeground};
  background: transparent;
  border: none;
  padding: 2px 8px;
  border-radius: ${({ theme }) => theme.radii.sm};
  cursor: pointer;
  transition: all ${({ theme }) => theme.motion.duration.fast} ${({ theme }) => theme.motion.easing.standard};

  &:hover { color: ${({ theme }) => theme.color.foreground}; background: ${({ theme }) => theme.color.muted}; }
  & svg { width: 12px; height: 12px; }
  & .check { color: ${({ theme }) => theme.color.success}; }
`;

const SetupArea = styled.div`
  padding: ${({ theme }) => theme.spacing[5]};
  border-bottom: 1px solid ${({ theme }) => theme.color.border};
  background: ${({ theme }) => theme.color.muted + '30'};
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.spacing[4]};
`;

const SetupEyebrow = styled.p`
  margin: 0 0 ${({ theme }) => theme.spacing[2]};
  font-size: ${({ theme }) => theme.typography.fontSize.xs};
  font-weight: ${({ theme }) => theme.typography.fontWeight.semibold};
  text-transform: uppercase;
  letter-spacing: ${({ theme }) => theme.typography.letterSpacing.wide};
  color: ${({ theme }) => theme.color.mutedForeground};
`;

const DocChip = styled.span`
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: ${({ theme }) => theme.typography.fontSize.xs};
  padding: 6px 10px;
  background: ${({ theme }) => theme.color.card};
  border: 1px solid ${({ theme }) => theme.color.border};
  border-radius: ${({ theme }) => theme.radii.md};
  box-shadow: ${({ theme }) => theme.shadow.xs};

  & strong { font-weight: 500; max-width: 8rem; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  & svg { width: 12px; height: 12px; color: ${({ theme }) => theme.color.mutedForeground}; }
  & .muted { color: ${({ theme }) => theme.color.mutedForeground}; }
`;

const WarnBlock = styled.div`
  display: flex;
  align-items: flex-start;
  gap: ${({ theme }) => theme.spacing[2]};
  background: ${({ theme }) => theme.color.warning + '15'};
  border: 1px solid ${({ theme }) => theme.color.warning + '40'};
  border-radius: ${({ theme }) => theme.radii.md};
  padding: ${({ theme }) => `${theme.spacing[2]} ${theme.spacing[3]}`};
  font-size: ${({ theme }) => theme.typography.fontSize.xs};
  color: ${({ theme }) => theme.color.warning};
`;

const spin = keyframes`from { transform: rotate(0deg); } to { transform: rotate(360deg); }`;

const Spinner = styled.span`
  display: inline-block;
  width: 16px;
  height: 16px;
  border: 2px solid currentColor;
  border-right-color: transparent;
  border-radius: 50%;
  animation: ${spin} 0.6s linear infinite;
`;

const AnalyzeBtn = styled.button`
  width: 100%;
  height: 44px;
  border-radius: ${({ theme }) => theme.radii.lg};
  background: ${({ theme }) => theme.color.primary};
  color: ${({ theme }) => theme.color.primaryForeground};
  border: none;
  font-family: ${({ theme }) => theme.typography.fontFamily.sans};
  font-size: ${({ theme }) => theme.typography.fontSize.base};
  font-weight: ${({ theme }) => theme.typography.fontWeight.semibold};
  display: flex;
  align-items: center;
  justify-content: center;
  gap: ${({ theme }) => theme.spacing[2]};
  cursor: pointer;
  transition: all ${({ theme }) => theme.motion.duration.fast} ${({ theme }) => theme.motion.easing.standard};

  &:hover:not(:disabled) { background: ${({ theme }) => theme.color.primaryHover}; }
  &:disabled { opacity: 0.6; cursor: not-allowed; }
  & svg { width: 16px; height: 16px; }
`;

const Disclaimer = styled.p`
  margin: 0;
  text-align: center;
  font-size: 11px;
  font-style: italic;
  color: ${({ theme }) => theme.color.mutedForeground};
`;

const ResultsArea = styled.div`
  padding: ${({ theme }) => theme.spacing[5]};
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.spacing[3]};
`;

const DataTable = styled.div`
  overflow-x: auto;
  border-radius: ${({ theme }) => theme.radii.md};
  border: 1px solid ${({ theme }) => theme.color.border};

  & table { width: 100%; border-collapse: collapse; font-size: ${({ theme }) => theme.typography.fontSize.base}; }
  & thead { background: ${({ theme }) => theme.color.muted + '99'}; }
  & th {
    padding: ${({ theme }) => `${theme.spacing[2]} ${theme.spacing[3]}`};
    text-align: left;
    font-size: ${({ theme }) => theme.typography.fontSize.xs};
    font-weight: ${({ theme }) => theme.typography.fontWeight.semibold};
    color: ${({ theme }) => theme.color.mutedForeground};
  }
  & tr { border-top: 1px solid ${({ theme }) => theme.color.border}; transition: background-color ${({ theme }) => theme.motion.duration.fast} ${({ theme }) => theme.motion.easing.standard}; }
  & tr:hover { background: ${({ theme }) => theme.color.muted + '30'}; }
  & td { padding: ${({ theme }) => `${theme.spacing[2]} ${theme.spacing[3]}`}; }
  & .prop { font-weight: 500; font-size: 12px; text-transform: capitalize; }
  & .val { font-weight: 600; }
  & .src { font-size: 12px; color: ${({ theme }) => theme.color.mutedForeground}; max-width: 8rem; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
`;

const StatusBadge = styled.span<{ $tone: 'success' | 'destructive' | 'warning' }>`
  font-size: ${({ theme }) => theme.typography.fontSize.xs};
  padding: 2px 8px;
  border-radius: ${({ theme }) => theme.radii.sm};
  font-weight: 600;
  flex-shrink: 0;
  ${({ theme, $tone }) => css`
    background: ${theme.color[$tone] + '15'};
    color: ${theme.color[$tone]};
  `}
`;

const ChecklistRow = styled.div`
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 6px 0;
  border-bottom: 1px solid ${({ theme }) => theme.color.border};
  &:last-child { border-bottom: none; }
`;

const Toolbar = styled.div`
  position: fixed;
  bottom: ${({ theme }) => theme.spacing[6]};
  left: 50%;
  transform: translateX(-50%);
  z-index: 30;
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.spacing[3]};
  background: ${({ theme }) => theme.color.foreground};
  color: ${({ theme }) => theme.color.background};
  border-radius: ${({ theme }) => theme.radii['2xl']};
  padding: ${({ theme }) => `${theme.spacing[3]} ${theme.spacing[4]}`};
  box-shadow: 0 20px 50px rgba(0, 0, 0, 0.3);
`;

const ToolbarSep = styled.div`
  width: 1px;
  height: 16px;
  background: ${({ theme }) => theme.color.background + '4D'};
`;

const AnalyzeTogetherBtn = styled.button`
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: ${({ theme }) => theme.typography.fontSize.base};
  font-weight: ${({ theme }) => theme.typography.fontWeight.semibold};
  background: ${({ theme }) => theme.color.accent};
  color: ${({ theme }) => theme.palette.gold[900]};
  padding: 6px 12px;
  border-radius: ${({ theme }) => theme.radii.lg};
  border: none;
  cursor: pointer;
  transition: background-color ${({ theme }) => theme.motion.duration.fast} ${({ theme }) => theme.motion.easing.standard};

  &:hover { background: ${({ theme }) => theme.palette.gold[400]}; }
  & svg { width: 14px; height: 14px; }
`;

const ClearBtn = styled.button`
  background: transparent;
  border: none;
  color: ${({ theme }) => theme.color.background + '99'};
  cursor: pointer;
  padding: 2px;
  &:hover { color: ${({ theme }) => theme.color.background}; }
  & svg { width: 16px; height: 16px; }
`;

/* ── Section + CopyButton ──────────────────────────────────────────── */

function Section({ title, icon, count, defaultOpen = true, children }: {
  title: string; icon: React.ReactNode; count?: number;
  defaultOpen?: boolean; children: React.ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <SectionRoot>
      <SectionHead type="button" onClick={() => setOpen(o => !o)} aria-expanded={open}>
        <SectionTitle>
          {icon}
          {title}
          {count !== undefined && <Badge tone="primary" size="sm">{count}</Badge>}
        </SectionTitle>
        {open ? <ChevronDown /> : <ChevronRight />}
      </SectionHead>
      {open && <SectionBody>{children}</SectionBody>}
    </SectionRoot>
  );
}

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <CopyBtnRoot type="button" onClick={() => { navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 1500); }}>
      {copied ? <><Check className="check" />Copied</> : <><Copy />Copy</>}
    </CopyBtnRoot>
  );
}

/* ── Analysis Panel ─────────────────────────────────────────────────── */

function AnalysisPanel({ selectedDocs, onClose }: { selectedDocs: Doc[]; onClose: () => void }) {
  const [purpose, setPurpose] = useState('');
  const [result, setResult] = useState<AnalysisResult | null>(null);

  const analyze = useMutation({
    mutationFn: () => api.post<AnalysisResult>('/ai/analyze-documents', {
      document_ids: selectedDocs.map(d => d.id),
      purpose,
    }),
    onSuccess: setResult,
  });

  const report = result?.report;
  const unanalyzed = selectedDocs.filter(d => !d.ai_summary && !d.extracted_fields);

  return (
    <Sheet
      open
      onOpenChange={() => onClose()}
      side="right"
      size="48rem"
      title={<Stack direction="row" align="center" gap={2}><Sparkles style={{ width: 20, height: 20, color: 'var(--ledgr-primary)' }} />Document Analysis Workspace</Stack>}
      description={`${selectedDocs.length} document${selectedDocs.length !== 1 ? 's' : ''} selected for consolidated analysis`}
    >
      <Stack gap={0}>
        <SetupArea>
          <div>
            <SetupEyebrow>Selected Documents</SetupEyebrow>
            <Stack direction="row" gap={2} wrap>
              {selectedDocs.map(d => (
                <DocChip key={d.id}>
                  <FileText />
                  <strong>{d.filename}</strong>
                  {d.doc_class && <span className="muted">· {d.doc_class.replace(/_/g, ' ')}</span>}
                </DocChip>
              ))}
            </Stack>
          </div>

          <Stack gap={1}>
            <label style={{ fontSize: 12, fontWeight: 600 }}>
              What are you working on? <span style={{ fontWeight: 400, color: 'var(--ledgr-muted)' }}>(helps AI focus the analysis)</span>
            </label>
            <Input
              value={purpose}
              onChange={e => setPurpose(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter' && purpose.trim()) analyze.mutate(); }}
              placeholder="e.g. File GSTR-3B for April 2026 · or · Prepare tax audit for FY 2025-26"
            />
          </Stack>

          {unanalyzed.length > 0 && (
            <WarnBlock>
              <span aria-hidden="true">⚠️</span>
              <div>
                <strong>{unanalyzed.length} document{unanalyzed.length !== 1 ? 's' : ''} not yet individually analyzed</strong>{' '}
                ({unanalyzed.map(d => d.filename).join(', ')}). The AI will attempt to read their raw content directly — or run "Analyze" on them first for richer results.
              </div>
            </WarnBlock>
          )}

          <AnalyzeBtn type="button" onClick={() => analyze.mutate()} disabled={analyze.isPending}>
            {analyze.isPending ? (
              <><Spinner /> Analyzing {selectedDocs.length} documents — this may take 20–40s…</>
            ) : (
              <><Sparkles /> Generate Consolidated Report</>
            )}
          </AnalyzeBtn>
          <Disclaimer>AI reads all selected documents together in a single pass. Verify all outputs before filing.</Disclaimer>
        </SetupArea>

        {report && (
          <ResultsArea>
            <Stack direction="row" justify="between" align="center">
              <p style={{ margin: 0, fontSize: 14, fontWeight: 600 }}>
                Report for: <span style={{ color: 'var(--ledgr-primary)' }}>{result?.purpose || 'General Analysis'}</span>
              </p>
              <CopyButton text={JSON.stringify(report, null, 2)} />
            </Stack>

            <Section title="Executive Summary" icon={<FileText style={{ color: 'var(--ledgr-primary)' }} />}>
              <p style={{ margin: 0, fontSize: 14, lineHeight: 1.6, whiteSpace: 'pre-wrap' }}>{report.summary}</p>
              <div style={{ marginTop: 8 }}><CopyButton text={report.summary} /></div>
              {report.cross_document_insights.length > 0 && (
                <Stack gap={1} style={{ marginTop: 12 }}>
                  <SetupEyebrow style={{ margin: 0 }}>Cross-document insights</SetupEyebrow>
                  {report.cross_document_insights.map((ins, i) => (
                    <Stack key={i} direction="row" align="start" gap={2} style={{ fontSize: 14 }}>
                      <span style={{ color: 'var(--ledgr-primary)', marginTop: 2 }}>•</span><span>{ins}</span>
                    </Stack>
                  ))}
                </Stack>
              )}
            </Section>

            {report.consolidated_table.length > 0 && (
              <Section title="Consolidated Data Table" icon={<Table />} count={report.consolidated_table.length}>
                <DataTable>
                  <table>
                    <thead><tr><th>Property</th><th>Value</th><th>Source</th></tr></thead>
                    <tbody>
                      {report.consolidated_table.map((row, i) => (
                        <tr key={i}>
                          <td className="prop">{row.property}</td>
                          <td className="val">{row.value}</td>
                          <td className="src" title={row.source}>{row.source}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </DataTable>
                <div style={{ marginTop: 8 }}>
                  <CopyButton text={report.consolidated_table.map(r => `${r.property}\t${r.value}\t${r.source}`).join('\n')} />
                </div>
              </Section>
            )}

            {report.checklist.length > 0 && (
              <Section title="Information Checklist" icon={<ClipboardList />} count={report.checklist.length}>
                <Stack gap={0}>
                  {report.checklist.map((item, i) => {
                    const meta = STATUS_META[item.status] || STATUS_META.needs_verification;
                    return (
                      <ChecklistRow key={i}>
                        <StatusBadge $tone={meta.tone}>{meta.icon}</StatusBadge>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <p style={{ margin: 0, fontSize: 14 }}>{item.item}</p>
                          {item.source && <p style={{ margin: 0, fontSize: 12, color: 'var(--ledgr-muted)' }}>Source: {item.source}</p>}
                        </div>
                        <StatusBadge $tone={meta.tone} style={{ fontSize: 10 }}>{item.status.replace('_', ' ')}</StatusBadge>
                      </ChecklistRow>
                    );
                  })}
                </Stack>
              </Section>
            )}

            {report.action_items.length > 0 && (
              <Section title="Action Items" icon={<Zap style={{ color: 'var(--ledgr-warning)' }} />} count={report.action_items.length}>
                <Stack gap={0}>
                  {report.action_items.map((item, i) => (
                    <ChecklistRow key={i}>
                      <Badge tone={PRIORITY_TONE[item.priority] ?? 'neutral'} size="sm">{item.priority}</Badge>
                      <div>
                        <p style={{ margin: 0, fontSize: 14, fontWeight: 500 }}>{item.action}</p>
                        <p style={{ margin: 0, fontSize: 12, color: 'var(--ledgr-muted)' }}>{item.reason}</p>
                      </div>
                    </ChecklistRow>
                  ))}
                </Stack>
              </Section>
            )}

            {(report.warnings.length > 0 || report.missing_information.length > 0) && (
              <Section title="Warnings & Missing Data" icon={<AlertTriangle style={{ color: 'var(--ledgr-destructive)' }} />} defaultOpen={false}>
                {report.warnings.length > 0 && (
                  <Stack gap={1} style={{ marginBottom: 12 }}>
                    <SetupEyebrow style={{ margin: 0, color: 'var(--ledgr-destructive)' }}>Warnings</SetupEyebrow>
                    {report.warnings.map((w, i) => (
                      <Stack key={i} direction="row" align="start" gap={1} style={{ fontSize: 14, color: 'var(--ledgr-destructive)' }}>
                        <AlertTriangle style={{ width: 14, height: 14, flexShrink: 0, marginTop: 2 }} />{w}
                      </Stack>
                    ))}
                  </Stack>
                )}
                {report.missing_information.length > 0 && (
                  <Stack gap={1}>
                    <SetupEyebrow style={{ margin: 0 }}>Missing Information</SetupEyebrow>
                    {report.missing_information.map((m, i) => (
                      <Stack key={i} direction="row" align="start" gap={1} style={{ fontSize: 14, color: 'var(--ledgr-muted)' }}>
                        <X style={{ width: 14, height: 14, flexShrink: 0, marginTop: 2, color: 'var(--ledgr-destructive)' }} />{m}
                      </Stack>
                    ))}
                  </Stack>
                )}
              </Section>
            )}

            <Disclaimer style={{ paddingTop: 8 }}>
              ⚠️ AI-generated report. Verify all figures against original documents before filing or advising clients.
              Tokens used: {result?.tokens_used?.toLocaleString()}
            </Disclaimer>
          </ResultsArea>
        )}
      </Stack>
    </Sheet>
  );
}

/* ── Selection Toolbar ──────────────────────────────────────────────── */

export function SelectionToolbar({ selectedDocs, onClear }: { selectedDocs: Doc[]; onClear: () => void }) {
  const [showPanel, setShowPanel] = useState(false);
  const count = selectedDocs.length;
  if (count === 0) return null;

  return (
    <>
      <Toolbar>
        <span style={{ fontSize: 14, fontWeight: 600 }}>{count} document{count !== 1 ? 's' : ''} selected</span>
        <ToolbarSep />
        <AnalyzeTogetherBtn type="button" onClick={() => setShowPanel(true)}>
          <Sparkles />Analyze Together
        </AnalyzeTogetherBtn>
        <ClearBtn type="button" onClick={onClear} aria-label="Clear selection"><X /></ClearBtn>
      </Toolbar>

      {showPanel && <AnalysisPanel selectedDocs={selectedDocs} onClose={() => setShowPanel(false)} />}
    </>
  );
}
