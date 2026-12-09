import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  UploadCloud,
  Box,
  Layers,
  Scale,
  IndianRupee,
  ShoppingCart,
  Trash2,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  Loader2,
  ArrowRight,
  Clock,
  Ruler,
  ShieldCheck,
  User,
  Phone,
  Mail,
  MapPin
} from 'lucide-react';
import { StlViewer3D } from '../components/StlViewer3D';
import { api } from '../services/api';
import { useCart } from '../context/CartContext';
import { useAuth } from '../context/AuthContext';
import { CustomPrintingOrderRecord } from '../types';

const DEFAULT_INFILLS = [10, 15, 20, 25, 30, 50, 75, 100];
const DEFAULT_LAYER_HEIGHTS = [0.12, 0.16, 0.20, 0.28];
const DEFAULT_QUALITIES = ['Draft', 'Standard', 'High Quality'];
const MAX_UPLOAD_BYTES = 50 * 1024 * 1024;

function newIdempotencyKey() {
  return `cpord_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

export const Custom3dPrintingPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const editOrderId = searchParams.get('edit');
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const { user } = useAuth();

  const {
    customItems,
    addCustomPrintToCart,
    updateCustomPrintItem
  } = useCart();

  // Server rules & pricing defaults
  const [ratePerGram, setRatePerGram] = useState<number>(10);
  const [infillOptions, setInfillOptions] = useState<number[]>(DEFAULT_INFILLS);
  const [layerOptions, setLayerOptions] = useState<number[]>(DEFAULT_LAYER_HEIGHTS);
  const [qualityOptions, setQualityOptions] = useState<string[]>(DEFAULT_QUALITIES);
  const [printerProfileName, setPrinterProfileName] = useState<string>('VK Standard FDM 0.4mm PLA');
  const [plaDensity, setPlaDensity] = useState<number>(1.24);

  // Uploaded STL state
  const [localBuffer, setLocalBuffer] = useState<ArrayBuffer | null>(null);
  const [fileId, setFileId] = useState<string | null>(null);
  const [originalFileName, setOriginalFileName] = useState<string>('');
  const [fileSize, setFileSize] = useState<number>(0);
  const [stlFormat, setStlFormat] = useState<'binary' | 'ascii' | null>(null);
  const [dimensions, setDimensions] = useState<{
    xMm: number;
    yMm: number;
    zMm: number;
    volumeCm3?: number;
    triangleCount?: number;
  } | null>(null);

  // Selected PLA configuration
  const [infill, setInfill] = useState<number>(20);
  const [layerHeight, setLayerHeight] = useState<number>(0.20);
  const [printQuality, setPrintQuality] = useState<string>('Standard');
  const [quantity, setQuantity] = useState<number>(1);

  // Slicer & quotation output from server
  const [sliceEstimate, setSliceEstimate] = useState<any>(null);
  const [quotation, setQuotation] = useState<{
    material: 'PLA';
    estimatedWeightPerPieceGrams: number;
    quantity: number;
    totalEstimatedWeightGrams: number;
    ratePerGram: number;
    unitPrintingPrice: number;
    printingSubtotal: number;
    minimumOrderCharge: number;
  } | null>(null);

  // Direct Confirm Order Customer Form + State
  const [customerName, setCustomerName] = useState<string>(user?.full_name || '');
  const [customerPhone, setCustomerPhone] = useState<string>(user?.phone || '');
  const [customerEmail, setCustomerEmail] = useState<string>(user?.email || '');
  const [cityPin, setCityPin] = useState<string>('');
  const [orderNotes, setOrderNotes] = useState<string>('');
  const [idempotencyKey, setIdempotencyKey] = useState<string>(() => newIdempotencyKey());
  const [confirmingOrder, setConfirmingOrder] = useState(false);
  const [confirmedOrder, setConfirmedOrder] = useState<CustomPrintingOrderRecord | null>(null);
  const [confirmedWaInfo, setConfirmedWaInfo] = useState<{
    status: 'PENDING' | 'SENT' | 'FAILED';
    error?: string | null;
    directWhatsAppUrl?: string;
  } | null>(null);

  // UI & upload states
  const [isDragging, setIsDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadSuccessMsg, setUploadSuccessMsg] = useState('');
  const [uploadProgress, setUploadProgress] = useState(0);
  const [quoting, setQuoting] = useState(false);
  const [addingToCart, setAddingToCart] = useState(false);
  const [addedFeedback, setAddedFeedback] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (user) {
      setCustomerName((prev) => prev || user.full_name || '');
      setCustomerPhone((prev) => prev || user.phone || '');
      setCustomerEmail((prev) => prev || user.email || '');
    }
  }, [user]);

  // Fetch service config on mount
  useEffect(() => {
    api.custom3dPrinting
      .getConfig()
      .then((cfg) => {
        if (cfg.ratePerGram !== undefined) setRatePerGram(cfg.ratePerGram);
        if (Array.isArray(cfg.infillOptions)) setInfillOptions(cfg.infillOptions);
        if (Array.isArray(cfg.layerHeightOptions)) setLayerOptions(cfg.layerHeightOptions);
        if (Array.isArray(cfg.printQualityOptions)) setQualityOptions(cfg.printQualityOptions);
        if (cfg.printerProfile?.profileName) setPrinterProfileName(cfg.printerProfile.profileName);
        if (cfg.plaDensityGPerCm3) setPlaDensity(cfg.plaDensityGPerCm3);
      })
      .catch(() => {});
  }, []);

  // Load existing custom cart item when ?edit=<custom_order_id>
  useEffect(() => {
    if (!editOrderId || customItems.length === 0) return;
    const match = customItems.find((c) => c.custom_order_id === editOrderId);
    if (!match) return;

    setLocalBuffer(null);
    setFileId(match.stl_file_id);
    setOriginalFileName(match.original_file_name);
    setFileSize(match.file_size);
    setDimensions(match.dimensions);
    setInfill(match.infill);
    setLayerHeight(match.layer_height);
    setPrintQuality(match.print_quality);
    setQuantity(match.quantity);
    setQuotation({
      material: 'PLA',
      estimatedWeightPerPieceGrams: match.estimated_weight,
      quantity: match.quantity,
      totalEstimatedWeightGrams: Math.round(match.estimated_weight * match.quantity * 100) / 100,
      ratePerGram: match.rate_per_gram,
      unitPrintingPrice: Math.round(match.estimated_weight * match.rate_per_gram * 100) / 100,
      printingSubtotal: match.printing_subtotal,
      minimumOrderCharge: 0
    });
  }, [editOrderId, customItems]);

  // Re-run backend slicer whenever uploaded file's PLA config or quantity changes
  const quoteSeqRef = useRef(0);
  useEffect(() => {
    if (!fileId) return;
    const seq = ++quoteSeqRef.current;
    setQuoting(true);

    const timer = setTimeout(() => {
      api.custom3dPrinting
        .quote({
          fileId,
          material: 'PLA',
          infill,
          layerHeight,
          printQuality,
          quantity
        })
        .then((res) => {
          if (seq !== quoteSeqRef.current) return;
          setSliceEstimate(res.sliceEstimate);
          setQuotation(res.quotation);
          setRatePerGram(res.quotation.ratePerGram);
          setErrorMsg('');
        })
        .catch((err: any) => {
          if (seq !== quoteSeqRef.current) return;
          setErrorMsg(err.message || 'Failed to recalculate slicing quotation.');
        })
        .finally(() => {
          if (seq === quoteSeqRef.current) setQuoting(false);
        });
    }, 140);

    return () => clearTimeout(timer);
  }, [fileId, infill, layerHeight, printQuality, quantity]);

  const handleFileUpload = useCallback(
    async (selectedFile: File) => {
      setErrorMsg('');
      setUploadSuccessMsg('');
      setAddedFeedback(false);
      setConfirmedOrder(null);
      setIdempotencyKey(newIdempotencyKey());

      if (!selectedFile.name.toLowerCase().endsWith('.stl')) {
        setErrorMsg('Invalid file format. Only .stl 3D model files are supported for Version 1.');
        return;
      }
      if (selectedFile.size <= 0) {
        setErrorMsg('The selected STL file is empty.');
        return;
      }
      if (selectedFile.size > MAX_UPLOAD_BYTES) {
        setErrorMsg('STL file exceeds the 50 MB maximum upload limit.');
        return;
      }

      // Immediately read into Three.js viewer buffer for zero-delay visual inspection
      try {
        const buffer = await selectedFile.arrayBuffer();
        setLocalBuffer(buffer);
      } catch {
        setLocalBuffer(null);
      }

      setUploading(true);
      setUploadProgress(5);

      try {
        const res = await api.custom3dPrinting.uploadStl(
          selectedFile,
          {
            material: 'PLA',
            infill,
            layerHeight,
            printQuality,
            quantity
          },
          (pct) => setUploadProgress(pct)
        );

        setFileId(res.fileId);
        setOriginalFileName(res.originalFileName);
        setFileSize(res.fileSize);
        setStlFormat(res.format);
        setDimensions(res.dimensions);
        setSliceEstimate(res.sliceEstimate);
        setQuotation(res.quotation);
        setRatePerGram(res.quotation.ratePerGram);
        setUploadSuccessMsg(`STL uploaded & sliced successfully: ${res.originalFileName} (${(res.fileSize / 1024).toFixed(1)} KB)`);
      } catch (err: any) {
        setErrorMsg(err?.message || 'Failed to process STL file. Ensure it is a valid Binary or ASCII STL.');
        setLocalBuffer(null);
        setFileId(null);
        setDimensions(null);
        setQuotation(null);
        setSliceEstimate(null);
      } finally {
        setUploading(false);
      }
    },
    [infill, layerHeight, printQuality, quantity]
  );

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const dropped = e.dataTransfer.files?.[0];
    if (dropped) handleFileUpload(dropped);
  };

  const handleDeleteModel = async () => {
    setErrorMsg('');
    setUploadSuccessMsg('');
    if (fileId && !editOrderId) {
      try {
        await api.custom3dPrinting.deleteFile(fileId);
      } catch {}
    }
    setLocalBuffer(null);
    setFileId(null);
    setOriginalFileName('');
    setFileSize(0);
    setDimensions(null);
    setSliceEstimate(null);
    setQuotation(null);
    setAddedFeedback(false);
    setConfirmedOrder(null);
    setIdempotencyKey(newIdempotencyKey());
    if (fileInputRef.current) fileInputRef.current.value = '';
    if (editOrderId) navigate('/custom-3d-printing');
  };

  const handleConfirmDirectOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fileId) {
      setErrorMsg('Please upload an .stl file and wait for slicing before confirming your order.');
      return;
    }
    if (customerName.trim().length < 2) {
      setErrorMsg('Please enter your full name.');
      return;
    }
    const cleanPhone = customerPhone.replace(/[^0-9]/g, '');
    if (cleanPhone.length < 10) {
      setErrorMsg('Please enter a valid 10-digit WhatsApp / mobile number.');
      return;
    }
    if (confirmingOrder) return;

    setErrorMsg('');
    setConfirmingOrder(true);
    try {
      const res = await api.custom3dPrinting.confirmOrder({
        fileId,
        material: 'PLA',
        infill,
        layerHeight,
        printQuality,
        quantity,
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim(),
        customerEmail: customerEmail.trim() || undefined,
        shippingAddress: cityPin.trim() ? { summary: cityPin.trim() } : undefined,
        notes: orderNotes.trim() || undefined,
        idempotencyKey
      });

      setConfirmedOrder(res.order);
      setConfirmedWaInfo(res.whatsappNotification || null);
      setIdempotencyKey(newIdempotencyKey());
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to confirm custom 3D printing order.');
    } finally {
      setConfirmingOrder(false);
    }
  };

  const handleAddOrUpdateCart = async () => {
    if (!fileId) {
      setErrorMsg('Please upload an STL file before adding to cart.');
      return;
    }

    setErrorMsg('');
    setAddingToCart(true);
    try {
      if (editOrderId) {
        await updateCustomPrintItem(editOrderId, {
          infill,
          layerHeight,
          printQuality,
          quantity
        });
        navigate('/cart');
      } else {
        await addCustomPrintToCart({
          stlFileId: fileId,
          material: 'PLA',
          infill,
          layerHeight,
          printQuality,
          quantity
        });
        setAddedFeedback(true);
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not save custom 3D print to cart.');
    } finally {
      setAddingToCart(false);
    }
  };

  return (
    <div className="bg-[#eaeded] min-h-screen py-6 sm:py-8 text-left">
      <div className="max-w-[1400px] mx-auto px-3 sm:px-6 space-y-6">
        {/* Hero Header Banner */}
        <div className="bg-gradient-to-r from-[#0f172a] via-[#131921] to-[#1e293b] text-white rounded-2xl p-6 sm:p-8 shadow-md border border-slate-700/80">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
            <div className="space-y-2 max-w-3xl">
              <div className="inline-flex items-center space-x-2 bg-amber-400/15 border border-amber-400/30 text-amber-300 px-3 py-1 rounded-full text-xs font-bold tracking-wide">
                <Box size={14} />
                <span>VK TECHNOLOGY ON-DEMAND ADDITIVE MANUFACTURING</span>
              </div>
              <h1 className="text-2xl sm:text-4xl font-black tracking-tight text-white">
                CUSTOM 3D PRINTING
              </h1>
              <p className="text-sm sm:text-base text-slate-300 font-medium">
                Upload Your 3D Design. Preview It. Calculate Your Price. Bring It to Life!
              </p>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-2 gap-2.5 text-xs shrink-0">
              <div className="bg-white/5 border border-white/10 rounded-lg px-3.5 py-2.5">
                <div className="text-slate-400 text-[10px] uppercase">Printing Rate</div>
                <div className="text-base font-extrabold text-amber-400">₹{ratePerGram} / gram</div>
              </div>
              <div className="bg-white/5 border border-white/10 rounded-lg px-3.5 py-2.5">
                <div className="text-slate-400 text-[10px] uppercase">Material</div>
                <div className="text-base font-extrabold text-white">PLA Only</div>
              </div>
              <div className="bg-white/5 border border-white/10 rounded-lg px-3.5 py-2.5">
                <div className="text-slate-400 text-[10px] uppercase">Minimum Order</div>
                <div className="text-base font-extrabold text-emerald-400">₹0 (No Minimum)</div>
              </div>
              <div className="bg-white/5 border border-white/10 rounded-lg px-3.5 py-2.5">
                <div className="text-slate-400 text-[10px] uppercase">Shipping</div>
                <div className="text-sm font-bold text-slate-200">Separate at Checkout</div>
              </div>
            </div>
          </div>
        </div>

        {/* Confirmation Screen after Direct "CONFIRM 3D PRINTING ORDER" */}
        {confirmedOrder && (
          <div className="bg-white rounded-2xl border-2 border-emerald-300 p-6 sm:p-8 shadow-md space-y-5">
            <div className="flex items-start space-x-3 border-b border-gray-100 pb-4">
              <div className="w-12 h-12 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                <CheckCircle2 size={28} />
              </div>
              <div>
                <h2 className="text-lg sm:text-2xl font-black text-emerald-800">
                  YOUR CUSTOM 3D PRINTING ORDER HAS BEEN RECEIVED!
                </h2>
                <p className="text-xs sm:text-sm text-gray-600 mt-1">
                  Our VK Technology team will review your 3D model and contact you through WhatsApp regarding your order.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs bg-gray-50 p-4 rounded-xl border border-gray-200">
              <div>
                <span className="text-gray-500 block">Order ID</span>
                <strong className="font-mono text-gray-900">{confirmedOrder.orderId}</strong>
              </div>
              <div>
                <span className="text-gray-500 block">Customer</span>
                <strong className="text-gray-900">{confirmedOrder.customerName}</strong>
                <span className="block text-[11px] text-gray-600">{confirmedOrder.customerPhone}</span>
              </div>
              <div>
                <span className="text-gray-500 block">Uploaded STL</span>
                <strong className="text-gray-900 truncate block">{confirmedOrder.originalFileName}</strong>
                <span className="text-[11px] text-gray-600">
                  PLA • {confirmedOrder.infill}% infill • {confirmedOrder.layerHeight} mm
                </span>
              </div>
              <div>
                <span className="text-gray-500 block">Current Status</span>
                <span className="inline-block mt-0.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 text-amber-800">
                  {confirmedOrder.orderStatus || 'Pending'}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div className="bg-white border border-gray-200 rounded-xl p-3">
                <span className="text-gray-500 block">Estimated Weight</span>
                <strong className="text-sm text-gray-900">
                  {confirmedOrder.estimatedWeight}g × {confirmedOrder.quantity} pcs
                </strong>
              </div>
              <div className="bg-white border border-gray-200 rounded-xl p-3">
                <span className="text-gray-500 block">Printing Charges</span>
                <strong className="text-sm text-gray-900">
                  ₹{Number(confirmedOrder.printingSubtotal).toLocaleString('en-IN')}
                </strong>
              </div>
              <div className="bg-white border border-gray-200 rounded-xl p-3">
                <span className="text-gray-500 block">Shipping Charges</span>
                <strong className="text-sm text-gray-900">
                  {Number(confirmedOrder.shippingCharge) === 0
                    ? 'FREE (₹0)'
                    : `₹${Number(confirmedOrder.shippingCharge).toLocaleString('en-IN')}`}
                </strong>
              </div>
              <div className="bg-amber-50 border border-amber-200 rounded-xl p-3">
                <span className="text-amber-800 block font-semibold">Total Quotation</span>
                <strong className="text-base font-black text-vk-price">
                  ₹{Number(confirmedOrder.finalTotal).toLocaleString('en-IN')}
                </strong>
              </div>
            </div>

            {confirmedWaInfo && (
              <div className="text-[11px] text-gray-500 flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-gray-100">
                <span>
                  Owner WhatsApp Notification:{' '}
                  <strong
                    className={
                      confirmedWaInfo.status === 'SENT'
                        ? 'text-emerald-700'
                        : confirmedWaInfo.status === 'FAILED'
                          ? 'text-amber-700'
                          : 'text-gray-700'
                    }
                  >
                    {confirmedWaInfo.status === 'SENT'
                      ? 'Delivered via WhatsApp Cloud API'
                      : 'Order saved — WhatsApp Cloud API delivery logged as pending/retryable in Admin'}
                  </strong>
                </span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={handleDeleteModel}
                    className="px-4 py-2 rounded-lg bg-gray-900 text-white font-bold hover:bg-gray-800"
                  >
                    Upload Another 3D Design
                  </button>
                  <Link
                    to="/products"
                    className="px-4 py-2 rounded-lg border border-gray-300 font-bold text-gray-700 hover:bg-gray-50"
                  >
                    Browse Store
                  </Link>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Error & Upload Success Notifications */}
        {errorMsg && (
          <div className="bg-red-50 border border-red-200 text-red-700 rounded-xl p-4 flex items-start space-x-3 shadow-sm">
            <AlertCircle size={18} className="shrink-0 mt-0.5 text-red-600" />
            <div className="text-xs sm:text-sm font-medium">{errorMsg}</div>
          </div>
        )}

        {uploadSuccessMsg && !errorMsg && !confirmedOrder && (
          <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl p-3.5 flex items-center space-x-2.5 shadow-sm">
            <CheckCircle2 size={17} className="shrink-0 text-emerald-600" />
            <span className="text-xs sm:text-sm font-semibold">{uploadSuccessMsg}</span>
          </div>
        )}

        {/* Main Two-Column Studio Workspace */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Column (7 cols): Upload STL + Interactive Three.js 3D Preview + Slicer Specs */}
          <div className="lg:col-span-7 space-y-5">
            {/* Hidden file input shared between Dropzone & Replace button (broad mobile + desktop STL MIME support) */}
            <input
              ref={fileInputRef}
              type="file"
              accept=".stl,.STL,model/stl,application/sla,application/vnd.ms-pki.stl,application/octet-stream"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = '';
                if (f) handleFileUpload(f);
              }}
            />

            {!localBuffer && !fileId ? (
              /* Drag-and-Drop STL Uploader */
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={handleDrop}
                onClick={() => fileInputRef.current?.click()}
                className={`bg-white rounded-2xl border-2 border-dashed p-10 sm:p-16 text-center cursor-pointer transition-all shadow-sm ${
                  isDragging
                    ? 'border-amber-500 bg-amber-50/70 scale-[0.99]'
                    : 'border-gray-300 hover:border-amber-400 hover:bg-gray-50/60'
                }`}
              >
                <div className="w-16 h-16 rounded-2xl bg-amber-100 text-amber-700 flex items-center justify-center mx-auto mb-4">
                  <UploadCloud size={32} />
                </div>
                <h2 className="text-lg sm:text-xl font-bold text-gray-900">
                  Drag &amp; Drop Your STL File Here
                </h2>
                <p className="text-xs sm:text-sm text-gray-500 mt-1.5 max-w-md mx-auto">
                  Or click to browse from your computer or mobile device. Your 3D model loads instantly in our interactive WebGL inspector.
                </p>
                <div className="mt-5 inline-flex items-center space-x-2 bg-amber-400 hover:bg-amber-500 text-gray-950 font-bold px-5 py-2.5 rounded-lg text-xs sm:text-sm shadow transition">
                  <UploadCloud size={16} />
                  <span>Select .STL File</span>
                </div>
                <div className="mt-4 text-[11px] text-gray-400 space-x-3">
                  <span>Accepted format: Binary or ASCII .STL</span>
                  <span>•</span>
                  <span>Max size: 50 MB</span>
                </div>
              </div>
            ) : (
              /* Active Uploaded STL File + Interactive Three.js 3D Preview */
              <div className="bg-white rounded-2xl border border-gray-200 p-4 sm:p-5 shadow-sm space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-gray-100">
                  <div>
                    <div className="flex items-center space-x-2">
                      <span className="font-bold text-sm text-gray-900">{originalFileName || 'model.stl'}</span>
                      {stlFormat && (
                        <span className="text-[10px] uppercase font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                          {stlFormat} STL
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-gray-500">
                      {(fileSize / 1024).toFixed(1)} KB
                      {dimensions?.triangleCount ? ` • ${dimensions.triangleCount.toLocaleString('en-IN')} triangles` : ''}
                    </p>
                  </div>

                  <div className="flex items-center space-x-2">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      disabled={uploading}
                      className="px-3 py-1.5 rounded-lg border border-gray-300 text-xs font-semibold text-gray-700 hover:bg-gray-50 flex items-center space-x-1.5 transition"
                    >
                      <RefreshCw size={13} />
                      <span>Replace STL</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleDeleteModel}
                      disabled={uploading}
                      className="px-3 py-1.5 rounded-lg border border-red-200 bg-red-50 text-xs font-semibold text-red-700 hover:bg-red-100 flex items-center space-x-1.5 transition"
                    >
                      <Trash2 size={13} />
                      <span>Delete</span>
                    </button>
                  </div>
                </div>

                {/* Upload Progress Indicator */}
                {uploading && (
                  <div className="space-y-1.5 bg-amber-50 border border-amber-200 rounded-lg p-3">
                    <div className="flex justify-between text-xs font-semibold text-amber-900">
                      <span className="flex items-center space-x-1.5">
                        <Loader2 size={14} className="animate-spin" />
                        <span>Uploading &amp; slicing STL with PLA profile...</span>
                      </span>
                      <span>{uploadProgress}%</span>
                    </div>
                    <div className="w-full h-2 bg-amber-200 rounded-full overflow-hidden">
                      <div
                        className="h-2 bg-amber-500 transition-all duration-200"
                        style={{ width: `${uploadProgress}%` }}
                      />
                    </div>
                  </div>
                )}

                {/* Real Interactive Three.js STL Viewer */}
                <StlViewer3D
                  arrayBuffer={localBuffer}
                  stlFileId={!localBuffer ? fileId : null}
                  fileName={originalFileName}
                  serverDimensions={dimensions}
                  onError={(msg) => setErrorMsg(msg)}
                />

                {/* Model Bounding Dimensions & Slicer Metrics */}
                {dimensions && (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1">
                    <div className="bg-gray-50 border border-gray-200 rounded-xl p-3">
                      <div className="text-[10px] text-gray-500 font-semibold flex items-center space-x-1">
                        <Ruler size={11} />
                        <span>Width (X)</span>
                      </div>
                      <div className="text-sm font-extrabold text-gray-900 mt-0.5">{dimensions.xMm.toFixed(2)} mm</div>
                    </div>
                    <div className="bg-gray-50 border border-gray-200 rounded-xl p-3">
                      <div className="text-[10px] text-gray-500 font-semibold flex items-center space-x-1">
                        <Ruler size={11} />
                        <span>Depth (Y)</span>
                      </div>
                      <div className="text-sm font-extrabold text-gray-900 mt-0.5">{dimensions.yMm.toFixed(2)} mm</div>
                    </div>
                    <div className="bg-gray-50 border border-gray-200 rounded-xl p-3">
                      <div className="text-[10px] text-gray-500 font-semibold flex items-center space-x-1">
                        <Ruler size={11} />
                        <span>Height (Z)</span>
                      </div>
                      <div className="text-sm font-extrabold text-gray-900 mt-0.5">{dimensions.zMm.toFixed(2)} mm</div>
                    </div>
                    <div className="bg-gray-50 border border-gray-200 rounded-xl p-3">
                      <div className="text-[10px] text-gray-500 font-semibold flex items-center space-x-1">
                        <Clock size={11} />
                        <span>Est. Print Time</span>
                      </div>
                      <div className="text-sm font-extrabold text-gray-900 mt-0.5">
                        {sliceEstimate?.estimatedPrintTimeMinutes
                          ? `${sliceEstimate.estimatedPrintTimeMinutes} min/pc`
                          : 'Calculating...'}
                      </div>
                    </div>
                  </div>
                )}

                {sliceEstimate && (
                  <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 text-[11px] text-slate-600 flex flex-wrap gap-x-4 gap-y-1">
                    <span>
                      Slicer: <strong className="text-slate-800">{sliceEstimate.slicerEngine}</strong>
                    </span>
                    <span>
                      Layers: <strong className="text-slate-800">{sliceEstimate.layerCount}</strong>
                    </span>
                    <span>
                      Filament Length: <strong className="text-slate-800">{sliceEstimate.filamentLengthMeters} m</strong>
                    </span>
                    <span>
                      Breakdown: <strong className="text-slate-800">{sliceEstimate.wallWeightGrams}g walls</strong> +{' '}
                      <strong className="text-slate-800">{sliceEstimate.skinWeightGrams}g skins</strong> +{' '}
                      <strong className="text-slate-800">{sliceEstimate.infillWeightGrams}g infill</strong>
                    </span>
                  </div>
                )}
              </div>
            )}

            {/* How Pricing Works Card */}
            <div className="bg-white rounded-2xl border border-gray-200 p-5 shadow-sm grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
              <div>
                <h3 className="font-bold text-gray-900 mb-1 flex items-center space-x-1.5">
                  <Layers size={14} className="text-amber-600" />
                  <span>1. Layer-Sliced Weight</span>
                </h3>
                <p className="text-gray-500 leading-relaxed">
                  Our slicer cuts your 3D mesh at your chosen layer height ({layerHeight} mm), perimeter walls, skins, and infill ({infill}%) using {plaDensity} g/cm³ PLA density.
                </p>
              </div>
              <div>
                <h3 className="font-bold text-gray-900 mb-1 flex items-center space-x-1.5">
                  <IndianRupee size={14} className="text-amber-600" />
                  <span>2. Flat ₹{ratePerGram}/g PLA Rate</span>
                </h3>
                <p className="text-gray-500 leading-relaxed">
                  Transparent formula: Weight (g) × ₹{ratePerGram} × Quantity. Zero hidden setup fees and ₹0 minimum order value.
                </p>
              </div>
              <div>
                <h3 className="font-bold text-gray-900 mb-1 flex items-center space-x-1.5">
                  <ShieldCheck size={14} className="text-amber-600" />
                  <span>3. Separate Shipping</span>
                </h3>
                <p className="text-gray-500 leading-relaxed">
                  Delivery charges remain separate from per-gram print rates (₹60 standard, FREE shipping on cart orders ₹999+).
                </p>
              </div>
            </div>
          </div>

          {/* Right Column (5 cols): PLA Settings + Live Price Quotation + Add to Cart */}
          <div className="lg:col-span-5 space-y-5 lg:sticky lg:top-6">
            {/* Configuration Panel */}
            <div className="bg-white rounded-2xl border border-gray-200 p-5 shadow-sm space-y-5">
              <div className="flex items-center justify-between border-b border-gray-100 pb-3">
                <div>
                  <h2 className="text-base font-extrabold text-gray-900">
                    {editOrderId ? 'Edit Print Configuration' : 'Configure PLA Print Settings'}
                  </h2>
                  <p className="text-[11px] text-gray-500">Profile: {printerProfileName}</p>
                </div>
                <span className="px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 text-[11px] font-bold">
                  PLA Material
                </span>
              </div>

              {/* Material (PLA only) */}
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1.5">Filament Material</label>
                <div className="flex items-center justify-between px-3.5 py-2.5 rounded-lg border-2 border-amber-400 bg-amber-50/70 text-xs">
                  <div>
                    <span className="font-extrabold text-gray-900">PLA (Polylactic Acid)</span>
                    <span className="ml-2 text-gray-600">Standard High-Detail Bio-Polymer</span>
                  </div>
                  <span className="font-bold text-amber-800">Only Available Option</span>
                </div>
              </div>

              {/* Infill % */}
              <div>
                <div className="flex justify-between items-center mb-1.5">
                  <label className="text-xs font-bold text-gray-700">Infill Density</label>
                  <span className="text-xs font-extrabold text-amber-700">{infill}%</span>
                </div>
                <div className="grid grid-cols-4 gap-2">
                  {infillOptions.map((val) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setInfill(val)}
                      className={`py-2 rounded-lg text-xs font-bold border transition ${
                        infill === val
                          ? 'bg-gray-900 text-amber-400 border-gray-900 shadow-sm'
                          : 'bg-gray-50 text-gray-700 border-gray-200 hover:bg-gray-100'
                      }`}
                    >
                      {val}%
                    </button>
                  ))}
                </div>
              </div>

              {/* Layer Height */}
              <div>
                <div className="flex justify-between items-center mb-1.5">
                  <label className="text-xs font-bold text-gray-700">Layer Height</label>
                  <span className="text-xs font-extrabold text-amber-700">{layerHeight.toFixed(2)} mm</span>
                </div>
                <div className="grid grid-cols-4 gap-2">
                  {layerOptions.map((lh) => (
                    <button
                      key={lh}
                      type="button"
                      onClick={() => setLayerHeight(lh)}
                      className={`py-2 rounded-lg text-xs font-bold border transition ${
                        Math.abs(layerHeight - lh) < 0.001
                          ? 'bg-gray-900 text-amber-400 border-gray-900 shadow-sm'
                          : 'bg-gray-50 text-gray-700 border-gray-200 hover:bg-gray-100'
                      }`}
                    >
                      {lh.toFixed(2)} mm
                    </button>
                  ))}
                </div>
              </div>

              {/* Print Quality */}
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1.5">Print Quality Profile</label>
                <div className="grid grid-cols-3 gap-2">
                  {qualityOptions.map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => setPrintQuality(q)}
                      className={`py-2 px-2 rounded-lg text-xs font-bold border transition ${
                        printQuality === q
                          ? 'bg-gray-900 text-amber-400 border-gray-900 shadow-sm'
                          : 'bg-gray-50 text-gray-700 border-gray-200 hover:bg-gray-100'
                      }`}
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </div>

              {/* Quantity */}
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1.5">Quantity (Pieces)</label>
                <div className="flex items-center space-x-3">
                  <div className="inline-flex items-center border border-gray-300 rounded-lg overflow-hidden">
                    <button
                      type="button"
                      onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                      className="px-4 py-2 bg-gray-100 hover:bg-gray-200 font-bold text-gray-800"
                    >
                      -
                    </button>
                    <input
                      type="number"
                      min={1}
                      max={1000}
                      value={quantity}
                      onChange={(e) => {
                        const v = Math.floor(Number(e.target.value));
                        if (Number.isFinite(v) && v >= 1) setQuantity(Math.min(1000, v));
                      }}
                      className="w-16 text-center py-2 text-sm font-extrabold text-gray-900 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setQuantity((q) => Math.min(1000, q + 1))}
                      className="px-4 py-2 bg-gray-100 hover:bg-gray-200 font-bold text-gray-800"
                    >
                      +
                    </button>
                  </div>
                  <span className="text-xs text-gray-500">Bulk discount? Contact VK Technology</span>
                </div>
              </div>
            </div>

            {/* Instant Quotation Breakdown Card */}
            <div className="bg-white rounded-2xl border border-gray-200 p-5 shadow-sm space-y-4">
              <div className="flex items-center justify-between border-b border-gray-100 pb-2.5">
                <h3 className="font-extrabold text-sm text-gray-900 flex items-center space-x-1.5">
                  <Scale size={16} className="text-amber-600" />
                  <span>Instant Price Quotation</span>
                </h3>
                {quoting && (
                  <span className="inline-flex items-center text-[11px] font-semibold text-amber-700">
                    <Loader2 size={12} className="animate-spin mr-1" />
                    Slicing...
                  </span>
                )}
              </div>

              {quotation ? (
                <div className="space-y-2 text-xs text-gray-700">
                  <div className="flex justify-between">
                    <span>Material:</span>
                    <strong className="text-gray-900">{quotation.material}</strong>
                  </div>
                  <div className="flex justify-between">
                    <span>Estimated weight per piece:</span>
                    <strong className="text-gray-900">{quotation.estimatedWeightPerPieceGrams} g</strong>
                  </div>
                  <div className="flex justify-between">
                    <span>Quantity:</span>
                    <strong className="text-gray-900">{quotation.quantity}</strong>
                  </div>
                  <div className="flex justify-between">
                    <span>Total estimated weight:</span>
                    <strong className="text-gray-900">{quotation.totalEstimatedWeightGrams} g</strong>
                  </div>
                  <div className="flex justify-between">
                    <span>Printing rate:</span>
                    <strong className="text-gray-900">₹{quotation.ratePerGram}/gram</strong>
                  </div>
                  <div className="flex justify-between">
                    <span>Printing charges ({quotation.estimatedWeightPerPieceGrams}g × ₹{quotation.ratePerGram} × {quotation.quantity}):</span>
                    <strong className="text-gray-900">₹{quotation.printingSubtotal.toLocaleString('en-IN')}</strong>
                  </div>
                  <div className="flex justify-between">
                    <span>Minimum order charge:</span>
                    <strong className="text-emerald-700">₹0</strong>
                  </div>
                  <div className="flex justify-between text-gray-500">
                    <span>Shipping charges (separate):</span>
                    <span>
                      {quotation.printingSubtotal >= 999 ? (
                        <strong className="text-emerald-700">FREE (₹0)</strong>
                      ) : (
                        '₹60'
                      )}
                    </span>
                  </div>

                  <div className="pt-3 mt-2 border-t border-gray-200 flex justify-between items-center text-sm sm:text-base font-extrabold text-gray-900">
                    <span>Final quotation (incl. shipping):</span>
                    <span className="text-xl text-vk-price">
                      ₹
                      {(
                        Math.round(
                          (quotation.printingSubtotal + (quotation.printingSubtotal >= 999 ? 0 : 60)) * 100
                        ) / 100
                      ).toLocaleString('en-IN')}
                    </span>
                  </div>
                </div>
              ) : (
                <div className="text-xs text-gray-500 py-4 text-center bg-gray-50 rounded-xl border border-dashed border-gray-200">
                  Upload your <code>.stl</code> file to compute real sliced PLA filament weight and instant price at{' '}
                  <strong>₹{ratePerGram}/gram</strong>.
                </div>
              )}

              {/* Direct Custom 3D Order Customer Details & "CONFIRM 3D PRINTING ORDER" CTA */}
              {!editOrderId && (
                <form onSubmit={handleConfirmDirectOrder} className="space-y-3 pt-3 border-t border-gray-100">
                  <div className="text-xs font-extrabold text-gray-900">
                    Customer Details for Instant Order Confirmation
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                    <div className="relative">
                      <User size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                      <input
                        type="text"
                        placeholder="Full Name *"
                        value={customerName}
                        onChange={(e) => setCustomerName(e.target.value)}
                        required
                        className="w-full pl-8 pr-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-400"
                      />
                    </div>
                    <div className="relative">
                      <Phone size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                      <input
                        type="tel"
                        placeholder="WhatsApp / Mobile Number *"
                        value={customerPhone}
                        onChange={(e) => setCustomerPhone(e.target.value)}
                        required
                        className="w-full pl-8 pr-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-400"
                      />
                    </div>
                    <div className="relative">
                      <Mail size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                      <input
                        type="email"
                        placeholder="Email Address (Optional)"
                        value={customerEmail}
                        onChange={(e) => setCustomerEmail(e.target.value)}
                        className="w-full pl-8 pr-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-400"
                      />
                    </div>
                    <div className="relative">
                      <MapPin size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                      <input
                        type="text"
                        placeholder="Delivery City & Pincode"
                        value={cityPin}
                        onChange={(e) => setCityPin(e.target.value)}
                        className="w-full pl-8 pr-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-400"
                      />
                    </div>
                  </div>

                  <input
                    type="text"
                    placeholder="Optional print notes (tolerance, color preference, support notes)"
                    value={orderNotes}
                    onChange={(e) => setOrderNotes(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-400"
                  />

                  <button
                    type="submit"
                    disabled={!fileId || uploading || quoting || confirmingOrder}
                    className="w-full bg-gray-900 hover:bg-gray-800 text-amber-400 font-extrabold py-3.5 rounded-xl text-sm shadow transition flex items-center justify-center space-x-2 disabled:opacity-45 disabled:cursor-not-allowed active:scale-[0.99]"
                  >
                    {confirmingOrder ? (
                      <>
                        <Loader2 size={18} className="animate-spin" />
                        <span>Confirming Order &amp; Notifying Owner...</span>
                      </>
                    ) : (
                      <>
                        <CheckCircle2 size={18} />
                        <span>CONFIRM 3D PRINTING ORDER</span>
                      </>
                    )}
                  </button>
                </form>
              )}

              {/* Add to Cart / Update CTA */}
              <button
                type="button"
                onClick={handleAddOrUpdateCart}
                disabled={!fileId || uploading || quoting || addingToCart}
                className="w-full bg-amber-400 hover:bg-amber-500 text-gray-950 font-extrabold py-3 rounded-xl text-xs sm:text-sm shadow transition flex items-center justify-center space-x-2 disabled:opacity-45 disabled:cursor-not-allowed active:scale-[0.99]"
              >
                {addingToCart ? (
                  <>
                    <Loader2 size={18} className="animate-spin" />
                    <span>Saving to Cart...</span>
                  </>
                ) : (
                  <>
                    <ShoppingCart size={18} />
                    <span>{editOrderId ? 'Update Custom Print in Cart' : 'Add Custom Print to Cart'}</span>
                  </>
                )}
              </button>

              {addedFeedback && (
                <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3 text-xs text-emerald-800 space-y-2">
                  <div className="flex items-center space-x-1.5 font-bold">
                    <CheckCircle2 size={15} className="text-emerald-600" />
                    <span>Custom 3D print added to your cart!</span>
                  </div>
                  <div className="flex gap-2">
                    <Link
                      to="/cart"
                      className="flex-1 bg-white border border-emerald-300 text-emerald-900 font-bold py-2 rounded-lg text-center hover:bg-emerald-100 transition"
                    >
                      View Cart
                    </Link>
                    <Link
                      to="/checkout"
                      className="flex-1 bg-emerald-600 text-white font-bold py-2 rounded-lg text-center hover:bg-emerald-700 transition inline-flex items-center justify-center space-x-1"
                    >
                      <span>Proceed to Checkout</span>
                      <ArrowRight size={13} />
                    </Link>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
