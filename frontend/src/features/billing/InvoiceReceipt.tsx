import type { Invoice, Firm } from '@/types';

interface InvoiceReceiptProps {
  invoice: Invoice;
  firm: Firm | null;
  clientName: string;
  clientGstin?: string | null;
  clientAddress?: string | null;
  onClose: () => void;
}

export function InvoiceReceipt({ invoice, firm, clientName, clientGstin, clientAddress, onClose }: InvoiceReceiptProps) {
  const handlePrint = () => window.print();

  const subtotal = invoice.subtotal;
  const cgst = invoice.gst_amount / 2;
  const sgst = invoice.gst_amount / 2;
  const total = invoice.total;

  return (
    <>
      {/* Backdrop */}
      <div className="fixed inset-0 z-50 bg-black/50 flex items-start justify-center overflow-y-auto py-8 px-4 print:bg-white print:py-0 print:px-0" onClick={onClose}>
        <div onClick={e => e.stopPropagation()} className="w-full max-w-2xl bg-white shadow-2xl rounded-2xl overflow-hidden print:shadow-none print:rounded-none">

          {/* Action bar — hidden on print */}
          <div className="flex items-center justify-between px-6 py-3 bg-muted/60 border-b border-border print:hidden">
            <p className="text-sm text-muted-foreground">Invoice Preview</p>
            <div className="flex gap-2">
              <button
                onClick={handlePrint}
                className="flex items-center gap-1.5 text-sm px-3 py-1.5 rounded-lg bg-primary text-primary-foreground hover:opacity-90 font-medium"
              >
                🖨️ Print / Save PDF
              </button>
              <button onClick={onClose} className="text-sm px-3 py-1.5 rounded-lg border border-border hover:bg-accent">
                Close
              </button>
            </div>
          </div>

          {/* ── INVOICE BODY (print-friendly) ── */}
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
                  {invoice.issued_on && <p className="text-xs text-gray-500">Issued: <span className="font-medium text-gray-700">{new Date(invoice.issued_on).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })}</span></p>}
                  {invoice.due_on && <p className="text-xs text-gray-500">Due: <span className="font-medium text-red-600">{new Date(invoice.due_on).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })}</span></p>}
                  <span className={`inline-block mt-1 text-xs px-2 py-0.5 rounded-full font-bold ${
                    invoice.status === 'paid' ? 'bg-green-100 text-green-700' :
                    invoice.status === 'overdue' ? 'bg-red-100 text-red-700' :
                    invoice.status === 'sent' ? 'bg-blue-100 text-blue-700' :
                    'bg-gray-100 text-gray-600'
                  }`}>
                    {invoice.status.toUpperCase()}
                  </span>
                </div>
              </div>
            </div>

            {/* Divider */}
            <div className="h-px bg-gradient-to-r from-[#114b3f] via-[#e0c781] to-transparent" />

            {/* Bill to / from */}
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
            <div>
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
                      <td className="px-3 py-3 text-right text-gray-600">₹{Number(item.rate).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
                      <td className="px-3 py-3 text-right font-medium">₹{Number(item.amount).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Totals */}
            <div className="flex justify-end">
              <div className="w-64 space-y-1.5">
                <div className="flex justify-between text-sm">
                  <span className="text-gray-600">Subtotal</span>
                  <span className="font-medium">₹{Number(subtotal).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
                </div>
                {cgst > 0 && (
                  <>
                    <div className="flex justify-between text-sm">
                      <span className="text-gray-600">CGST (9%)</span>
                      <span>₹{Number(cgst).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
                    </div>
                    <div className="flex justify-between text-sm">
                      <span className="text-gray-600">SGST (9%)</span>
                      <span>₹{Number(sgst).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
                    </div>
                  </>
                )}
                <div className="h-px bg-gray-200 my-2" />
                <div className="flex justify-between text-base font-bold">
                  <span>Total</span>
                  <span className="text-[#114b3f]">₹{Number(total).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
                </div>
                {invoice.status === 'paid' && invoice.paid_on && (
                  <div className="mt-2 flex items-center gap-2 bg-green-50 border border-green-200 rounded-lg px-2 py-1.5">
                    <span className="text-green-600">✓</span>
                    <p className="text-xs text-green-700 font-medium">
                      Paid on {new Date(invoice.paid_on).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                    </p>
                  </div>
                )}
              </div>
            </div>

            {/* Notes */}
            <div className="bg-[#f4f1e9] rounded-xl p-4 space-y-2">
              <p className="text-xs font-bold text-gray-600 uppercase tracking-wide">Notes</p>
              <p className="text-xs text-gray-600">
                This invoice is generated by {firm?.name || 'the CA firm'} via the Ledgr practice management platform. All services rendered are professional CA services. GST is charged as applicable under the GST Act, 2017. For queries, contact your CA directly.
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
      <style>{`@media print { body * { visibility: hidden; } .fixed { visibility: visible !important; position: static !important; background: white !important; } .print\\:hidden { display: none !important; } }`}</style>
    </>
  );
}
