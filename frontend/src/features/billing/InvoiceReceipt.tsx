import { useRef } from 'react';
import styled from 'styled-components';
import { Button } from '@ledgr/ui';
import { Printer, X } from 'lucide-react';
import type { Invoice, Firm } from '@/types';
import { palette } from '@/theme/tokens';

/**
 * The receipt is a self-contained HTML document rendered in an iframe (and
 * printed), so it can't read the styled-components theme or CSS custom
 * properties — colours have to be literal values baked into the string. These
 * few are pulled from `palette` anyway so a rebrand doesn't leave the invoice
 * on the old colours; the remaining greys are generic document chrome.
 */
const BRAND_DARK = palette.teal[800];  // #0c372e — exact match for what was inlined
const BRAND      = palette.teal[700];  // #114b3f — exact match (brand primary)
// NOTE: this was a one-off #e0c781 that exists nowhere in the palette.
// gold[200] (#ecd58a) is the nearest scale value — a barely-perceptible shift
// on the light-gold-on-dark-teal accents. Revert to the literal if that exact
// tint was deliberate.
const BRAND_GOLD = palette.gold[200];

interface InvoiceReceiptProps {
  invoice: Invoice;
  firm: Firm | null;
  clientName: string;
  clientGstin?: string | null;
  clientAddress?: string | null;
  onClose: () => void;
}

function buildUpiQrUrl(upiId: string, name: string, amount: number, invoiceNumber: string): string {
  const upiPayload = `upi://pay?pa=${encodeURIComponent(upiId)}&pn=${encodeURIComponent(name)}&am=${amount.toFixed(2)}&tn=${encodeURIComponent(`Invoice ${invoiceNumber}`)}&cu=INR`;
  return `https://api.qrserver.com/v1/create-qr-code/?size=140x140&data=${encodeURIComponent(upiPayload)}`;
}

