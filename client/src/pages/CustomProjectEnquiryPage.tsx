import React, { useState, useEffect } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  CheckCircle2,
  ClipboardList,
  Clock,
  Cpu,
  FileUp,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  Wrench,
  AlertCircle,
  IndianRupee
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { api } from '../services/api';
import { ProjectEnquiry } from '../types';

export const CustomProjectEnquiryPage: React.FC = () => {
  const { user } = useAuth();
  const [searchParams] = useSearchParams();
  const refTitle = searchParams.get('ref') || '';

  const [activeTab, setActiveTab] = useState<'submit' | 'track'>('submit');

  // Form state
  const [customerName, setCustomerName] = useState(user?.full_name || '');
  const [customerEmail, setCustomerEmail] = useState(user?.email || '');
  const [customerPhone, setCustomerPhone] = useState(user?.phone || '');
  const [collegeOrCompany, setCollegeOrCompany] = useState('');
  const [projectTitle, setProjectTitle] = useState(
    refTitle ? `Custom Modification: ${refTitle}` : ''
  );
  const [category, setCategory] = useState('IoT & Smart Automation');
  const [controllerPref, setControllerPref] = useState('ESP32 Wi-Fi + Bluetooth');
  const [deliverableType, setDeliverableType] = useState('complete_kit');
  const [budgetRange, setBudgetRange] = useState('₹3,000 - ₹6,000');
  const [targetDeadline, setTargetDeadline] = useState('');
  const [requirements, setRequirements] = useState('');
  const [attachmentName, setAttachmentName] = useState('');
  const [attachmentDataUrl, setAttachmentDataUrl] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [submittedEnquiry, setSubmittedEnquiry] = useState<ProjectEnquiry | null>(null);

  // Tracking & My Enquiries state
  const [myEnquiries, setMyEnquiries] = useState<ProjectEnquiry[]>([]);
  const [loadingMy, setLoadingMy] = useState(false);
  const [trackId, setTrackId] = useState('');
  const [trackEmail, setTrackEmail] = useState(user?.email || '');
  const [trackedEnquiry, setTrackedEnquiry] = useState<ProjectEnquiry | null>(null);
  const [trackError, setTrackError] = useState('');
  const [utrInput, setUtrInput] = useState('');
  const [acceptMsg, setAcceptMsg] = useState('');

  useEffect(() => {
    if (user) {
      if (!customerName) setCustomerName(user.full_name || '');
      if (!customerEmail) setCustomerEmail(user.email || '');
      if (!customerPhone && user.phone) setCustomerPhone(user.phone);
      if (!trackEmail) setTrackEmail(user.email || '');
      loadMyEnquiries();
    }
  }, [user]);

  const loadMyEnquiries = async () => {
    if (!user) return;
    try {
      setLoadingMy(true);
      const res = await api.enquiries.getMy();
      setMyEnquiries(res.enquiries || []);
    } catch {} finally {
      setLoadingMy(false);
    }
  };

  const handleAttachmentChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 3.5 * 1024 * 1024) {
      alert('Reference file must be under 3.5 MB.');
      return;
    }
    setAttachmentName(file.name);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setAttachmentDataUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError('');
    setSubmittedEnquiry(null);
    try {
      setSubmitting(true);
      const res = await api.enquiries.submit({
        customer_name: customerName,
        customer_email: customerEmail,
        customer_phone: customerPhone,
        college_or_company: collegeOrCompany || undefined,
        project_title: projectTitle,
        category,
        controller_preference: controllerPref || undefined,
        deliverable_type: deliverableType,
        budget_range: budgetRange,
        target_deadline: targetDeadline || undefined,
        requirements,
        attachment_name: attachmentName || undefined,
        attachment_data_url: attachmentDataUrl || undefined,
      });
      setSubmittedEnquiry(res.enquiry);
      setProjectTitle('');
      setRequirements('');
      setAttachmentName('');
      setAttachmentDataUrl('');
      loadMyEnquiries();
    } catch (err: any) {
      setSubmitError(err.message || 'Failed to submit enquiry. Please check all required fields.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleTrackSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    setTrackError('');
    setTrackedEnquiry(null);
    setAcceptMsg('');
    if (!trackId.trim()) return;
    try {
      const res = await api.enquiries.track(trackId.trim(), trackEmail.trim() || undefined);
      setTrackedEnquiry(res.enquiry);
    } catch (err: any) {
      setTrackError(err.message || 'Enquiry could not be found.');
    }
  };

  const handleAcceptQuote = async (enq: ProjectEnquiry) => {
    setAcceptMsg('');
    try {
      const res = await api.enquiries.acceptQuotation(enq.enquiry_number, {
        email: trackEmail.trim() || customerEmail.trim() || enq.customer_email,
        utr_number: utrInput.trim() || undefined,
      });
      setTrackedEnquiry(res.enquiry);
      setAcceptMsg(res.message);
      setUtrInput('');
      loadMyEnquiries();
    } catch (err: any) {
      alert(err.message || 'Failed to confirm quotation');
    }
  };

  const statusBadge = (status: string) => {
    if (['Completed', 'Ready for Dispatch'].includes(status)) return 'bg-emerald-100 text-emerald-800';
    if (['Quotation Sent', 'Accepted', 'Advance Paid'].includes(status)) return 'bg-amber-100 text-amber-900';
    if (['In Development', 'Testing'].includes(status)) return 'bg-blue-100 text-blue-800';
    if (status === 'Rejected') return 'bg-red-100 text-red-800';
    return 'bg-gray-100 text-gray-800';
  };

  return (
    <div className="bg-[#eaeded] min-h-screen py-6 sm:py-8 text-left">
      <div className="max-w-5xl mx-auto px-4 space-y-6">
        {/* Hero Header */}
        <div className="bg-gradient-to-br from-[#0f172a] via-[#131921] to-amber-950 text-white rounded-2xl p-6 sm:p-8 shadow-lg border border-amber-400/25">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-2 max-w-2xl">
              <span className="inline-flex items-center gap-1.5 bg-amber-400/20 border border-amber-400/35 text-amber-300 px-3 py-1 rounded-full text-[11px] font-bold uppercase tracking-wider">
                <Wrench size={13} />
                Custom Project Development & Academic Builds
              </span>
              <h1 className="text-2xl sm:text-3xl font-black tracking-tight">
                Request a Custom Electronics / IoT Project Quotation
              </h1>
              <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                Need a custom B.Tech / M.Tech / Diploma project, industrial sensor prototype, or embedded hardware + IEEE report package? Submit your problem statement and receive a milestone quotation directly from S. J. V. Karthik & our engineering team.
              </p>
            </div>
            <Link
              to="/custom-3d-printing"
              className="shrink-0 bg-white/10 hover:bg-white/20 border border-white/20 text-white px-4 py-2.5 rounded-lg text-xs font-bold transition text-center"
            >
              Need Only 3D Printing? → ₹10/g PLA
            </Link>
          </div>
        </div>

        {/* Mode Tabs */}
        <div className="flex bg-white p-1.5 rounded-xl border border-gray-200 shadow-xs max-w-md text-xs font-bold">
          <button
            type="button"
            onClick={() => setActiveTab('submit')}
            className={`flex-1 py-2.5 px-4 rounded-lg transition flex items-center justify-center gap-1.5 ${
              activeTab === 'submit' ? 'bg-amber-400 text-slate-950 shadow-xs' : 'text-gray-600 hover:text-gray-900'
            }`}
          >
            <Send size={14} />
            <span>Submit Project Brief</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('track')}
            className={`flex-1 py-2.5 px-4 rounded-lg transition flex items-center justify-center gap-1.5 ${
              activeTab === 'track' ? 'bg-amber-400 text-slate-950 shadow-xs' : 'text-gray-600 hover:text-gray-900'
            }`}
          >
            <ClipboardList size={14} />
            <span>Track Quote ({myEnquiries.length})</span>
          </button>
        </div>

        {activeTab === 'submit' && (
          <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-5 sm:p-8 space-y-6">
            {submittedEnquiry && (
              <div className="bg-emerald-50 border-2 border-emerald-300 rounded-xl p-5 space-y-2 text-xs">
                <div className="flex items-center gap-2 text-emerald-900 font-black text-sm">
                  <CheckCircle2 size={20} className="text-emerald-600" />
                  <span>Custom Project Enquiry Submitted! Reference: {submittedEnquiry.enquiry_number}</span>
                </div>
                <p className="text-emerald-800">
                  Your requirements for <strong>{submittedEnquiry.project_title}</strong> have been saved. Save your Enquiry ID{' '}
                  <strong className="font-mono bg-white px-1.5 py-0.5 rounded border border-emerald-300">
                    {submittedEnquiry.enquiry_number}
                  </strong>{' '}
                  to track quotation updates here or in Account → Custom Enquiries.
                </p>
                <div className="pt-1 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setTrackId(submittedEnquiry.enquiry_number);
                      setTrackEmail(submittedEnquiry.customer_email);
                      setTrackedEnquiry(submittedEnquiry);
                      setActiveTab('track');
                    }}
                    className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold px-4 py-1.5 rounded text-xs"
                  >
                    View Enquiry & Quote Status →
                  </button>
                </div>
              </div>
            )}

            {submitError && (
              <div className="bg-red-50 border border-red-200 text-red-800 p-3 rounded-lg text-xs flex items-center gap-2">
                <AlertCircle size={16} className="shrink-0" />
                <span>{submitError}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-5 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div>
                  <label className="block font-bold text-gray-700 mb-1">Your Full Name *</label>
                  <input
                    type="text"
                    required
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="e.g. Karthik S"
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-amber-500"
                  />
                </div>
                <div>
                  <label className="block font-bold text-gray-700 mb-1">Email Address *</label>
                  <input
                    type="email"
                    required
                    value={customerEmail}
                    onChange={(e) => setCustomerEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-amber-500"
                  />
                </div>
                <div>
                  <label className="block font-bold text-gray-700 mb-1">WhatsApp / Mobile Number *</label>
                  <input
                    type="tel"
                    required
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    placeholder="9876543210"
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-amber-500"
                  />
                </div>
                <div>
                  <label className="block font-bold text-gray-700 mb-1">College / Organization</label>
                  <input
                    type="text"
                    value={collegeOrCompany}
                    onChange={(e) => setCollegeOrCompany(e.target.value)}
                    placeholder="Optional"
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-amber-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-gray-700 mb-1">Project Title / Problem Statement *</label>
                  <input
                    type="text"
                    required
                    value={projectTitle}
                    onChange={(e) => setProjectTitle(e.target.value)}
                    placeholder="e.g. LoRaWAN Solar Irrigation & GSM Alert System"
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-amber-500"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-gray-700 mb-1">Engineering Domain *</label>
                    <select
                      value={category}
                      onChange={(e) => setCategory(e.target.value)}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg bg-white"
                    >
                      <option>IoT & Smart Automation</option>
                      <option>Arduino & Embedded Systems</option>
                      <option>ESP32 & Wireless Telemetry</option>
                      <option>Raspberry Pi & Edge AI</option>
                      <option>Robotics & Autonomous Drones</option>
                      <option>Power Electronics & Solar</option>
                      <option>Custom PCB & 3D Enclosures</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-bold text-gray-700 mb-1">Preferred Controller</label>
                    <input
                      type="text"
                      value={controllerPref}
                      onChange={(e) => setControllerPref(e.target.value)}
                      placeholder="ESP32 / Arduino / Pi 4"
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold text-gray-700 mb-1">Deliverable Package *</label>
                  <select
                    value={deliverableType}
                    onChange={(e) => setDeliverableType(e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg bg-white"
                  >
                    <option value="complete_kit">Complete Unassembled Kit + Code</option>
                    <option value="assembled_project">Fully Assembled & Tested Model</option>
                    <option value="hardware_plus_report">Hardware + IEEE Report & PPT</option>
                    <option value="software_code_only">Firmware, Circuit & Docs Only</option>
                    <option value="full_turnkey">Full Turnkey Lab Prototype</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-gray-700 mb-1">Estimated Budget Range *</label>
                  <select
                    value={budgetRange}
                    onChange={(e) => setBudgetRange(e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg bg-white"
                  >
                    <option>₹1,500 - ₹3,000</option>
                    <option>₹3,000 - ₹6,000</option>
                    <option>₹6,000 - ₹12,000</option>
                    <option>₹12,000+</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-gray-700 mb-1">Target Delivery Date</label>
                  <input
                    type="date"
                    value={targetDeadline}
                    onChange={(e) => setTargetDeadline(e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-gray-700 mb-1">
                  Detailed Technical Requirements (Sensors, Outputs, Cloud App, Report Needs) *
                </label>
                <textarea
                  rows={5}
                  required
                  value={requirements}
                  onChange={(e) => setRequirements(e.target.value)}
                  placeholder="Describe sensors required, power source (battery/AC), Blynk/MQTT dashboard, SMS alerts, exhibition date, or custom 3D printed enclosure needs..."
                  className="w-full px-3 py-2.5 border border-gray-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-amber-500"
                />
              </div>

              <div className="bg-gray-50 border border-gray-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <span className="font-bold text-gray-800 block flex items-center gap-1.5">
                    <FileUp size={15} className="text-amber-600" />
                    Attach Abstract / Block Diagram (Optional PDF, DOCX, PNG — Max 3.5 MB)
                  </span>
                  <span className="text-[11px] text-gray-500">
                    {attachmentName ? `Attached: ${attachmentName}` : 'Optional reference document from your college review.'}
                  </span>
                </div>
                <label className="cursor-pointer bg-white border border-gray-300 hover:bg-gray-100 px-4 py-2 rounded-lg font-bold text-gray-800 shrink-0 text-center">
                  <span>{attachmentName ? 'Change File' : 'Choose File'}</span>
                  <input
                    type="file"
                    accept=".pdf,.doc,.docx,.txt,.png,.jpg,.jpeg"
                    onChange={handleAttachmentChange}
                    className="hidden"
                  />
                </label>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-gray-100">
                <span className="text-[11px] text-gray-500 flex items-center gap-1.5">
                  <ShieldCheck size={14} className="text-emerald-600" />
                  100% private project brief — reviewed directly by VK Technology owner.
                </span>
                <button
                  type="submit"
                  disabled={submitting}
                  className="bg-amber-400 hover:bg-amber-500 text-slate-950 font-black px-7 py-3 rounded-lg text-xs sm:text-sm shadow transition flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  <Sparkles size={16} />
                  <span>{submitting ? 'Submitting Enquiry...' : 'Submit Custom Project Enquiry'}</span>
                </button>
              </div>
            </form>
          </div>
        )}

        {activeTab === 'track' && (
          <div className="space-y-6">
            {/* Search by Reference ID */}
            <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-5 sm:p-6 space-y-4">
              <h2 className="text-base font-bold text-gray-900 flex items-center gap-2">
                <Search size={18} className="text-amber-600" />
                <span>Lookup Custom Project Quotation Status</span>
              </h2>
              <form onSubmit={handleTrackSearch} className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <input
                  type="text"
                  required
                  value={trackId}
                  onChange={(e) => setTrackId(e.target.value.toUpperCase())}
                  placeholder="Enquiry ID (e.g. ENQ-2026-...)"
                  className="px-3 py-2 border border-gray-300 rounded-lg font-mono uppercase"
                />
                <input
                  type="email"
                  value={trackEmail}
                  onChange={(e) => setTrackEmail(e.target.value)}
                  placeholder="Email used during submission"
                  className="px-3 py-2 border border-gray-300 rounded-lg"
                />
                <button
                  type="submit"
                  className="bg-slate-900 hover:bg-slate-800 text-white font-bold px-5 py-2 rounded-lg"
                >
                  Track Quotation
                </button>
              </form>

              {trackError && (
                <div className="text-xs text-red-700 bg-red-50 border border-red-200 p-3 rounded-lg">
                  {trackError}
                </div>
              )}

              {acceptMsg && (
                <div className="text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 p-3 rounded-lg font-semibold">
                  {acceptMsg}
                </div>
              )}

              {trackedEnquiry && (
                <div className="border border-amber-200 bg-amber-50/40 rounded-xl p-5 space-y-4 text-xs">
                  <div className="flex flex-wrap items-start justify-between gap-2 border-b border-amber-200 pb-3">
                    <div>
                      <span className="font-mono text-[11px] font-bold text-gray-500">
                        {trackedEnquiry.enquiry_number}
                      </span>
                      <h3 className="text-base font-extrabold text-gray-900 mt-0.5">
                        {trackedEnquiry.project_title}
                      </h3>
                      <span className="text-gray-600">{trackedEnquiry.category} • {trackedEnquiry.deliverable_type}</span>
                    </div>
                    <span className={`px-3 py-1 rounded-full font-bold text-[11px] ${statusBadge(trackedEnquiry.status)}`}>
                      {trackedEnquiry.status}
                    </span>
                  </div>

                  {trackedEnquiry.quoted_amount !== null && trackedEnquiry.quoted_amount !== undefined ? (
                    <div className="bg-white border border-amber-200 rounded-lg p-4 space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div>
                          <span className="text-gray-500 block">Quoted Project Total</span>
                          <strong className="text-lg font-black text-gray-900 flex items-center">
                            <IndianRupee size={15} />
                            {trackedEnquiry.quoted_amount.toLocaleString('en-IN')}
                          </strong>
                        </div>
                        <div>
                          <span className="text-gray-500 block">Build / Delivery Estimate</span>
                          <strong className="text-gray-900 flex items-center gap-1 mt-1">
                            <Clock size={14} className="text-amber-600" />
                            {trackedEnquiry.estimated_days || '7-10 Business Days'}
                          </strong>
                        </div>
                        <div>
                          <span className="text-gray-500 block">Payment Status</span>
                          <strong className="text-indigo-800 block mt-1">{trackedEnquiry.payment_status}</strong>
                        </div>
                      </div>
                      {trackedEnquiry.quotation_notes && (
                        <p className="text-gray-700 bg-gray-50 p-3 rounded border border-gray-100">
                          <strong>Quotation Scope:</strong> {trackedEnquiry.quotation_notes}
                        </p>
                      )}

                      {trackedEnquiry.status === 'Quotation Sent' && (
                        <div className="pt-2 flex flex-col sm:flex-row gap-2 items-stretch sm:items-center">
                          <input
                            type="text"
                            value={utrInput}
                            onChange={(e) => setUtrInput(e.target.value)}
                            placeholder="Optional: UPI UTR Ref if advance sent (8555997052@ibl)"
                            className="flex-1 px-3 py-2 border border-gray-300 rounded-lg text-xs"
                          />
                          <button
                            type="button"
                            onClick={() => handleAcceptQuote(trackedEnquiry)}
                            className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold px-5 py-2 rounded-lg"
                          >
                            Accept Quotation
                          </button>
                        </div>
                      )}
                    </div>
                  ) : (
                    <p className="text-gray-600">
                      VK Technology engineering team is reviewing your specification and will attach an itemized quotation shortly.
                    </p>
                  )}
                </div>
              )}
            </div>

            {/* Signed-in customer list */}
            {user && (
              <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-5 sm:p-6 space-y-3">
                <h3 className="text-sm font-bold text-gray-900 flex items-center gap-2">
                  <Cpu size={16} className="text-amber-600" />
                  <span>Your Submitted Project Enquiries</span>
                </h3>
                {loadingMy ? (
                  <p className="text-xs text-gray-500">Loading your enquiries...</p>
                ) : myEnquiries.length === 0 ? (
                  <p className="text-xs text-gray-500">You have not submitted any custom project enquiries yet.</p>
                ) : (
                  <div className="divide-y divide-gray-100">
                    {myEnquiries.map((enq) => (
                      <div key={enq.enquiry_number} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-bold text-amber-700">{enq.enquiry_number}</span>
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${statusBadge(enq.status)}`}>
                              {enq.status}
                            </span>
                          </div>
                          <p className="font-bold text-gray-900 mt-0.5">{enq.project_title}</p>
                          <p className="text-gray-500">
                            {enq.category} • Budget: {enq.budget_range}
                            {enq.quoted_amount ? ` • Quoted: ₹${enq.quoted_amount.toLocaleString('en-IN')}` : ''}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setTrackId(enq.enquiry_number);
                            setTrackEmail(enq.customer_email);
                            setTrackedEnquiry(enq);
                          }}
                          className="text-xs font-bold text-vk-blue hover:underline self-start sm:self-center"
                        >
                          Inspect Quotation →
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
