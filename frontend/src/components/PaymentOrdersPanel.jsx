import React, { useState, useEffect, useCallback } from 'react';
import {
  IndianRupee,
  CheckCircle2,
  XCircle,
  RefreshCcw,
  FileSpreadsheet,
  Clock,
  Search
} from 'lucide-react';
import { apiFetch } from '../lib/api';

const STATUS_STYLES = {
  Created: 'bg-slate-100 text-slate-700 border border-slate-200',
  PendingVerification: 'bg-amber-50 text-amber-800 border border-amber-300',
  Paid: 'bg-emerald-50 text-emerald-700 border border-emerald-200',
  Failed: 'bg-red-50 text-red-700 border border-red-200',
  Expired: 'bg-slate-100 text-slate-500 border border-slate-200',
  RefundPending: 'bg-orange-50 text-orange-800 border border-orange-200',
  Refunded: 'bg-sky-50 text-sky-700 border border-sky-200'
};

const PaymentOrdersPanel = ({ onNotify }) => {
  const [orders, setOrders] = useState([]);
  const [filter, setFilter] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [rejectingId, setRejectingId] = useState(null);
  const [rejectReason, setRejectReason] = useState('UTR not found in bank statement');
  const [csvText, setCsvText] = useState('');
  const [csvAutoApprove, setCsvAutoApprove] = useState(false);
  const [csvResult, setCsvResult] = useState(null);

  const loadOrders = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const qs = filter === 'All' ? '' : `?status=${encodeURIComponent(filter)}`;
      const res = await apiFetch(`/api/payments/orders${qs}`);
      if (res.ok) {
        setOrders(await res.json());
      } else {
        const data = await res.json().catch(() => ({}));
        setLoadError(data.error || 'Could not load payment orders.');
      }
    } catch {
      setLoadError('Network error loading payment orders.');
    } finally {
      setLoading(false);
    }
  }, [filter]);

  useEffect(() => {
    loadOrders();
  }, [loadOrders]);

  const handleApprove = async (orderId) => {
    const res = await apiFetch(`/api/payments/orders/${orderId}/approve`, { method: 'POST' });
    const data = await res.json();
    onNotify?.({ type: res.ok ? 'success' : 'error', text: data.message || data.error });
    if (res.ok) loadOrders();
  };

  const handleReject = async (orderId) => {
    const res = await apiFetch(`/api/payments/orders/${orderId}/reject`, {
      method: 'POST',
      body: JSON.stringify({ rejection_reason: rejectReason.trim() || 'UTR could not be verified' })
    });
    const data = await res.json();
    onNotify?.({ type: res.ok ? 'success' : 'error', text: data.message || data.error });
    if (res.ok) {
      setRejectingId(null);
      loadOrders();
    }
  };

  const handleMarkRefunded = async (orderId) => {
    const res = await apiFetch(`/api/payments/orders/${orderId}/mark-refunded`, { method: 'POST' });
    const data = await res.json();
    onNotify?.({ type: res.ok ? 'success' : 'error', text: data.message || data.error });
    if (res.ok) loadOrders();
  };

  const handleCsvFile = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => setCsvText(String(reader.result || ''));
    reader.readAsText(file);
  };

  const handleReconcile = async (e) => {
    e.preventDefault();
    setCsvResult(null);
    const res = await apiFetch('/api/payments/reconcile-csv', {
      method: 'POST',
      body: JSON.stringify({ csvText, autoApprove: csvAutoApprove })
    });
    const data = await res.json();
    if (res.ok) {
      setCsvResult(data);
      if (csvAutoApprove && data.approvedCount > 0) loadOrders();
    } else {
      onNotify?.({ type: 'error', text: data.error || 'CSV reconciliation failed' });
    }
  };

  const pendingCount = orders.filter((o) => o.status === 'PendingVerification').length;
  const filteredOrders = orders.filter((o) => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      (o.merchant_txn_ref || '').toLowerCase().includes(q) ||
      (o.utr_reference || '').toLowerCase().includes(q) ||
      (o.Buyer?.Name || '').toLowerCase().includes(q) ||
      (o.Buyer?.Email || '').toLowerCase().includes(q) ||
      (o.Event?.Title || '').toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      <div className="p-5 rounded-2xl bg-white border border-brand-gray-light shadow-card flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-full bg-brand-yellow flex items-center justify-center text-brand-black">
            <IndianRupee size={17} />
          </div>
          <div>
            <h2 className="font-condensed text-xl tracking-wider text-brand-black">PAYMENTS &amp; UTR VERIFICATION</h2>
            <p className="text-[11px] text-brand-gray">Review Razorpay Test orders, verify 12-digit UPI UTR references, and handle refunds.</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {pendingCount > 0 && (
            <span className="pill-badge bg-amber-100 text-amber-800 border border-amber-300 inline-flex items-center gap-1">
              <Clock size={11} /> {pendingCount} awaiting UTR review
            </span>
          )}
          <div className="relative">
            <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-brand-gray" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search UTR, ref, buyer..."
              className="input-dbtm py-1.5 pl-8 pr-3 text-xs w-48"
            />
          </div>
          <select
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            className="input-dbtm py-1.5 px-3 text-xs w-auto"
          >
            <option value="All">All Statuses</option>
            <option value="PendingVerification">Pending Verification</option>
            <option value="Created">Seat Hold Active</option>
            <option value="Paid">Paid</option>
            <option value="RefundPending">Refund Pending</option>
            <option value="Refunded">Refunded</option>
            <option value="Failed">Rejected / Failed</option>
            <option value="Expired">Expired Holds</option>
          </select>
          <button
            type="button"
            onClick={loadOrders}
            className="p-2 rounded-full border border-brand-gray-light hover:bg-brand-off-white cursor-pointer"
            title="Refresh orders"
          >
            <RefreshCcw size={14} />
          </button>
        </div>
      </div>

      <div className="rounded-2xl overflow-hidden bg-white border border-brand-gray-light shadow-card">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-brand-off-white font-condensed text-[11px] uppercase tracking-widest text-brand-gray border-b border-brand-gray-light">
              <tr>
                <th className="py-3 px-5">REF / EVENT</th>
                <th className="py-3 px-5">BUYER</th>
                <th className="py-3 px-5">AMOUNT</th>
                <th className="py-3 px-5">UTR / GATEWAY</th>
                <th className="py-3 px-5">STATUS</th>
                <th className="py-3 px-5 text-right">ACTION</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-brand-gray-light">
              {loading ? (
                <tr><td colSpan={6} className="py-8 text-center text-brand-gray">Loading payment orders...</td></tr>
              ) : loadError ? (
                <tr><td colSpan={6} className="py-8 text-center text-red-600 font-semibold">{loadError}</td></tr>
              ) : filteredOrders.length === 0 ? (
                <tr><td colSpan={6} className="py-8 text-center text-brand-gray">No payment orders found for this filter.</td></tr>
              ) : (
                filteredOrders.map((o) => (
                  <tr key={o.order_id} className="hover:bg-brand-off-white/40">
                    <td className="py-3.5 px-5">
                      <div className="font-mono font-bold text-[11px] text-brand-black">{o.merchant_txn_ref}</div>
                      <div className="text-[11px] text-brand-gray">{o.Event?.Title || `Event #${o.event_id}`}</div>
                    </td>
                    <td className="py-3.5 px-5">
                      <div className="font-semibold text-brand-black">{o.Buyer?.Name}</div>
                      <div className="text-[11px] text-brand-gray">{o.Buyer?.Email}</div>
                    </td>
                    <td className="py-3.5 px-5 font-bold">₹{(Number(o.amount_paise) / 100).toFixed(2)}</td>
                    <td className="py-3.5 px-5">
                      <div className="text-[10px] font-bold uppercase text-brand-gray">{o.provider === 'RAZORPAY_TEST' ? 'Razorpay Test' : 'Direct UPI'}</div>
                      <div className="font-mono text-[11px] text-brand-black">
                        {o.utr_reference || o.provider_payment_id || '—'}
                      </div>
                    </td>
                    <td className="py-3.5 px-5">
                      <span className={`pill-badge text-[10px] ${STATUS_STYLES[o.status] || 'bg-slate-100'}`}>
                        {o.status}
                      </span>
                      {o.rejection_reason && (
                        <div className="text-[10px] text-red-600 mt-1 max-w-[160px] truncate" title={o.rejection_reason}>
                          {o.rejection_reason}
                        </div>
                      )}
                    </td>
                    <td className="py-3.5 px-5 text-right space-x-1.5 whitespace-nowrap">
                      {o.status === 'PendingVerification' && (
                        <>
                          <button
                            onClick={() => handleApprove(o.order_id)}
                            className="btn-pill-yellow btn-pill-sm inline-flex items-center gap-1 cursor-pointer"
                          >
                            <CheckCircle2 size={12} /> APPROVE
                          </button>
                          <button
                            onClick={() => setRejectingId(rejectingId === o.order_id ? null : o.order_id)}
                            className="btn-pill-outline btn-pill-sm text-red-600 border-red-200 hover:bg-red-50 inline-flex items-center gap-1 cursor-pointer"
                          >
                            <XCircle size={12} /> REJECT
                          </button>
                        </>
                      )}
                      {o.status === 'RefundPending' && (
                        <button
                          onClick={() => handleMarkRefunded(o.order_id)}
                          className="btn-pill-black btn-pill-sm cursor-pointer"
                        >
                          MARK REFUNDED
                        </button>
                      )}
                      {rejectingId === o.order_id && (
                        <div className="mt-2 flex items-center justify-end gap-1.5">
                          <input
                            type="text"
                            value={rejectReason}
                            onChange={(e) => setRejectReason(e.target.value)}
                            className="input-dbtm py-1 px-2 text-[11px] w-48"
                            placeholder="Reason"
                          />
                          <button onClick={() => handleReject(o.order_id)} className="px-2.5 py-1 rounded-full bg-red-600 text-white text-[10px] font-bold cursor-pointer">
                            CONFIRM
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <form onSubmit={handleReconcile} className="p-5 rounded-2xl bg-white border border-brand-gray-light shadow-card space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <FileSpreadsheet size={16} className="text-amber-500" />
            <h3 className="font-bold text-sm text-brand-black">Bank Statement CSV Reconciliation (Direct UPI)</h3>
          </div>
          <label className="text-[11px] font-bold text-brand-black underline cursor-pointer">
            Upload .csv file
            <input type="file" accept=".csv,.txt" onChange={handleCsvFile} className="hidden" />
          </label>
        </div>
        <textarea
          rows={3}
          value={csvText}
          onChange={(e) => setCsvText(e.target.value)}
          placeholder="Paste bank statement lines containing 12-digit UTR numbers and rupee amounts..."
          className="input-dbtm font-mono text-[11px]"
        />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <label className="inline-flex items-center gap-2 text-xs text-brand-gray-dark cursor-pointer">
            <input
              type="checkbox"
              checked={csvAutoApprove}
              onChange={(e) => setCsvAutoApprove(e.target.checked)}
            />
            <span>Automatically approve exact UTR + amount matches</span>
          </label>
          <button type="submit" disabled={!csvText.trim()} className="btn-pill-black btn-pill-sm cursor-pointer disabled:opacity-50">
            CHECK STATEMENT
          </button>
        </div>

        {csvResult && (
          <div className="p-3 rounded-xl bg-brand-off-white border border-brand-gray-light text-xs space-y-1">
            <div className="font-bold text-brand-black">
              Matched: {csvResult.matchedCount} • Approved: {csvResult.approvedCount} • Amount Mismatch: {csvResult.mismatchCount}
            </div>
            {csvResult.matched?.map((m) => (
              <div key={m.order_id} className="text-emerald-700 font-mono text-[11px]">
                MATCH {m.merchant_txn_ref} • UTR {m.utr} • ₹{m.amount_rupees.toFixed(2)}
              </div>
            ))}
            {csvResult.amountMismatch?.map((m) => (
              <div key={m.order_id} className="text-red-700 font-mono text-[11px]">
                MISMATCH {m.merchant_txn_ref} • UTR {m.utr} (expected ₹{m.expected_rupees.toFixed(2)})
              </div>
            ))}
          </div>
        )}
      </form>
    </div>
  );
};

export default PaymentOrdersPanel;