// Escape any user-supplied value before it lands in the print HTML. The iframe
// is also sandboxed (no allow-scripts), so this is defense-in-depth against XSS
// via invoice line-items / client / firm names.
function esc(v: unknown): string {
  return String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// ── Build standalone print HTML (fully self-contained, no Tailwind) ───────────
function buildPrintHtml(
  invoice: Invoice,
  firm: Firm | null,
  clientName: string,
  clientGstin?: string | null,
  clientAddress?: string | null,
): string {
  const upiQrUrl = (firm?.upi_id && invoice.status !== 'paid')
    ? buildUpiQrUrl(firm.upi_id, firm.ca_name || firm.name || 'CA', invoice.total, invoice.number)
    : null;
  const fmt = (n: number) =>
    Number(n).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  const fmtDate = (d?: string | null) =>
    d ? new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' }) : '';

  const cgst = invoice.gst_amount / 2;
  const sgst = invoice.gst_amount / 2;
  // Derive the actual CGST/SGST half-rate from the invoice instead of hardcoding 9%.
  const halfRate = invoice.subtotal > 0
    ? Math.round((invoice.gst_amount / invoice.subtotal) * 1000) / 20  // (gst/sub*100)/2, 1dp
    : 9;
  const rateLabel = Number.isInteger(halfRate) ? `${halfRate}` : halfRate.toFixed(1);

  const statusColor: Record<string, string> = {
    paid: '#166534',
    overdue: '#991b1b',
    sent: '#1d4ed8',
    draft: '#374151',
  };
  const statusBg: Record<string, string> = {
    paid: '#dcfce7',
    overdue: '#fee2e2',
    sent: '#dbeafe',
    draft: '#f3f4f6',
  };

  const lineItemRows = (invoice.line_items ?? [])
    .map(
      (item, i) => `
      <tr style="border-bottom:1px solid #e5e7eb;background:${i % 2 === 0 ? '#fff' : '#f9fafb'}">
        <td style="padding:10px 12px;color:#1f2937;font-weight:500">${esc(item.description)}</td>
        <td style="padding:10px 12px;text-align:center;color:#4b5563">${esc(item.quantity)}</td>
        <td style="padding:10px 12px;text-align:right;color:#4b5563">₹${fmt(Number(item.rate))}</td>
        <td style="padding:10px 12px;text-align:right;font-weight:600;color:#1f2937">₹${fmt(Number(item.amount))}</td>
      </tr>`,
    )
    .join('');

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Invoice ${invoice.number}</title>
  <style>
    @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap');
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: 'Inter', system-ui, -apple-system, sans-serif;
      background: #f4f4f5;
      color: #111827;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .page {
      max-width: 780px;
      margin: 32px auto;
      background: #fff;
      border-radius: 5px;
      overflow: hidden;
      box-shadow: 0 4px 32px rgba(0,0,0,.12);
    }
    .header {
      background: linear-gradient(135deg, ${BRAND_DARK} 0%, ${BRAND} 100%);
      padding: 32px 40px;
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
    }
    .brand { display: flex; align-items: center; gap: 12px; margin-bottom: 16px; }
    .brand-icon {
      height: 44px; width: 44px; border-radius: 5px;
      background: rgba(224,199,129,.15); border: 1px solid rgba(224,199,129,.3);
      display: flex; align-items: center; justify-content: center;
    }
    .brand-letter { font-size: 22px; font-weight: 800; color: ${BRAND_GOLD}; font-family: Georgia, serif; }
    .firm-name { font-size: 20px; font-weight: 700; color: #fff; line-height: 1.2; }
    .firm-sub { font-size: 11px; color: #9dc7b8; }
    .firm-detail { font-size: 12px; color: #c5d3cd; margin-top: 2px; }
    .invoice-badge { text-align: right; }
    .invoice-word { font-size: 32px; font-weight: 800; color: ${BRAND_GOLD}; letter-spacing: -1px; }
    .invoice-num { font-size: 16px; font-weight: 700; color: #fff; font-family: monospace; margin-top: 4px; }
    .invoice-meta { margin-top: 12px; }
    .invoice-meta p { font-size: 12px; color: #9dc7b8; margin-top: 3px; }
    .invoice-meta span { color: #fff; font-weight: 600; }
    .status-badge {
      display: inline-block; margin-top: 8px;
      padding: 3px 10px; border-radius: 999px; font-size: 11px; font-weight: 700;
      letter-spacing: .5px; text-transform: uppercase;
    }
    .body { padding: 36px 40px; }
    .divider {
      height: 2px;
      background: linear-gradient(90deg, ${BRAND}, ${BRAND_GOLD}, transparent);
      margin: 0 0 28px 0;
    }
    .bill-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 24px; margin-bottom: 28px; }
    .bill-section-label {
      font-size: 10px; font-weight: 700; color: #9ca3af;
      text-transform: uppercase; letter-spacing: 1.5px; margin-bottom: 8px;
    }
    .bill-name { font-size: 14px; font-weight: 600; color: #111827; }
    .bill-detail { font-size: 12px; color: #6b7280; margin-top: 2px; }
    .bill-gstin { font-size: 11px; color: #6b7280; font-family: monospace; margin-top: 3px; }
    table { width: 100%; border-collapse: collapse; font-size: 13px; }
    thead tr { background: #f3f0e6; }
    th {
      padding: 10px 12px; text-align: left; font-size: 11px; font-weight: 700;
      color: #6b7280; text-transform: uppercase; letter-spacing: .8px;
    }
    th:not(:first-child) { text-align: right; }
    th:nth-child(2) { text-align: center; }
    .totals-wrap { display: flex; justify-content: flex-end; margin-top: 24px; }
    .totals { width: 260px; }
    .totals-row { display: flex; justify-content: space-between; padding: 5px 0; font-size: 13px; }
    .totals-row span:first-child { color: #6b7280; }
    .totals-row span:last-child { font-weight: 500; color: #1f2937; }
    .totals-divider { height: 1px; background: #e5e7eb; margin: 8px 0; }
    .totals-total { display: flex; justify-content: space-between; padding: 8px 0; font-size: 16px; font-weight: 700; }
    .totals-total span:last-child { color: ${BRAND_DARK}; }
    .paid-badge {
      display: flex; align-items: center; gap: 8px;
      background: #f0fdf4; border: 1px solid #bbf7d0;
      border-radius: 5px; padding: 8px 12px; margin-top: 10px;
    }
    .paid-tick { color: #16a34a; font-size: 14px; }
    .paid-text { font-size: 12px; color: #15803d; font-weight: 600; }
    .notes-box {
      background: #faf8f2; border-radius: 5px; padding: 16px 20px;
      margin-top: 28px;
    }
    .notes-label { font-size: 10px; font-weight: 700; color: #9ca3af; text-transform: uppercase; letter-spacing: 1.5px; margin-bottom: 6px; }
    .notes-text { font-size: 12px; color: #6b7280; line-height: 1.6; }
    .footer {
      display: flex; align-items: center; justify-content: space-between;
      border-top: 1px solid #e5e7eb; padding-top: 20px; margin-top: 24px;
    }
    .footer-brand { display: flex; align-items: center; gap: 8px; }
    .footer-icon {
      height: 24px; width: 24px; border-radius: 5px;
      background: ${BRAND_DARK}; display: flex; align-items: center; justify-content: center;
    }
    .footer-letter { font-size: 11px; font-weight: 800; color: ${BRAND_GOLD}; font-family: Georgia, serif; }
    .footer-text { font-size: 11px; color: #9ca3af; }
    .footer-text strong { color: ${BRAND_DARK}; font-weight: 600; }
    .footer-right { font-size: 11px; color: #9ca3af; }
    .qr-section {
      display: flex; gap: 24px; align-items: flex-start;
      background: #f0fdf4; border: 1px solid #bbf7d0;
      border-radius: 5px; padding: 20px 24px; margin-top: 24px;
    }
    .qr-img { width: 140px; height: 140px; border-radius: 5px; flex-shrink: 0; }
    .qr-label { font-size: 10px; font-weight: 700; color: #16a34a; text-transform: uppercase; letter-spacing: 1.2px; margin-bottom: 6px; }
    .qr-title { font-size: 15px; font-weight: 700; color: #111827; margin-bottom: 2px; }
    .qr-vpa { font-size: 12px; color: #059669; font-family: monospace; font-weight: 600; }
    .qr-amount { font-size: 18px; font-weight: 800; color: ${BRAND_DARK}; margin-top: 8px; }
    .qr-hint { font-size: 11px; color: #6b7280; margin-top: 8px; line-height: 1.6; }
    @media print {
      body { background: #fff; }
      .page { margin: 0; border-radius: 0; box-shadow: none; max-width: 100%; }
    }
  </style>
</head>
<body>
  <div class="page">
    <!-- Header -->
    <div class="header">
      <div>
        <div class="brand">
          <div class="brand-icon"><span class="brand-letter">L</span></div>
          <div>
            <div class="firm-name">${esc(firm?.name || 'Your Firm')}</div>
            <div class="firm-sub">Powered by Ledgr</div>
          </div>
        </div>
        ${firm?.ca_name ? `<div class="firm-detail">${esc(firm.ca_name)}</div>` : ''}
        ${firm?.membership_no ? `<div class="firm-detail">ICAI M.No. ${esc(firm.membership_no)}</div>` : ''}
        ${firm?.address ? `<div class="firm-detail">${esc(firm.address)}</div>` : ''}
        ${firm?.gstin ? `<div class="firm-detail" style="font-family:monospace">GSTIN: ${esc(firm.gstin)}</div>` : ''}
      </div>
      <div class="invoice-badge">
        <div class="invoice-word">INVOICE</div>
        <div class="invoice-num">#${esc(invoice.number)}</div>
        <div class="invoice-meta">
          ${invoice.issued_on ? `<p>Issued: <span>${fmtDate(invoice.issued_on)}</span></p>` : ''}
          ${invoice.due_on ? `<p style="color:#fca5a5">Due: <span style="color:#fca5a5">${fmtDate(invoice.due_on)}</span></p>` : ''}
          <span class="status-badge" style="background:${statusBg[invoice.status] || '#f3f4f6'};color:${statusColor[invoice.status] || '#374151'}">${esc(invoice.status)}</span>
        </div>
      </div>
    </div>

    <!-- Body -->
    <div class="body">
      <div class="divider"></div>

      <!-- Bill from / to -->
      <div class="bill-grid">
        <div>
          <div class="bill-section-label">Bill From</div>
          <div class="bill-name">${esc(firm?.ca_name || 'CA Name')}</div>
          ${firm?.name ? `<div class="bill-detail">${esc(firm.name)}</div>` : ''}
          ${firm?.gstin ? `<div class="bill-gstin">GSTIN: ${esc(firm.gstin)}</div>` : ''}
        </div>
        <div>
          <div class="bill-section-label">Bill To</div>
          <div class="bill-name">${esc(clientName)}</div>
          ${clientAddress ? `<div class="bill-detail">${esc(clientAddress)}</div>` : ''}
          ${clientGstin ? `<div class="bill-gstin">GSTIN: ${esc(clientGstin)}</div>` : ''}
        </div>
      </div>

      <!-- Line items -->
      <table>
        <thead>
          <tr>
            <th style="border-radius:5px 0 0 5px">Description</th>
            <th style="text-align:center">Qty</th>
            <th style="text-align:right">Rate</th>
            <th style="text-align:right;border-radius:0 5px 5px 0">Amount</th>
          </tr>
        </thead>
        <tbody>${lineItemRows}</tbody>
      </table>

      <!-- Totals -->
      <div class="totals-wrap">
        <div class="totals">
          <div class="totals-row">
            <span>Subtotal</span>
            <span>₹${fmt(invoice.subtotal)}</span>
          </div>
          ${cgst > 0 ? `
          <div class="totals-row">
            <span>CGST (${rateLabel}%)</span><span>₹${fmt(cgst)}</span>
          </div>
          <div class="totals-row">
            <span>SGST (${rateLabel}%)</span><span>₹${fmt(sgst)}</span>
          </div>` : ''}
          ${invoice.adjustment_amount > 0 ? `
          <div class="totals-row">
            <span>Discount${invoice.adjustment_reason ? ` (${invoice.adjustment_reason})` : ''}</span>
            <span>−₹${fmt(invoice.adjustment_amount)}</span>
          </div>` : ''}
          <div class="totals-divider"></div>
          <div class="totals-total">
            <span>Total</span>
            <span>₹${fmt(invoice.total)}</span>
          </div>
          ${invoice.status === 'paid' && invoice.paid_on ? `
          <div class="paid-badge">
            <span class="paid-tick">✓</span>
            <span class="paid-text">Paid on ${fmtDate(invoice.paid_on)}</span>
          </div>` : ''}
        </div>
      </div>

      <!-- Notes -->
      <div class="notes-box">
        <div class="notes-label">Notes</div>
        <div class="notes-text">
          This invoice is generated by ${esc(firm?.name || 'the CA firm')} via the Ledgr practice management platform.
          All services rendered are professional CA services. GST is charged as applicable under the GST Act, 2017.
          For queries, please contact your CA directly.
        </div>
      </div>

      ${upiQrUrl ? `
      <!-- UPI Payment QR -->
      <div class="qr-section">
        <img src="${upiQrUrl}" alt="UPI QR Code" class="qr-img" />
        <div>
          <div class="qr-label">Pay via UPI</div>
          <div class="qr-title">Scan to Pay Instantly</div>
          <div class="qr-vpa">${esc(firm?.upi_id)}</div>
          <div class="qr-amount">₹${fmt(invoice.total)}</div>
          <div class="qr-hint">
            Open any UPI app (PhonePe, GPay, Paytm, BHIM) · Scan this QR<br/>
            Amount is pre-filled · Add invoice # <strong>${esc(invoice.number)}</strong> in remarks
          </div>
        </div>
      </div>` : ''}

      <!-- Footer -->
      <div class="footer">
        <div class="footer-brand">
          <div class="footer-icon"><span class="footer-letter">L</span></div>
          <span class="footer-text">Powered by <strong>Ledgr</strong></span>
        </div>
        <span class="footer-right">ledgr.io &nbsp;·&nbsp; © ${new Date().getFullYear()}</span>
      </div>
    </div>
  </div>
</body>
</html>`;
}

// ── Component ─────────────────────────────────────────────────────────────────
/* ── Modal shell (styled-components — this app has no Tailwind) ─────────── */

const Overlay = styled.div`
  position: fixed;
  inset: 0;
  z-index: 60;
  background: ${({ theme }) => theme.color.overlay};
  display: flex;
  align-items: flex-start;
  justify-content: center;
  overflow-y: auto;
  padding: ${({ theme }) => `${theme.spacing[6]} ${theme.spacing[4]}`};
`;

const Modal = styled.div`
  width: 100%;
  max-width: 800px;
  margin: auto;
  display: flex;
  flex-direction: column;
  max-height: 92vh;
  background: ${({ theme }) => theme.color.card};
  border-radius: ${({ theme }) => theme.radii.lg};
  box-shadow: ${({ theme }) => theme.shadow.lg};
  overflow: hidden;
`;

const Bar = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: ${({ theme }) => theme.spacing[2]};
  padding: ${({ theme }) => `${theme.spacing[2]} ${theme.spacing[4]}`};
  background: ${({ theme }) => theme.color.muted + '55'};
  border-bottom: 1px solid ${({ theme }) => theme.color.border};
`;

const BarTitle = styled.p`
  margin: 0;
  font-size: ${({ theme }) => theme.typography.fontSize.sm};
  font-weight: ${({ theme }) => theme.typography.fontWeight.semibold};
`;

const Frame = styled.iframe`
  flex: 1;
  width: 100%;
  min-height: 70vh;
  border: none;
  background: #fff;
`;

export function InvoiceReceipt({
  invoice, firm, clientName, clientGstin, clientAddress, onClose,
}: InvoiceReceiptProps) {
  const frameRef = useRef<HTMLIFrameElement>(null);
  const html = buildPrintHtml(invoice, firm, clientName, clientGstin, clientAddress);

  // Print the preview directly — no popup window (avoids pop-up blockers).
  const handlePrint = () => {
    const win = frameRef.current?.contentWindow;
    if (win) { win.focus(); win.print(); }
  };

  return (
    <Overlay onClick={onClose}>
      <Modal onClick={e => e.stopPropagation()}>
        <Bar>
          <BarTitle>Invoice {invoice.number}</BarTitle>
          <div style={{ display: 'flex', gap: 8 }}>
            <Button size="sm" startIcon={<Printer size={14} />} onClick={handlePrint}>Print / Save PDF</Button>
            <Button size="sm" variant="outline" startIcon={<X size={14} />} onClick={onClose}>Close</Button>
          </div>
        </Bar>
        {/* sandbox without allow-scripts: injected <script>/onerror in any
            user field can't execute; allow-same-origin+allow-modals keep the
            parent-triggered print() working. */}
        <Frame
          ref={frameRef}
          title={`Invoice ${invoice.number}`}
          srcDoc={html}
          sandbox="allow-same-origin allow-modals"
        />
      </Modal>
    </Overlay>
  );
}
