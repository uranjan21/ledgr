import type { Invoice, Firm } from '@/types';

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

  const lineItemRows = invoice.line_items
    .map(
      (item, i) => `
      <tr style="border-bottom:1px solid #e5e7eb;background:${i % 2 === 0 ? '#fff' : '#f9fafb'}">
        <td style="padding:10px 12px;color:#1f2937;font-weight:500">${item.description}</td>
        <td style="padding:10px 12px;text-align:center;color:#4b5563">${item.quantity}</td>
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
      border-radius: 16px;
      overflow: hidden;
      box-shadow: 0 4px 32px rgba(0,0,0,.12);
    }
    .header {
      background: linear-gradient(135deg, #0c372e 0%, #114b3f 100%);
      padding: 32px 40px;
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
    }
    .brand { display: flex; align-items: center; gap: 12px; margin-bottom: 16px; }
    .brand-icon {
      height: 44px; width: 44px; border-radius: 12px;
      background: rgba(224,199,129,.15); border: 1px solid rgba(224,199,129,.3);
      display: flex; align-items: center; justify-content: center;
    }
    .brand-letter { font-size: 22px; font-weight: 800; color: #e0c781; font-family: Georgia, serif; }
    .firm-name { font-size: 20px; font-weight: 700; color: #fff; line-height: 1.2; }
    .firm-sub { font-size: 11px; color: #9dc7b8; }
    .firm-detail { font-size: 12px; color: #c5d3cd; margin-top: 2px; }
    .invoice-badge { text-align: right; }
    .invoice-word { font-size: 32px; font-weight: 800; color: #e0c781; letter-spacing: -1px; }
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
      background: linear-gradient(90deg, #114b3f, #e0c781, transparent);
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
    .totals-total span:last-child { color: #0c372e; }
    .paid-badge {
      display: flex; align-items: center; gap: 8px;
      background: #f0fdf4; border: 1px solid #bbf7d0;
      border-radius: 8px; padding: 8px 12px; margin-top: 10px;
    }
    .paid-tick { color: #16a34a; font-size: 14px; }
    .paid-text { font-size: 12px; color: #15803d; font-weight: 600; }
    .notes-box {
      background: #faf8f2; border-radius: 12px; padding: 16px 20px;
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
      height: 24px; width: 24px; border-radius: 6px;
      background: #0c372e; display: flex; align-items: center; justify-content: center;
    }
    .footer-letter { font-size: 11px; font-weight: 800; color: #e0c781; font-family: Georgia, serif; }
    .footer-text { font-size: 11px; color: #9ca3af; }
    .footer-text strong { color: #0c372e; font-weight: 600; }
    .footer-right { font-size: 11px; color: #9ca3af; }
    .qr-section {
      display: flex; gap: 24px; align-items: flex-start;
      background: #f0fdf4; border: 1px solid #bbf7d0;
      border-radius: 12px; padding: 20px 24px; margin-top: 24px;
    }
    .qr-img { width: 140px; height: 140px; border-radius: 8px; flex-shrink: 0; }
    .qr-label { font-size: 10px; font-weight: 700; color: #16a34a; text-transform: uppercase; letter-spacing: 1.2px; margin-bottom: 6px; }
    .qr-title { font-size: 15px; font-weight: 700; color: #111827; margin-bottom: 2px; }
    .qr-vpa { font-size: 12px; color: #059669; font-family: monospace; font-weight: 600; }
    .qr-amount { font-size: 18px; font-weight: 800; color: #0c372e; margin-top: 8px; }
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
            <div class="firm-name">${firm?.name || 'Your Firm'}</div>
            <div class="firm-sub">Powered by Ledgr</div>
          </div>
        </div>
        ${firm?.ca_name ? `<div class="firm-detail">${firm.ca_name}</div>` : ''}
        ${firm?.membership_no ? `<div class="firm-detail">ICAI M.No. ${firm.membership_no}</div>` : ''}
        ${firm?.address ? `<div class="firm-detail">${firm.address}</div>` : ''}
        ${firm?.gstin ? `<div class="firm-detail" style="font-family:monospace">GSTIN: ${firm.gstin}</div>` : ''}
      </div>
      <div class="invoice-badge">
        <div class="invoice-word">INVOICE</div>
        <div class="invoice-num">#${invoice.number}</div>
        <div class="invoice-meta">
          ${invoice.issued_on ? `<p>Issued: <span>${fmtDate(invoice.issued_on)}</span></p>` : ''}
          ${invoice.due_on ? `<p style="color:#fca5a5">Due: <span style="color:#fca5a5">${fmtDate(invoice.due_on)}</span></p>` : ''}
          <span class="status-badge" style="background:${statusBg[invoice.status]};color:${statusColor[invoice.status]}">${invoice.status}</span>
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
          <div class="bill-name">${firm?.ca_name || 'CA Name'}</div>
          ${firm?.name ? `<div class="bill-detail">${firm.name}</div>` : ''}
          ${firm?.gstin ? `<div class="bill-gstin">GSTIN: ${firm.gstin}</div>` : ''}
        </div>
        <div>
          <div class="bill-section-label">Bill To</div>
          <div class="bill-name">${clientName}</div>
          ${clientAddress ? `<div class="bill-detail">${clientAddress}</div>` : ''}
          ${clientGstin ? `<div class="bill-gstin">GSTIN: ${clientGstin}</div>` : ''}
        </div>
      </div>

      <!-- Line items -->
      <table>
        <thead>
          <tr>
            <th style="border-radius:8px 0 0 8px">Description</th>
            <th style="text-align:center">Qty</th>
            <th style="text-align:right">Rate</th>
            <th style="text-align:right;border-radius:0 8px 8px 0">Amount</th>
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
            <span>CGST (9%)</span><span>₹${fmt(cgst)}</span>
          </div>
          <div class="totals-row">
            <span>SGST (9%)</span><span>₹${fmt(sgst)}</span>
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
          This invoice is generated by ${firm?.name || 'the CA firm'} via the Ledgr practice management platform.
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
          <div class="qr-vpa">${firm?.upi_id}</div>
          <div class="qr-amount">₹${fmt(invoice.total)}</div>
          <div class="qr-hint">
            Open any UPI app (PhonePe, GPay, Paytm, BHIM) · Scan this QR<br/>
            Amount is pre-filled · Add invoice # <strong>${invoice.number}</strong> in remarks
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
export function InvoiceReceipt({
  invoice, firm, clientName, clientGstin, clientAddress, onClose,
}: InvoiceReceiptProps) {
  const handlePrint = () => {
    const html = buildPrintHtml(invoice, firm, clientName, clientGstin, clientAddress);
    const win = window.open('', '_blank', 'width=900,height=1100,scrollbars=yes');
    if (!win) {
      // Popup blocked — fallback: create a blob URL
      const blob = new Blob([html], { type: 'text/html' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.target = '_blank';
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
      return;
    }
    win.document.open();
    win.document.write(html);
    win.document.close();
    win.focus();
    // Trigger print from the parent — the in-document `load` listener does not
    // fire reliably for document.write content across browsers.
    const triggerPrint = () => { try { win.print(); } catch { /* window closed */ } };
    if (win.document.readyState === 'complete') {
      setTimeout(triggerPrint, 350);
    } else {
      win.onload = () => setTimeout(triggerPrint, 150);
      // Safety net if onload never fires.
      setTimeout(triggerPrint, 800);
    }
  };

  const subtotal = invoice.subtotal;
  const cgst = invoice.gst_amount / 2;
  const sgst = invoice.gst_amount / 2;
  const total = invoice.total;
  const fmtDate = (d?: string | null) =>
    d ? new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' }) : '';
  const fmt = (n: number) =>
    Number(n).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-start justify-center overflow-y-auto py-8 px-4" onClick={onClose}>
      <div onClick={e => e.stopPropagation()} className="w-full max-w-2xl bg-white shadow-2xl rounded-2xl overflow-hidden">

        {/* Action bar */}
        <div className="flex items-center justify-between px-6 py-3 bg-muted/60 border-b border-border">
          <p className="text-sm text-muted-foreground font-medium">Invoice Preview</p>
          <div className="flex gap-2">
            <button
              onClick={handlePrint}
              className="flex items-center gap-1.5 text-sm px-4 py-1.5 rounded-lg bg-primary text-primary-foreground hover:opacity-90 font-medium transition-opacity"
            >
              🖨️ Print / Save PDF
            </button>
            <button onClick={onClose} className="text-sm px-3 py-1.5 rounded-lg border border-border hover:bg-accent">
              Close
            </button>
          </div>
        </div>

        {/* ── Invoice preview (in-app) ── */}
        <div className="p-8 font-sans text-gray-900 space-y-6">

          {/* Header */}
          <div className="flex items-start justify-between">
            <div>
              <div className="flex items-center gap-3 mb-3">
                <div className="h-10 w-10 rounded-xl bg-[#114b3f] flex items-center justify-center">
                  <span className="text-[#e0c781] font-serif font-bold text-lg">L</span>
                </div>
                <div>
                  <p className="font-bold text-xl text-[#0f1d1a]">Ledgr</p>
                  <p className="text-xs text-gray-500">Practice Management Platform</p>
                </div>
              </div>
              <p className="text-sm font-bold text-[#0f1d1a]">{firm?.name || 'Your Firm'}</p>
              <p className="text-xs text-gray-500">{firm?.ca_name}</p>
              {firm?.membership_no && <p className="text-xs text-gray-500">ICAI M.No. {firm.membership_no}</p>}
              {firm?.address && <p className="text-xs text-gray-500 max-w-48">{firm.address}</p>}
              {firm?.gstin && <p className="text-xs text-gray-600 font-mono mt-1">GSTIN: {firm.gstin}</p>}
            </div>
            <div className="text-right">
              <p className="text-3xl font-bold text-[#114b3f] tracking-tight">INVOICE</p>
              <p className="font-mono text-lg font-bold text-gray-700 mt-1">#{invoice.number}</p>
              <div className="mt-3 space-y-0.5">
                {invoice.issued_on && <p className="text-xs text-gray-500">Issued: <span className="font-medium text-gray-700">{fmtDate(invoice.issued_on)}</span></p>}
                {invoice.due_on && <p className="text-xs text-gray-500">Due: <span className="font-medium text-red-600">{fmtDate(invoice.due_on)}</span></p>}
                <span className={`inline-block mt-1 text-xs px-2 py-0.5 rounded-full font-bold ${
                  invoice.status === 'paid' ? 'bg-green-100 text-green-700' :
                  invoice.status === 'overdue' ? 'bg-red-100 text-red-700' :
                  invoice.status === 'sent' ? 'bg-blue-100 text-blue-700' :
                  'bg-gray-100 text-gray-600'
                }`}>{invoice.status.toUpperCase()}</span>
              </div>
            </div>
          </div>

          <div className="h-px bg-gradient-to-r from-[#114b3f] via-[#e0c781] to-transparent" />

          {/* Bill from / to */}
          <div className="grid grid-cols-2 gap-6">
            <div>
              <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-2">Bill From</p>
              <p className="font-semibold text-sm">{firm?.ca_name || 'CA Name'}</p>
              <p className="text-sm text-gray-600">{firm?.name}</p>
              {firm?.gstin && <p className="text-xs text-gray-500 font-mono">GSTIN: {firm.gstin}</p>}
            </div>
            <div>
              <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-2">Bill To</p>
              <p className="font-semibold text-sm">{clientName}</p>
              {clientAddress && <p className="text-xs text-gray-500 max-w-48">{clientAddress}</p>}
              {clientGstin && <p className="text-xs text-gray-500 font-mono">GSTIN: {clientGstin}</p>}
            </div>
          </div>

          {/* Line items */}
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-[#f4f1e9] text-left">
                <th className="px-3 py-2.5 text-xs font-bold text-gray-600 uppercase tracking-wide rounded-l-lg">Description</th>
                <th className="px-3 py-2.5 text-xs font-bold text-gray-600 uppercase tracking-wide text-center">Qty</th>
                <th className="px-3 py-2.5 text-xs font-bold text-gray-600 uppercase tracking-wide text-right">Rate</th>
                <th className="px-3 py-2.5 text-xs font-bold text-gray-600 uppercase tracking-wide text-right rounded-r-lg">Amount</th>
              </tr>
            </thead>
            <tbody>
              {invoice.line_items.map((item, i) => (
                <tr key={i} className="border-b border-gray-100">
                  <td className="px-3 py-3 text-gray-800 font-medium">{item.description}</td>
                  <td className="px-3 py-3 text-center text-gray-600">{item.quantity}</td>
                  <td className="px-3 py-3 text-right text-gray-600">₹{fmt(Number(item.rate))}</td>
                  <td className="px-3 py-3 text-right font-medium">₹{fmt(Number(item.amount))}</td>
                </tr>
              ))}
            </tbody>
          </table>

          {/* Totals */}
          <div className="flex justify-end">
            <div className="w-64 space-y-1.5">
              <div className="flex justify-between text-sm"><span className="text-gray-600">Subtotal</span><span className="font-medium">₹{fmt(subtotal)}</span></div>
              {cgst > 0 && <>
                <div className="flex justify-between text-sm"><span className="text-gray-600">CGST (9%)</span><span>₹{fmt(cgst)}</span></div>
                <div className="flex justify-between text-sm"><span className="text-gray-600">SGST (9%)</span><span>₹{fmt(sgst)}</span></div>
              </>}
              <div className="h-px bg-gray-200 my-2" />
              <div className="flex justify-between text-base font-bold"><span>Total</span><span className="text-[#114b3f]">₹{fmt(total)}</span></div>
              {invoice.status === 'paid' && invoice.paid_on && (
                <div className="mt-2 flex items-center gap-2 bg-green-50 border border-green-200 rounded-lg px-2 py-1.5">
                  <span className="text-green-600">✓</span>
                  <p className="text-xs text-green-700 font-medium">Paid on {fmtDate(invoice.paid_on)}</p>
                </div>
              )}
            </div>
          </div>

          {/* Notes */}
          <div className="bg-[#f4f1e9] rounded-xl p-4 space-y-2">
            <p className="text-xs font-bold text-gray-600 uppercase tracking-wide">Notes</p>
            <p className="text-xs text-gray-600">
              This invoice is generated by {firm?.name || 'the CA firm'} via the Ledgr practice management platform.
              All services rendered are professional CA services. GST is charged as applicable under the GST Act, 2017.
              For queries, contact your CA directly.
            </p>
          </div>

          {/* Footer */}
          <div className="flex items-center justify-between border-t border-gray-200 pt-4">
            <div className="flex items-center gap-2">
              <div className="h-6 w-6 rounded-lg bg-[#114b3f] flex items-center justify-center">
                <span className="text-[#e0c781] font-serif font-bold text-xs">L</span>
              </div>
              <span className="text-xs text-gray-400">Powered by <span className="font-semibold text-[#114b3f]">Ledgr</span></span>
            </div>
            <p className="text-xs text-gray-400">ledgr.io · © {new Date().getFullYear()}</p>
          </div>
        </div>
      </div>
    </div>
  );
}
