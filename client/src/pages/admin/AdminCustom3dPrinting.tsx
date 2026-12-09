import React, { useState, useEffect, useCallback } from 'react';
import {
  Box,
  Search,
  RefreshCw,
  Download,
  Eye,
  CheckCircle2,
  XCircle,
  Edit3,
  Settings,
  X,
  IndianRupee,
  Loader2,
  TrendingUp,
  History,
  AlertCircle
} from 'lucide-react';
import { api } from '../../services/api';
import { CustomPrintingOrderRecord } from '../../types';
import { StlViewer3D } from '../../components/StlViewer3D';

const ORDER_STATUSES = [
  'Pending',
  'Under Review',
  'Quotation Approved',
  'Payment Pending',
  'Printing',
  'Quality Check',
  'Ready for Dispatch',
  'Shipped',
  'Delivered',
  'Rejected'
];

const PAYMENT_STATUSES = [
  'Pending Payment',
  'Pending Payment (COD)',
  'Pending Verification',
  'Paid',
  'Failed',
  'Refunded'
];

export const AdminCustom3dPrinting: React.FC = () => {
  const [orders, setOrders] = useState<CustomPrintingOrderRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [successMsg, setSuccessMsg] = useState<string>('');

  // Pricing & Slicer Settings state
  const [showSettings, setShowSettings] = useState(false);
  const [settingsLoading, setSettingsLoading] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);
  const [ratePerGram, setRatePerGram] = useState<number>(10);
  const [plaDensity, setPlaDensity] = useState<number>(1.24);
  const [printerProfile, setPrinterProfile] = useState<any>({
    profileName: 'VK Standard FDM 0.4mm PLA',
    nozzleDiameterMm: 0.4,
    wallLineCount: 2,
    topBottomThicknessMm: 0.8,
    printSpeedMmS: 50,
    infillSpeedMmS: 60
  });
  const [internalCosts, setInternalCosts] = useState<any>({
    plaCostPerGram: 1.8,
    electricityCostPerHour: 12,
    wastagePercent: 8,
    machineCostPerHour: 25
  });
  const [auditLogs, setAuditLogs] = useState<any[]>([]);

  // Live 3D STL Preview Modal
  const [previewOrder, setPreviewOrder] = useState<CustomPrintingOrderRecord | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [retryingWaId, setRetryingWaId] = useState<string | null>(null);

  // Edit Quote & Status Modal
  const [editingOrder, setEditingOrder] = useState<CustomPrintingOrderRecord | null>(null);
  const [editForm, setEditForm] = useState<{
    orderStatus: string;
    paymentStatus: string;
    estimatedWeight: number;
    ratePerGram: number;
    printingSubtotal: number;
    shippingCharge: number;
    adminNotes: string;
  } | null>(null);
  const [savingOrder, setSavingOrder] = useState(false);

  const loadOrders = useCallback(async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const res = await api.custom3dPrinting.adminGetOrders({
        status: statusFilter,
        search: searchTerm.trim() || undefined
      });
      setOrders(res.orders || []);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to load custom 3D printing orders.');
    } finally {
      setLoading(false);
    }
  }, [statusFilter, searchTerm]);

  const loadSettings = useCallback(async () => {
    setSettingsLoading(true);
    try {
      const res = await api.custom3dPrinting.adminGetSettings();
      if (res.settings) {
        setRatePerGram(res.settings.ratePerGram);
        setPlaDensity(res.settings.plaDensityGPerCm3);
        setPrinterProfile(res.settings.printerProfile || printerProfile);
        setInternalCosts(res.settings.internalCosts || internalCosts);
      }
      setAuditLogs(res.auditLogs || []);
    } catch {}
    finally {
      setSettingsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadOrders();
  }, [loadOrders]);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    setErrorMsg('');
    setSuccessMsg('');
    try {
      await api.custom3dPrinting.adminUpdateSettings({
        ratePerGram: Number(ratePerGram),
        plaDensityGPerCm3: Number(plaDensity),
        printerProfile,
        internalCosts
      });
      setSuccessMsg(`Saved 3D printing settings (Rate: ₹${ratePerGram}/gram) & recorded audit log.`);
      await loadSettings();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to update settings.');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleDownloadStl = async (order: CustomPrintingOrderRecord) => {
    setDownloadingId(order.orderId);
    setErrorMsg('');
    try {
      const buffer = await api.custom3dPrinting.fetchStlBuffer(order.stlFileId, true);
      const blob = new Blob([buffer], { type: 'model/stl' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = order.originalFileName || `${order.orderId}.stl`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not download STL file.');
    } finally {
      setDownloadingId(null);
    }
  };

  const handleQuickApprove = async (order: CustomPrintingOrderRecord) => {
    setErrorMsg('');
    setSuccessMsg('');
    try {
      await api.custom3dPrinting.adminApproveOrder(order.orderId, {});
      setSuccessMsg(`Order ${order.orderId} marked as Quotation Approved.`);
      await loadOrders();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to approve order.');
    }
  };

  const handleQuickReject = async (order: CustomPrintingOrderRecord) => {
    const reason = window.prompt(`Enter rejection note for ${order.orderId}:`, order.adminNotes || 'Model not printable');
    if (reason === null) return;
    setErrorMsg('');
    setSuccessMsg('');
    try {
      await api.custom3dPrinting.adminRejectOrder(order.orderId, reason);
      setSuccessMsg(`Order ${order.orderId} rejected.`);
      await loadOrders();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to reject order.');
    }
  };

  const handleRetryWhatsApp = async (order: CustomPrintingOrderRecord) => {
    setRetryingWaId(order.orderId);
    setErrorMsg('');
    setSuccessMsg('');
    try {
      const res = await api.custom3dPrinting.adminRetryWhatsApp(order.orderId);
      if (res.success) {
        setSuccessMsg(`Owner WhatsApp sent for ${order.orderId} (Msg ID: ${res.whatsappNotification.messageId || 'OK'}).`);
      } else {
        setErrorMsg(`WhatsApp delivery failed for ${order.orderId}: ${res.whatsappNotification.error || 'Check Cloud API credentials.'}`);
      }
      await loadOrders();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to retry WhatsApp notification.');
    } finally {
      setRetryingWaId(null);
    }
  };

  const openEditModal = (order: CustomPrintingOrderRecord) => {
    setEditingOrder(order);
    setEditForm({
      orderStatus: order.orderStatus,
      paymentStatus: order.paymentStatus,
      estimatedWeight: order.estimatedWeight,
      ratePerGram: order.ratePerGram,
      printingSubtotal: order.printingSubtotal,
      shippingCharge: order.shippingCharge,
      adminNotes: order.adminNotes || ''
    });
  };

  const handleSaveOrderEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingOrder || !editForm) return;
    setSavingOrder(true);
    setErrorMsg('');
    try {
      await api.custom3dPrinting.adminUpdateOrder(editingOrder.orderId, editForm);
      setSuccessMsg(`Updated custom 3D printing order ${editingOrder.orderId}.`);
      setEditingOrder(null);
      setEditForm(null);
      await loadOrders();
      await loadSettings();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to update custom 3D printing order.');
    } finally {
      setSavingOrder(false);
    }
  };

  const activeQueueCount = orders.filter((o) =>
    ['Pending', 'Under Review', 'Quotation Approved', 'Payment Pending', 'Printing', 'Quality Check'].includes(
      o.orderStatus
    )
  ).length;
  const totalRevenue = orders
    .filter((o) => o.orderStatus !== 'Rejected')
    .reduce((sum, o) => sum + Number(o.finalTotal || 0), 0);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-gray-900 flex items-center space-x-2">
            <Box className="text-amber-500" size={24} />
            <span>Custom 3D Printing Orders</span>
          </h1>
          <p className="text-xs text-gray-500 mt-1">
            Review STL submissions, preview 3D geometry, download print files, manage quotations &amp; PLA rate.
          </p>
        </div>

        <div className="flex items-center space-x-2.5">
          <button
            onClick={() => setShowSettings((s) => !s)}
            className="px-3.5 py-2 rounded-lg bg-slate-900 text-amber-400 hover:bg-slate-800 text-xs font-bold flex items-center space-x-1.5 shadow-sm transition"
          >
            <Settings size={14} />
            <span>Rate &amp; Slicer Settings (₹{ratePerGram}/g)</span>
          </button>

          <button
            onClick={loadOrders}
            disabled={loading}
            className="px-3.5 py-2 rounded-lg bg-white border border-gray-300 hover:bg-gray-50 text-xs font-bold text-gray-700 flex items-center space-x-1.5 transition"
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Feedback Alerts */}
      {errorMsg && (
        <div className="bg-red-50 border border-red-200 text-red-700 p-3 rounded-lg text-xs flex items-center space-x-2">
          <AlertCircle size={16} />
          <span>{errorMsg}</span>
        </div>
      )}
      {successMsg && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 p-3 rounded-lg text-xs flex items-center justify-between">
          <span className="font-semibold">{successMsg}</span>
          <button onClick={() => setSuccessMsg('')} className="text-emerald-700 hover:underline">
            Dismiss
          </button>
        </div>
      )}

      {/* KPI Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-sm">
          <div className="text-[11px] font-bold text-gray-500 uppercase">Total 3D Print Orders</div>
          <div className="text-2xl font-black text-gray-900 mt-1">{orders.length}</div>
        </div>
        <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-sm">
          <div className="text-[11px] font-bold text-gray-500 uppercase">Active Production Queue</div>
          <div className="text-2xl font-black text-amber-600 mt-1">{activeQueueCount}</div>
        </div>
        <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-sm">
          <div className="text-[11px] font-bold text-gray-500 uppercase">Total Print Revenue</div>
          <div className="text-2xl font-black text-emerald-700 mt-1">₹{totalRevenue.toLocaleString('en-IN')}</div>
        </div>
        <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-sm">
          <div className="text-[11px] font-bold text-gray-500 uppercase">Active PLA Selling Rate</div>
          <div className="text-2xl font-black text-gray-900 mt-1">₹{ratePerGram} / g</div>
        </div>
      </div>

      {/* Collapsible Rate, Printer Profile & Internal Cost Calculator Settings */}
      {showSettings && (
        <div className="bg-white rounded-xl border border-amber-300 p-5 shadow-sm space-y-5">
          <div className="flex items-center justify-between border-b border-gray-100 pb-3">
            <div>
              <h2 className="font-bold text-sm text-gray-900 flex items-center space-x-2">
                <IndianRupee size={16} className="text-amber-600" />
                <span>PLA Pricing Rate, Printer Profile &amp; Internal Production Cost Rules</span>
              </h2>
              <p className="text-[11px] text-gray-500">
                Changes to ₹/gram selling rate take effect immediately and are logged for audit compliance.
              </p>
            </div>
            <button onClick={() => setShowSettings(false)} className="text-gray-400 hover:text-gray-700">
              <X size={18} />
            </button>
          </div>

          {settingsLoading ? (
            <div className="py-6 text-center text-xs text-gray-500">Loading slicer &amp; cost settings...</div>
          ) : (
            <form onSubmit={handleSaveSettings} className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                <div className="bg-amber-50/70 p-3.5 rounded-lg border border-amber-200 space-y-2">
                  <div className="font-bold text-gray-900">Customer Pricing &amp; Material</div>
                  <div>
                    <label className="block text-[11px] text-gray-600 mb-1">Selling Rate (₹ per gram PLA)</label>
                    <input
                      type="number"
                      step="0.5"
                      min={0}
                      value={ratePerGram}
                      onChange={(e) => setRatePerGram(Number(e.target.value))}
                      className="w-full px-3 py-1.5 border border-gray-300 rounded font-bold bg-white"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-gray-600 mb-1">PLA Filament Density (g/cm³)</label>
                    <input
                      type="number"
                      step="0.01"
                      min={0.8}
                      max={2.5}
                      value={plaDensity}
                      onChange={(e) => setPlaDensity(Number(e.target.value))}
                      className="w-full px-3 py-1.5 border border-gray-300 rounded font-semibold bg-white"
                      required
                    />
                  </div>
                </div>

                <div className="bg-gray-50 p-3.5 rounded-lg border border-gray-200 space-y-2">
                  <div className="font-bold text-gray-900">FDM Printer Slicer Profile</div>
                  <div>
                    <label className="block text-[11px] text-gray-600 mb-1">Profile Name</label>
                    <input
                      type="text"
                      value={printerProfile.profileName || ''}
                      onChange={(e) => setPrinterProfile({ ...printerProfile, profileName: e.target.value })}
                      className="w-full px-3 py-1.5 border border-gray-300 rounded bg-white"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[11px] text-gray-600 mb-1">Nozzle (mm)</label>
                      <input
                        type="number"
                        step="0.1"
                        value={printerProfile.nozzleDiameterMm || 0.4}
                        onChange={(e) =>
                          setPrinterProfile({ ...printerProfile, nozzleDiameterMm: Number(e.target.value) })
                        }
                        className="w-full px-2 py-1.5 border border-gray-300 rounded bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-gray-600 mb-1">Wall Lines</label>
                      <input
                        type="number"
                        min={1}
                        max={8}
                        value={printerProfile.wallLineCount || 2}
                        onChange={(e) =>
                          setPrinterProfile({ ...printerProfile, wallLineCount: Number(e.target.value) })
                        }
                        className="w-full px-2 py-1.5 border border-gray-300 rounded bg-white"
                      />
                    </div>
                  </div>
                </div>

                <div className="bg-emerald-50/60 p-3.5 rounded-lg border border-emerald-200 space-y-2">
                  <div className="font-bold text-gray-900 flex items-center space-x-1">
                    <TrendingUp size={13} className="text-emerald-700" />
                    <span>Internal Cost &amp; Profit Tracking</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[11px] text-gray-600 mb-1">Raw PLA (₹/g)</label>
                      <input
                        type="number"
                        step="0.1"
                        value={internalCosts.plaCostPerGram}
                        onChange={(e) =>
                          setInternalCosts({ ...internalCosts, plaCostPerGram: Number(e.target.value) })
                        }
                        className="w-full px-2 py-1.5 border border-gray-300 rounded bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-gray-600 mb-1">Wastage (%)</label>
                      <input
                        type="number"
                        step="1"
                        value={internalCosts.wastagePercent}
                        onChange={(e) =>
                          setInternalCosts({ ...internalCosts, wastagePercent: Number(e.target.value) })
                        }
                        className="w-full px-2 py-1.5 border border-gray-300 rounded bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-gray-600 mb-1">Electricity (₹/hr)</label>
                      <input
                        type="number"
                        step="1"
                        value={internalCosts.electricityCostPerHour}
                        onChange={(e) =>
                          setInternalCosts({ ...internalCosts, electricityCostPerHour: Number(e.target.value) })
                        }
                        className="w-full px-2 py-1.5 border border-gray-300 rounded bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-gray-600 mb-1">Machine Wear (₹/hr)</label>
                      <input
                        type="number"
                        step="1"
                        value={internalCosts.machineCostPerHour}
                        onChange={(e) =>
                          setInternalCosts({ ...internalCosts, machineCostPerHour: Number(e.target.value) })
                        }
                        className="w-full px-2 py-1.5 border border-gray-300 rounded bg-white"
                      />
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={savingSettings}
                  className="bg-amber-400 hover:bg-amber-500 text-gray-950 font-bold px-5 py-2 rounded-lg text-xs shadow transition disabled:opacity-50"
                >
                  {savingSettings ? 'Saving Settings...' : 'Save Rate & Slicer Rules'}
                </button>
              </div>
            </form>
          )}

          {auditLogs.length > 0 && (
            <div className="border-t border-gray-100 pt-3">
              <div className="text-[11px] font-bold text-gray-600 mb-2 flex items-center space-x-1">
                <History size={12} />
                <span>Recent Rate &amp; Quotation Audit Trail</span>
              </div>
              <div className="max-h-32 overflow-y-auto space-y-1 text-[11px]">
                {auditLogs.slice(0, 8).map((log, i) => (
                  <div key={i} className="flex justify-between text-gray-500 bg-gray-50 px-2.5 py-1 rounded">
                    <span>
                      <strong className="text-gray-800">{log.action}</strong> by {log.admin_email} ({log.target_id})
                    </span>
                    <span className="font-mono text-[10px]">{log.created_at}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Search & Status Filter Bar */}
      <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-sm flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
        <div className="relative flex-1 max-w-md">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input
            type="text"
            placeholder="Search order ID, STL filename, customer or phone..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-3 py-2 border border-gray-300 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-amber-400"
          />
        </div>

        <div className="flex flex-wrap gap-2 items-center">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 border border-gray-300 rounded-lg text-xs font-semibold bg-white focus:outline-none focus:ring-2 focus:ring-amber-400"
          >
            <option value="all">All Order Statuses</option>
            {ORDER_STATUSES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Orders Table */}
      <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-gray-50 border-b border-gray-200 text-gray-600 uppercase text-[10px] tracking-wider">
                <th className="p-3.5 font-bold">Order / File</th>
                <th className="p-3.5 font-bold">Customer</th>
                <th className="p-3.5 font-bold">PLA Config &amp; Dimensions</th>
                <th className="p-3.5 font-bold">Weight &amp; Quotation</th>
                <th className="p-3.5 font-bold">Status &amp; Payment</th>
                <th className="p-3.5 font-bold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {loading ? (
                <tr>
                  <td colSpan={6} className="p-10 text-center text-gray-500">
                    <Loader2 size={24} className="animate-spin mx-auto mb-2 text-amber-500" />
                    Loading custom 3D printing orders...
                  </td>
                </tr>
              ) : orders.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-10 text-center text-gray-500">
                    No custom 3D printing orders found matching your filters.
                  </td>
                </tr>
              ) : (
                orders.map((order) => (
                  <tr key={order.orderId} className="hover:bg-amber-50/30 transition">
                    <td className="p-3.5 align-top">
                      <div className="font-mono font-bold text-gray-900">{order.orderId}</div>
                      {order.linkedOrderNumber && (
                        <div className="text-[10px] text-vk-blue font-semibold">
                          Storefront Order: {order.linkedOrderNumber}
                        </div>
                      )}
                      <div className="text-gray-700 font-semibold mt-1 truncate max-w-[190px]">
                        {order.originalFileName}
                      </div>
                      <div className="text-[10px] text-gray-400">
                        {(order.fileSize / 1024).toFixed(1)} KB
                      </div>
                    </td>

                    <td className="p-3.5 align-top">
                      <div className="font-bold text-gray-900">{order.customerName}</div>
                      <div className="text-gray-600">{order.customerPhone}</div>
                      {order.customerEmail && <div className="text-[10px] text-gray-400">{order.customerEmail}</div>}
                    </td>

                    <td className="p-3.5 align-top space-y-0.5">
                      <div className="font-semibold text-gray-800">
                        {order.material} • {order.infill}% infill • {order.layerHeight}mm
                      </div>
                      <div className="text-[11px] text-gray-600">Quality: {order.printQuality}</div>
                      <div className="text-[10px] font-mono text-gray-500">
                        {order.dimensions?.xMm}×{order.dimensions?.yMm}×{order.dimensions?.zMm} mm
                      </div>
                    </td>

                    <td className="p-3.5 align-top">
                      <div className="font-extrabold text-gray-900">
                        ₹{order.finalTotal.toLocaleString('en-IN')}
                      </div>
                      <div className="text-[11px] text-gray-600">
                        {order.estimatedWeight}g × {order.quantity} pcs @ ₹{order.ratePerGram}/g
                      </div>
                      <div className="text-[10px] text-gray-400">
                        Print: ₹{order.printingSubtotal} • Ship: ₹{order.shippingCharge}
                      </div>
                      {order.internalCostEstimate && (
                        <div className="text-[10px] text-emerald-700 font-semibold mt-0.5">
                          Est. Profit: ₹{order.internalCostEstimate.estimatedProfit}
                        </div>
                      )}
                    </td>

                    <td className="p-3.5 align-top space-y-1.5">
                      <span
                        className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          order.orderStatus === 'Delivered' || order.orderStatus === 'Quotation Approved'
                            ? 'bg-emerald-100 text-emerald-800'
                            : order.orderStatus === 'Rejected'
                              ? 'bg-red-100 text-red-700'
                              : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {order.orderStatus}
                      </span>
                      <div className="text-[10px] text-gray-500 font-medium">{order.paymentStatus}</div>
                      <div className="pt-0.5">
                        <span
                          className={`inline-block px-1.5 py-0.5 rounded text-[9px] font-bold ${
                            order.whatsappNotificationStatus === 'SENT'
                              ? 'bg-emerald-100 text-emerald-800'
                              : order.whatsappNotificationStatus === 'FAILED'
                                ? 'bg-red-100 text-red-700'
                                : 'bg-gray-100 text-gray-700'
                          }`}
                          title={order.whatsappNotificationError || order.whatsappMessageId || ''}
                        >
                          WA Owner: {order.whatsappNotificationStatus || 'PENDING'}
                        </span>
                        {order.whatsappNotificationError && (
                          <div className="text-[9px] text-red-600 truncate max-w-[140px]" title={order.whatsappNotificationError}>
                            {order.whatsappNotificationError}
                          </div>
                        )}
                      </div>
                    </td>

                    <td className="p-3.5 align-top text-right">
                      <div className="inline-flex flex-wrap justify-end gap-1.5">
                        <button
                          onClick={() => setPreviewOrder(order)}
                          className="px-2.5 py-1.5 rounded bg-slate-900 text-white hover:bg-slate-800 font-semibold inline-flex items-center space-x-1"
                          title="Interactive 3D STL Preview"
                        >
                          <Eye size={12} />
                          <span>3D Preview</span>
                        </button>

                        <button
                          onClick={() => handleDownloadStl(order)}
                          disabled={downloadingId === order.orderId}
                          className="px-2.5 py-1.5 rounded border border-gray-300 bg-white hover:bg-gray-50 text-gray-800 font-semibold inline-flex items-center space-x-1"
                          title="Download STL File"
                        >
                          <Download size={12} />
                          <span>{downloadingId === order.orderId ? '...' : 'STL'}</span>
                        </button>

                        <button
                          onClick={() => openEditModal(order)}
                          className="px-2.5 py-1.5 rounded border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 font-semibold inline-flex items-center space-x-1"
                          title="Edit Quotation, Shipping & Status"
                        >
                          <Edit3 size={12} />
                          <span>Manage</span>
                        </button>

                        {order.whatsappNotificationStatus !== 'SENT' && (
                          <button
                            onClick={() => handleRetryWhatsApp(order)}
                            disabled={retryingWaId === order.orderId}
                            className="px-2 py-1.5 rounded border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-900 font-semibold inline-flex items-center space-x-1"
                            title="Retry Owner WhatsApp Notification"
                          >
                            <RefreshCw size={11} className={retryingWaId === order.orderId ? 'animate-spin' : ''} />
                            <span>Retry WA</span>
                          </button>
                        )}

                        {order.orderStatus !== 'Quotation Approved' && order.orderStatus !== 'Rejected' && (
                          <button
                            onClick={() => handleQuickApprove(order)}
                            className="p-1.5 rounded bg-emerald-100 hover:bg-emerald-200 text-emerald-800"
                            title="Approve Quotation"
                          >
                            <CheckCircle2 size={14} />
                          </button>
                        )}
                        {order.orderStatus !== 'Rejected' && (
                          <button
                            onClick={() => handleQuickReject(order)}
                            className="p-1.5 rounded bg-red-100 hover:bg-red-200 text-red-700"
                            title="Reject Order"
                          >
                            <XCircle size={14} />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Live Admin STL 3D Preview Modal */}
      {previewOrder && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-4xl w-full overflow-hidden shadow-2xl border border-gray-200">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-gray-200 bg-gray-50">
              <div>
                <h3 className="font-bold text-sm text-gray-900">
                  3D STL Model Inspection: {previewOrder.originalFileName}
                </h3>
                <p className="text-[11px] text-gray-500">
                  Order {previewOrder.orderId} • {previewOrder.material} • {previewOrder.infill}% Infill •{' '}
                  {previewOrder.layerHeight} mm Layer • Est. {previewOrder.estimatedWeight}g × {previewOrder.quantity}
                </p>
              </div>
              <div className="flex items-center space-x-2">
                <button
                  onClick={() => handleDownloadStl(previewOrder)}
                  className="px-3 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-500 text-gray-950 font-bold text-xs flex items-center space-x-1"
                >
                  <Download size={13} />
                  <span>Download STL</span>
                </button>
                <button
                  onClick={() => setPreviewOrder(null)}
                  className="p-1.5 rounded-lg text-gray-500 hover:bg-gray-200"
                >
                  <X size={18} />
                </button>
              </div>
            </div>
            <div className="p-4">
              <StlViewer3D
                stlFileId={previewOrder.stlFileId}
                isAdmin={true}
                fileName={previewOrder.originalFileName}
                serverDimensions={previewOrder.dimensions}
                heightClass="h-[460px]"
              />
            </div>
          </div>
        </div>
      )}

      {/* Admin Order Status, Quote & Shipping Editor Modal */}
      {editingOrder && editForm && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-5 shadow-2xl border border-gray-200 space-y-4">
            <div className="flex items-center justify-between border-b border-gray-100 pb-3">
              <div>
                <h3 className="font-bold text-sm text-gray-900">Manage Custom Order {editingOrder.orderId}</h3>
                <p className="text-[11px] text-gray-500">{editingOrder.originalFileName}</p>
              </div>
              <button
                onClick={() => {
                  setEditingOrder(null);
                  setEditForm(null);
                }}
                className="text-gray-400 hover:text-gray-700"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSaveOrderEdit} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-gray-700 mb-1">Order Status</label>
                  <select
                    value={editForm.orderStatus}
                    onChange={(e) => setEditForm({ ...editForm, orderStatus: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg font-semibold"
                  >
                    {ORDER_STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-gray-700 mb-1">Payment Status</label>
                  <select
                    value={editForm.paymentStatus}
                    onChange={(e) => setEditForm({ ...editForm, paymentStatus: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg font-semibold"
                  >
                    {PAYMENT_STATUSES.map((ps) => (
                      <option key={ps} value={ps}>
                        {ps}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-gray-700 mb-1">Printing Subtotal (₹)</label>
                  <input
                    type="number"
                    step="0.01"
                    min={0}
                    value={editForm.printingSubtotal}
                    onChange={(e) => setEditForm({ ...editForm, printingSubtotal: Number(e.target.value) })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg font-bold"
                  />
                </div>
                <div>
                  <label className="block font-bold text-gray-700 mb-1">Shipping Charge (₹)</label>
                  <input
                    type="number"
                    step="0.01"
                    min={0}
                    value={editForm.shippingCharge}
                    onChange={(e) => setEditForm({ ...editForm, shippingCharge: Number(e.target.value) })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg font-bold"
                  />
                </div>
              </div>

              <div className="bg-gray-50 p-3 rounded-lg border border-gray-200 flex justify-between font-bold text-gray-900">
                <span>Updated Final Total:</span>
                <span className="text-amber-700">
                  ₹{(Math.round((editForm.printingSubtotal + editForm.shippingCharge) * 100) / 100).toLocaleString('en-IN')}
                </span>
              </div>

              <div>
                <label className="block font-bold text-gray-700 mb-1">Admin / Print Floor Notes</label>
                <textarea
                  rows={3}
                  value={editForm.adminNotes}
                  onChange={(e) => setEditForm({ ...editForm, adminNotes: e.target.value })}
                  placeholder="Bed adhesion instructions, support notes, dispatch updates..."
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                />
              </div>

              <div className="flex justify-end space-x-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setEditingOrder(null);
                    setEditForm(null);
                  }}
                  className="px-4 py-2 rounded-lg border border-gray-300 text-gray-700 font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingOrder}
                  className="px-5 py-2 rounded-lg bg-amber-400 hover:bg-amber-500 text-gray-950 font-bold shadow disabled:opacity-50"
                >
                  {savingOrder ? 'Saving...' : 'Save Order Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
