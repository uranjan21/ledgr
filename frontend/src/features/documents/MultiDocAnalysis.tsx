/**
 * MultiDocAnalysis — select N documents from the table, analyze them together,
 * and get a consolidated report: Summary · Table · Checklist · Actions.
 */
import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { api } from '@/api/client';
import type { Document as Doc } from '@/types';
import { Input } from '@/components/ui/input';
import {
  Sparkles, X, Table, FileText, AlertTriangle,
  ClipboardList, Zap, ChevronDown, ChevronRight, Copy, Check,
} from 'lucide-react';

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

const STATUS_META: Record<string, { color: string; icon: string }> = {
  available:           { color: 'bg-green-100 text-green-700', icon: '✓' },
  missing:             { color: 'bg-red-100 text-red-700',     icon: '✗' },
  needs_verification:  { color: 'bg-yellow-100 text-yellow-700', icon: '?' },
};
const PRIORITY_META: Record<string, string> = {
  high:   'bg-red-100 text-red-700',
  medium: 'bg-orange-100 text-orange-700',
  low:    'bg-gray-100 text-gray-600',
};

function Section({ title, icon, count, defaultOpen = true, children }: {
  title: string; icon: React.ReactNode; count?: number;
  defaultOpen?: boolean; children: React.ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="border border-border rounded-xl overflow-hidden">
      <button
        onClick={() => setOpen(o => !o)}
        className="w-full flex items-center justify-between px-4 py-3 bg-muted/50 hover:bg-muted/80 transition-colors text-left"
      >
        <div className="flex items-center gap-2">
          {icon}
          <span className="text-sm font-semibold">{title}</span>
          {count !== undefined && (
            <span className="text-xs bg-primary/10 text-primary px-1.5 py-0.5 rounded-full font-medium">{count}</span>
          )}
        </div>
        {open ? <ChevronDown className="h-4 w-4 text-muted-foreground" /> : <ChevronRight className="h-4 w-4 text-muted-foreground" />}
      </button>
      {open && <div className="px-4 py-3 bg-card">{children}</div>}
    </div>
  );
}

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      onClick={() => { navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 1500); }}
      className="flex items-center gap-1 text-xs px-2 py-0.5 rounded text-muted-foreground hover:text-foreground hover:bg-accent transition-colors"
    >
      {copied ? <><Check className="h-3 w-3 text-success" /> Copied</> : <><Copy className="h-3 w-3" /> Copy</>}
    </button>
  );
}

