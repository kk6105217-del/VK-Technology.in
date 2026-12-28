import React, { useState, useEffect } from 'react';
import { api } from '../../services/api';
import { ProjectEnquiry, ProjectEnquiryStatus } from '../../types';
import {
  Wrench,
  Search,
  RefreshCw,
  IndianRupee,
  CheckCircle2,
  X
} from 'lucide-react';

const STATUS_OPTIONS: ProjectEnquiryStatus[] = [
  'Submitted',
  'Under Review',
  'Quotation Sent',
  'Accepted',
  'Advance Paid',
  'In Development',
  'Testing',
  'Ready for Dispatch',
  'Completed',
  'Rejected',
];

export const AdminEnquiries: React.FC = () => {
  const [enquiries, setEnquiries] = useState<ProjectEnquiry[]>([]);
  const [stats, setStats] = useState({ total: 0, submitted: 0, quoted: 0, active_builds: 0, completed: 0 });
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<ProjectEnquiry | null>(null);
  const [saving, setSaving] = useState(false);

  // Edit modal form state
  const [editStatus, setEditStatus] = useState<ProjectEnquiryStatus>('Quotation Sent');
  const [editQuoted, setEditQuoted] = useState('');
  const [editAdvance, setEditAdvance] = useState('');
  const [editDays, setEditDays] = useState('');
  const [editQuoteNotes, setEditQuoteNotes] = useState('');
  const [editPaymentStatus, setEditPaymentStatus] = useState('Unpaid');
  const [editAdminNotes, setEditAdminNotes] = useState('');

  useEffect(() => {
    loadEnquiries();
  }, [statusFilter]);

  const loadEnquiries = async () => {
    try {
      setLoading(true);
      const res = await api.enquiries.adminGetAll({
        status: statusFilter,
        search: search.trim() || undefined,
      });
      setEnquiries(res.enquiries || []);
      if (res.stats) setStats(res.stats);
    } catch (err) {
      console.error('Failed to load project enquiries:', err);
    } finally {
      setLoading(false);
    }
  };

  const openModal = (enq: ProjectEnquiry) => {
    setSelected(enq);
    setEditStatus(enq.status);
    setEditQuoted(enq.quoted_amount !== null && enq.quoted_amount !== undefined ? String(enq.quoted_amount) : '');
    setEditAdvance(enq.advance_amount !== null && enq.advance_amount !== undefined ? String(enq.advance_amount) : '');
    setEditDays(enq.estimated_days || '7-10 Business Days');
    setEditQuoteNotes(enq.quotation_notes || '');
    setEditPaymentStatus(enq.payment_status || 'Unpaid');
    setEditAdminNotes(enq.admin_notes || '');
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    try {
      setSaving(true);
      await api.enquiries.adminUpdate(selected.enquiry_number, {
        status: editStatus,
        quoted_amount: editQuoted.trim() === '' ? null : Number(editQuoted),
        advance_amount: editAdvance.trim() === '' ? null : Number(editAdvance),
        estimated_days: editDays.trim() || undefined,
        quotation_notes: editQuoteNotes.trim() || undefined,
        payment_status: editPaymentStatus,
        admin_notes: editAdminNotes.trim() || undefined,
      });
      setSelected(null);
      await loadEnquiries();
    } catch (err: any) {
      alert(err.message || 'Failed to update enquiry');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 text-left">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-gray-200">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-gray-900 flex items-center gap-2">
            <Wrench className="text-amber-500" size={24} />
            <span>Custom Project Enquiries & Quotations</span>
          </h1>
          <p className="text-xs text-gray-500 mt-0.5">
            Review customer hardware/IoT requirements, prepare price quotations, and track build milestones.
          </p>
        </div>
        <button
          onClick={loadEnquiries}
          className="px-3 py-2 bg-gray-100 hover:bg-gray-200 rounded-lg text-xs font-bold text-gray-700 flex items-center gap-1.5"
        >
          <RefreshCw size={14} />
          <span>Refresh</span>
        </button>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-xs">
          <span className="text-[11px] font-bold text-gray-500 uppercase">Total Leads</span>
          <div className="text-2xl font-black text-gray-900 mt-1">{stats.total}</div>
        </div>
        <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-xs">
          <span className="text-[11px] font-bold text-amber-700 uppercase">New / Reviewing</span>
          <div className="text-2xl font-black text-amber-700 mt-1">{stats.submitted}</div>
        </div>
        <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-xs">
          <span className="text-[11px] font-bold text-indigo-700 uppercase">Quotation Sent</span>
          <div className="text-2xl font-black text-indigo-700 mt-1">{stats.quoted}</div>
        </div>
        <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-xs">
          <span className="text-[11px] font-bold text-blue-700 uppercase">In Development</span>
          <div className="text-2xl font-black text-blue-700 mt-1">{stats.active_builds}</div>
        </div>
        <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-xs">
          <span className="text-[11px] font-bold text-emerald-700 uppercase">Completed</span>
          <div className="text-2xl font-black text-emerald-700 mt-1">{stats.completed}</div>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-xs flex flex-col sm:flex-row gap-3 items-center justify-between">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            loadEnquiries();
          }}
          className="relative w-full sm:w-80 flex gap-2"
        >
          <div className="relative flex-1">
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search ENQ ID, customer, or title..."
              className="w-full pl-9 pr-3 py-2 border border-gray-300 rounded-lg text-xs"
            />
            <Search size={14} className="absolute left-3 top-2.5 text-gray-400" />
          </div>
          <button type="submit" className="px-3 py-2 bg-gray-900 text-white rounded-lg text-xs font-bold">
            Find
          </button>
        </form>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2 border border-gray-300 rounded-lg text-xs font-semibold bg-white"
        >
          <option value="all">All Statuses</option>
          {STATUS_OPTIONS.map((st) => (
            <option key={st} value={st}>{st}</option>
          ))}
        </select>
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl border border-gray-200 shadow-xs overflow-hidden">
        {loading ? (
          <div className="p-10 text-center text-xs text-gray-500">Loading enquiries...</div>
        ) : enquiries.length === 0 ? (
          <div className="p-10 text-center text-xs text-gray-500">No custom project enquiries match this filter.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="bg-gray-50 text-gray-600 font-bold border-b border-gray-200">
                  <th className="py-3 px-3">Enquiry ID</th>
                  <th className="py-3 px-3">Project & Category</th>
                  <th className="py-3 px-3">Customer</th>
                  <th className="py-3 px-3">Quote / Budget</th>
                  <th className="py-3 px-3">Status</th>
                  <th className="py-3 px-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {enquiries.map((enq) => (
                  <tr key={enq.enquiry_number} className="hover:bg-gray-50/70">
                    <td className="py-3 px-3 font-mono font-bold text-amber-800">{enq.enquiry_number}</td>
                    <td className="py-3 px-3">
                      <div className="font-bold text-gray-900">{enq.project_title}</div>
                      <div className="text-[11px] text-gray-500">
                        {enq.category} • {enq.deliverable_type}
                      </div>
                    </td>
                    <td className="py-3 px-3">
                      <div className="font-semibold text-gray-900">{enq.customer_name}</div>
                      <div className="text-[11px] text-gray-500">{enq.customer_phone} • {enq.customer_email}</div>
                    </td>
                    <td className="py-3 px-3">
                      {enq.quoted_amount ? (
                        <div className="font-black text-emerald-700">₹{enq.quoted_amount.toLocaleString('en-IN')}</div>
                      ) : (
                        <div className="text-gray-500">Est: {enq.budget_range}</div>
                      )}
                      <div className="text-[10px] text-gray-400">{enq.payment_status}</div>
                    </td>
                    <td className="py-3 px-3">
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-900">
                        {enq.status}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-right">
                      <button
                        onClick={() => openModal(enq)}
                        className="px-3 py-1.5 bg-slate-900 hover:bg-amber-500 hover:text-slate-950 text-white rounded font-bold text-[11px] transition"
                      >
                        Prepare Quote / Manage
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Manage & Quotation Modal */}
      {selected && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-2xl w-full p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between border-b border-gray-200 pb-3">
              <div>
                <span className="font-mono text-xs font-bold text-amber-700">{selected.enquiry_number}</span>
                <h3 className="text-base font-extrabold text-gray-900">{selected.project_title}</h3>
              </div>
              <button onClick={() => setSelected(null)} className="p-1 text-gray-400 hover:text-gray-700">
                <X size={18} />
              </button>
            </div>

            <div className="bg-gray-50 border border-gray-200 rounded-lg p-3.5 text-xs space-y-1.5">
              <div><strong>Customer:</strong> {selected.customer_name} ({selected.customer_phone}, {selected.customer_email})</div>
              {selected.college_or_company && <div><strong>Organization:</strong> {selected.college_or_company}</div>}
              <div><strong>Controller & Deliverable:</strong> {selected.controller_preference || 'Flexible'} • {selected.deliverable_type} • Budget: {selected.budget_range}</div>
              {selected.utr_number && <div className="text-emerald-700 font-bold">Submitted Advance UTR: {selected.utr_number}</div>}
              <div className="pt-1 border-t border-gray-200">
                <strong>Requirements:</strong>
                <p className="text-gray-700 whitespace-pre-wrap mt-0.5">{selected.requirements}</p>
              </div>
            </div>

            <form onSubmit={handleSave} className="space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-gray-700 mb-1">Workflow Status</label>
                  <select
                    value={editStatus}
                    onChange={(e) => setEditStatus(e.target.value as ProjectEnquiryStatus)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg bg-white"
                  >
                    {STATUS_OPTIONS.map((st) => (
                      <option key={st} value={st}>{st}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-gray-700 mb-1">Payment Status</label>
                  <select
                    value={editPaymentStatus}
                    onChange={(e) => setEditPaymentStatus(e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg bg-white"
                  >
                    <option value="Not Quoted">Not Quoted</option>
                    <option value="Unpaid">Unpaid</option>
                    <option value="Advance Paid">Advance Paid</option>
                    <option value="Paid">Paid</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold text-gray-700 mb-1 flex items-center gap-1">
                    <IndianRupee size={12} /> Total Quotation (₹)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    value={editQuoted}
                    onChange={(e) => setEditQuoted(e.target.value)}
                    placeholder="e.g. 4500"
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg font-bold"
                  />
                </div>
                <div>
                  <label className="block font-bold text-gray-700 mb-1">Advance Requested (₹)</label>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    value={editAdvance}
                    onChange={(e) => setEditAdvance(e.target.value)}
                    placeholder="e.g. 2000"
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-bold text-gray-700 mb-1">Delivery Estimate</label>
                  <input
                    type="text"
                    value={editDays}
                    onChange={(e) => setEditDays(e.target.value)}
                    placeholder="7-10 Business Days"
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-gray-700 mb-1">Quotation Scope & Component Breakdown (Visible to Customer)</label>
                <textarea
                  rows={3}
                  value={editQuoteNotes}
                  onChange={(e) => setEditQuoteNotes(e.target.value)}
                  placeholder="Includes ESP32 assembly, PCB wiring, source code, and IEEE documentation..."
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                />
              </div>

              <div>
                <label className="block font-bold text-gray-700 mb-1">Internal Admin Notes (Private)</label>
                <input
                  type="text"
                  value={editAdminNotes}
                  onChange={(e) => setEditAdminNotes(e.target.value)}
                  placeholder="Internal notes..."
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-gray-100">
                <button
                  type="button"
                  onClick={() => setSelected(null)}
                  className="px-4 py-2 bg-gray-100 hover:bg-gray-200 rounded-lg font-bold text-gray-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 bg-amber-400 hover:bg-amber-500 text-slate-950 font-black rounded-lg flex items-center gap-1.5"
                >
                  <CheckCircle2 size={14} />
                  <span>{saving ? 'Saving...' : 'Save Quotation & Status'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
