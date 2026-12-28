import React, { useState, useEffect } from 'react';
import { api } from '../../services/api';
import { DigitalDownloadItem } from '../../types';
import { Download, RefreshCw, ShieldAlert, CheckCircle2, RotateCcw } from 'lucide-react';

export const AdminDownloads: React.FC = () => {
  const [downloads, setDownloads] = useState<DigitalDownloadItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadDownloads();
  }, []);

  const loadDownloads = async () => {
    try {
      setLoading(true);
      const res = await api.downloads.adminGetAll();
      setDownloads(res.downloads || []);
    } catch (err) {
      console.error('Failed to load digital downloads:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleToggleStatus = async (item: DigitalDownloadItem) => {
    const nextStatus = item.status === 'active' ? 'revoked' : 'active';
    try {
      await api.downloads.adminUpdate(item.download_id, { status: nextStatus });
      await loadDownloads();
    } catch (err: any) {
      alert(err.message || 'Failed to update download access');
    }
  };

  const handleResetCount = async (item: DigitalDownloadItem) => {
    try {
      await api.downloads.adminUpdate(item.download_id, {
        reset_count: true,
        max_downloads: Math.max(5, item.max_downloads),
      });
      await loadDownloads();
    } catch (err: any) {
      alert(err.message || 'Failed to reset download count');
    }
  };

  return (
    <div className="space-y-6 text-left">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-gray-200">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-gray-900 flex items-center gap-2">
            <Download className="text-indigo-600" size={24} />
            <span>Authorised Digital Downloads & Entitlements</span>
          </h1>
          <p className="text-xs text-gray-500 mt-0.5">
            Track paid customer downloads for project reports, PPTs, source code & circuit diagrams, or revoke access on refund.
          </p>
        </div>
        <button
          onClick={loadDownloads}
          className="px-3 py-2 bg-gray-100 hover:bg-gray-200 rounded-lg text-xs font-bold text-gray-700 flex items-center gap-1.5"
        >
          <RefreshCw size={14} />
          <span>Refresh</span>
        </button>
      </div>

      <div className="bg-white rounded-xl border border-gray-200 shadow-xs overflow-hidden">
        {loading ? (
          <div className="p-10 text-center text-xs text-gray-500">Loading digital download entitlements...</div>
        ) : downloads.length === 0 ? (
          <div className="p-10 text-center text-xs text-gray-500">
            No paid digital project downloads unlocked yet. Digital items unlock automatically once payment is marked Paid.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="bg-gray-50 text-gray-600 font-bold border-b border-gray-200">
                  <th className="py-3 px-3">Order & Customer</th>
                  <th className="py-3 px-3">Project & Resource</th>
                  <th className="py-3 px-3">Usage</th>
                  <th className="py-3 px-3">Status</th>
                  <th className="py-3 px-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {downloads.map((d) => (
                  <tr key={d.download_id} className="hover:bg-gray-50/70">
                    <td className="py-3 px-3">
                      <div className="font-mono font-bold text-gray-900">{d.order_number}</div>
                      <div className="text-[11px] text-gray-500">{d.customer_email}</div>
                    </td>
                    <td className="py-3 px-3">
                      <div className="font-bold text-gray-900">{d.resource_title}</div>
                      <div className="text-[11px] text-gray-500 font-mono">{d.file_name}</div>
                    </td>
                    <td className="py-3 px-3 font-semibold text-gray-800">
                      {d.download_count} / {d.max_downloads}
                    </td>
                    <td className="py-3 px-3">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold inline-flex items-center gap-1 ${
                          d.status === 'active'
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-red-100 text-red-800'
                        }`}
                      >
                        {d.status === 'active' ? <CheckCircle2 size={11} /> : <ShieldAlert size={11} />}
                        {d.status.toUpperCase()}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-right space-x-2">
                      <button
                        onClick={() => handleResetCount(d)}
                        className="px-2.5 py-1 bg-gray-100 hover:bg-gray-200 rounded font-semibold text-gray-700 inline-flex items-center gap-1"
                      >
                        <RotateCcw size={12} />
                        <span>Reset Quota</span>
                      </button>
                      <button
                        onClick={() => handleToggleStatus(d)}
                        className={`px-2.5 py-1 rounded font-bold text-white ${
                          d.status === 'active'
                            ? 'bg-red-600 hover:bg-red-700'
                            : 'bg-emerald-600 hover:bg-emerald-700'
                        }`}
                      >
                        {d.status === 'active' ? 'Revoke' : 'Restore'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