// ── Analysis panel ────────────────────────────────────────────────────────────
function AnalysisPanel({
  selectedDocs, onClose,
}: {
  selectedDocs: Doc[];
  onClose: () => void;
}) {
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

  return (
    <div className="fixed inset-0 z-50 flex justify-end" onClick={onClose}>
      <div className="absolute inset-0 bg-black/30" />
      <div
        className="relative w-full max-w-3xl h-full bg-card border-l border-border shadow-2xl flex flex-col overflow-hidden"
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-border bg-card shrink-0">
          <div>
            <h2 className="font-semibold flex items-center gap-2">
              <Sparkles className="h-5 w-5 text-primary" />
              Document Analysis Workspace
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              {selectedDocs.length} document{selectedDocs.length !== 1 ? 's' : ''} selected for consolidated analysis
            </p>
          </div>
          <button onClick={onClose} className="text-muted-foreground hover:text-foreground p-1">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto">
          {/* Setup area */}
          <div className="p-5 border-b border-border space-y-4 bg-muted/20">
            {/* Selected docs list */}
            <div>
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-2">Selected Documents</p>
              <div className="flex flex-wrap gap-2">
                {selectedDocs.map(d => (
                  <span key={d.id} className="flex items-center gap-1.5 text-xs bg-card border border-border rounded-lg px-2.5 py-1.5 shadow-sm">
                    <FileText className="h-3 w-3 text-muted-foreground" />
                    <span className="max-w-32 truncate font-medium">{d.filename}</span>
                    {d.doc_class && <span className="text-muted-foreground">· {d.doc_class.replace(/_/g, ' ')}</span>}
                  </span>
                ))}
              </div>
            </div>

            {/* Purpose input */}
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-foreground">
                What are you working on? <span className="font-normal text-muted-foreground">(helps AI focus the analysis)</span>
              </label>
              <Input
                value={purpose}
                onChange={e => setPurpose(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter' && purpose.trim()) analyze.mutate(); }}
                placeholder="e.g. File GSTR-3B for April 2026 · or · Prepare tax audit for FY 2025-26"
                className="text-sm"
              />
            </div>

            {/* Warn about unanalyzed docs */}
            {(() => {
              const unanalyzed = selectedDocs.filter(d => !d.ai_summary && !d.extracted_fields);
              return unanalyzed.length > 0 ? (
                <div className="flex items-start gap-2 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 text-xs text-amber-800">
                  <span className="shrink-0 mt-0.5">⚠️</span>
                  <div>
                    <strong>{unanalyzed.length} document{unanalyzed.length !== 1 ? 's' : ''} not yet individually analyzed</strong> ({unanalyzed.map(d => d.filename).join(', ')}).
                    The AI will attempt to read their raw content directly — or run "Analyze" on them first for richer results.
                  </div>
                </div>
              ) : null;
            })()}

            <button
              onClick={() => analyze.mutate()}
              disabled={analyze.isPending}
              className="w-full h-11 rounded-xl bg-primary text-primary-foreground font-semibold text-sm flex items-center justify-center gap-2 hover:opacity-90 disabled:opacity-60 transition-all"
            >
              {analyze.isPending ? (
                <><span className="h-4 w-4 rounded-full border-2 border-primary-foreground/30 border-t-primary-foreground animate-spin" /> Analyzing {selectedDocs.length} documents — this may take 20–40s…</>
              ) : (
                <><Sparkles className="h-4 w-4" /> Generate Consolidated Report</>
              )}
            </button>
            <p className="text-[11px] text-center text-muted-foreground italic">
              AI reads all selected documents together in a single pass. Verify all outputs before filing.
            </p>
          </div>

          {/* Results */}
          {report && (
            <div className="p-5 space-y-3">
              <div className="flex items-center justify-between">
                <p className="text-sm font-semibold">Report for: <span className="text-primary">{result?.purpose || 'General Analysis'}</span></p>
                <CopyButton text={JSON.stringify(report, null, 2)} />
              </div>

              {/* Summary */}
              <Section title="Executive Summary" icon={<FileText className="h-4 w-4 text-primary" />}>
                <div className="relative">
                  <p className="text-sm text-foreground leading-relaxed whitespace-pre-wrap">{report.summary}</p>
                  <div className="mt-2"><CopyButton text={report.summary} /></div>
                </div>
                {report.cross_document_insights.length > 0 && (
                  <div className="mt-3 space-y-1">
                    <p className="text-xs font-semibold text-muted-foreground">Cross-document insights</p>
                    {report.cross_document_insights.map((ins, i) => (
                      <div key={i} className="flex items-start gap-2 text-sm">
                        <span className="text-primary mt-0.5">•</span><span>{ins}</span>
                      </div>
                    ))}
                  </div>
                )}
              </Section>

              {/* Consolidated table */}
              {report.consolidated_table.length > 0 && (
                <Section title="Consolidated Data Table" icon={<Table className="h-4 w-4 text-muted-foreground" />} count={report.consolidated_table.length}>
                  <div className="overflow-x-auto rounded-lg border border-border">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="bg-muted/60">
                          <th className="px-3 py-2 text-left text-xs font-semibold text-muted-foreground">Property</th>
                          <th className="px-3 py-2 text-left text-xs font-semibold text-muted-foreground">Value</th>
                          <th className="px-3 py-2 text-left text-xs font-semibold text-muted-foreground">Source</th>
                        </tr>
                      </thead>
                      <tbody>
                        {report.consolidated_table.map((row, i) => (
                          <tr key={i} className="border-t border-border hover:bg-muted/30 transition-colors">
                            <td className="px-3 py-2 font-medium text-xs capitalize">{row.property}</td>
                            <td className="px-3 py-2 font-semibold">{row.value}</td>
                            <td className="px-3 py-2 text-xs text-muted-foreground truncate max-w-32" title={row.source}>{row.source}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <div className="mt-2"><CopyButton text={report.consolidated_table.map(r => `${r.property}\t${r.value}\t${r.source}`).join('\n')} /></div>
                </Section>
              )}

              {/* Checklist */}
              {report.checklist.length > 0 && (
                <Section title="Information Checklist" icon={<ClipboardList className="h-4 w-4 text-muted-foreground" />} count={report.checklist.length}>
                  <div className="space-y-2">
                    {report.checklist.map((item, i) => {
                      const meta = STATUS_META[item.status] || STATUS_META.needs_verification;
                      return (
                        <div key={i} className="flex items-start gap-2.5 py-1.5 border-b border-border last:border-0">
                          <span className={`text-xs px-1.5 py-0.5 rounded font-bold shrink-0 ${meta.color}`}>{meta.icon}</span>
                          <div className="flex-1 min-w-0">
                            <p className="text-sm">{item.item}</p>
                            {item.source && <p className="text-xs text-muted-foreground">Source: {item.source}</p>}
                          </div>
                          <span className={`text-[10px] px-1.5 py-0.5 rounded font-medium shrink-0 ${meta.color}`}>
                            {item.status.replace('_', ' ')}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </Section>
              )}

              {/* Action items */}
              {report.action_items.length > 0 && (
                <Section title="Action Items" icon={<Zap className="h-4 w-4 text-warning" />} count={report.action_items.length}>
                  <div className="space-y-2">
                    {report.action_items.map((item, i) => (
                      <div key={i} className="flex items-start gap-2.5 py-1.5 border-b border-border last:border-0">
                        <span className={`text-xs px-2 py-0.5 rounded-full font-bold shrink-0 capitalize ${PRIORITY_META[item.priority]}`}>
                          {item.priority}
                        </span>
                        <div>
                          <p className="text-sm font-medium">{item.action}</p>
                          <p className="text-xs text-muted-foreground">{item.reason}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </Section>
              )}

              {/* Warnings / missing */}
              {(report.warnings.length > 0 || report.missing_information.length > 0) && (
                <Section title="Warnings & Missing Data" icon={<AlertTriangle className="h-4 w-4 text-destructive" />} defaultOpen={false}>
                  {report.warnings.length > 0 && (
                    <div className="space-y-1 mb-3">
                      <p className="text-xs font-semibold text-destructive">Warnings</p>
                      {report.warnings.map((w, i) => (
                        <div key={i} className="flex items-start gap-1.5 text-sm text-destructive">
                          <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" />{w}
                        </div>
                      ))}
                    </div>
                  )}
                  {report.missing_information.length > 0 && (
                    <div className="space-y-1">
                      <p className="text-xs font-semibold text-muted-foreground">Missing Information</p>
                      {report.missing_information.map((m, i) => (
                        <div key={i} className="flex items-start gap-1.5 text-sm text-muted-foreground">
                          <X className="h-3.5 w-3.5 shrink-0 mt-0.5 text-destructive" />{m}
                        </div>
                      ))}
                    </div>
                  )}
                </Section>
              )}

              <p className="text-xs text-muted-foreground text-center italic pt-2">
                ⚠️ AI-generated report. Verify all figures against original documents before filing or advising clients.
                Tokens used: {result?.tokens_used?.toLocaleString()}
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ── Selection toolbar (shown when docs are selected) ─────────────────────────
export function SelectionToolbar({
  selectedDocs, onClear,
}: {
  selectedDocs: Doc[];
  onClear: () => void;
}) {
  const [showPanel, setShowPanel] = useState(false);
  const count = selectedDocs.length;
  if (count === 0) return null;

  return (
    <>
      <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-30 flex items-center gap-3 bg-foreground text-background rounded-2xl px-4 py-3 shadow-2xl shadow-black/30">
        <span className="text-sm font-semibold">{count} document{count !== 1 ? 's' : ''} selected</span>
        <div className="h-4 w-px bg-background/30" />
        <button
          onClick={() => setShowPanel(true)}
          className="flex items-center gap-1.5 text-sm font-semibold bg-[#e0c781] text-[#3a2c08] px-3 py-1.5 rounded-xl hover:bg-[#c8a449] transition-colors"
        >
          <Sparkles className="h-3.5 w-3.5" />
          Analyze Together
        </button>
        <button onClick={onClear} className="text-background/60 hover:text-background p-0.5">
          <X className="h-4 w-4" />
        </button>
      </div>

      {showPanel && (
        <AnalysisPanel
          selectedDocs={selectedDocs}
          onClose={() => setShowPanel(false)}
        />
      )}
    </>
  );
}
