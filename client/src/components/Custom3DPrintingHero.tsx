import React from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Box,
  Calculator,
  Compass,
  Eye,
  Layers,
  ShieldCheck,
  Sparkles,
  Upload,
} from 'lucide-react';

/**
 * Primary above-the-fold hero banner highlighting VK Technology's Custom 3D Printing service.
 */
export const Custom3DPrintingHero: React.FC = () => {
  const highlights = [
    {
      icon: Eye,
      label: 'Live 3D Model Preview',
      detail: 'Interactive Three.js WebGL inspector',
    },
    {
      icon: Upload,
      label: 'Easy STL File Upload',
      detail: 'ASCII & Binary STL up to 50 MB',
    },
    {
      icon: Calculator,
      label: 'Automatic Weight Calculation',
      detail: 'Real layer slicer filament estimate',
    },
    {
      icon: Layers,
      label: 'Affordable PLA Printing – ₹10/Gram',
      detail: 'Transparent pricing, ₹0 minimum order',
    },
  ];

  const handleExploreServices = () => {
    const target = document.getElementById('our-services');
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <section
      aria-label="Custom 3D Printing Featured Service"
      className="relative overflow-hidden bg-gradient-to-br from-[#070b14] via-[#0f172a] to-[#131921] text-white border-b border-amber-400/25"
    >
      {/* Subtle Blueprint Grid + Ambient Glows */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-20"
        style={{
          backgroundImage:
            'linear-gradient(to right, rgba(251, 191, 36, 0.14) 1px, transparent 1px), linear-gradient(to bottom, rgba(56, 189, 248, 0.12) 1px, transparent 1px)',
          backgroundSize: '36px 36px',
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 -left-24 w-80 h-80 rounded-full bg-amber-500/20 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-28 right-0 w-96 h-96 rounded-full bg-cyan-500/15 blur-3xl"
      />

      <div className="relative z-10 max-w-[1500px] mx-auto px-4 sm:px-8 py-8 sm:py-12 lg:py-14">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
          {/* Left Column: Copy, Highlights, CTAs */}
          <div className="lg:col-span-7 space-y-5">
            {/* Brand + Flagship Price Pill */}
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="inline-flex items-center gap-2 bg-white/10 border border-white/15 backdrop-blur-sm px-3 py-1 rounded-full">
                <img
                  src="/logo.png"
                  alt="VK Technology Logo"
                  className="w-5 h-5 rounded-full bg-white object-contain p-0.5"
                />
                <span className="text-[11px] font-bold tracking-wider uppercase text-gray-100">
                  VK Technology 3D Print Lab
                </span>
              </div>

              <div className="inline-flex items-center gap-1.5 bg-gradient-to-r from-amber-400 to-orange-400 text-slate-950 px-3 py-1 rounded-full text-xs font-black tracking-wide shadow-md shadow-amber-500/20">
                <Sparkles size={13} />
                <span>PLA PRINTING AT JUST ₹10 / GRAM</span>
              </div>
            </div>

            {/* Main Heading & Subheading */}
            <div>
              <h1 className="text-3xl sm:text-5xl lg:text-[54px] font-black tracking-tight leading-[1.06] text-white">
                CUSTOM{' '}
                <span className="text-transparent bg-clip-text bg-gradient-to-r from-amber-300 via-amber-400 to-orange-400">
                  3D PRINTING
                </span>
              </h1>
              <p className="mt-2.5 text-lg sm:text-2xl font-bold text-amber-200 tracking-tight">
                Turn Your 3D Designs into Real Products!
              </p>
              <p className="mt-3 text-sm sm:text-base text-slate-300 max-w-2xl leading-relaxed">
                Upload your STL file, view your 3D model live, calculate printing weight and get
                instant pricing. Bring your ideas to life with VK Technology.
              </p>
            </div>

            {/* 4 Key Service Highlights */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              {highlights.map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.label}
                    className="group flex items-start gap-3 p-3 rounded-xl bg-white/[0.06] hover:bg-white/[0.11] border border-white/10 hover:border-amber-400/50 transition-all duration-200 hover:-translate-y-0.5"
                  >
                    <div className="w-9 h-9 rounded-lg bg-amber-400/15 border border-amber-400/30 text-amber-300 flex items-center justify-center shrink-0 group-hover:bg-amber-400 group-hover:text-slate-950 transition-colors">
                      <Icon size={18} />
                    </div>
                    <div>
                      <p className="text-xs sm:text-sm font-bold text-white leading-snug">
                        {item.label}
                      </p>
                      <p className="text-[11px] text-slate-400 mt-0.5">{item.detail}</p>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Primary & Secondary Action Buttons */}
            <div className="flex flex-wrap items-center gap-3.5 pt-2">
              <Link
                to="/custom-3d-printing"
                className="group inline-flex items-center justify-center gap-2.5 bg-gradient-to-r from-amber-400 via-amber-400 to-orange-400 hover:from-amber-300 hover:to-orange-300 text-slate-950 font-black px-7 py-3.5 rounded-lg text-sm sm:text-base shadow-xl shadow-amber-500/25 transition-all duration-200 hover:-translate-y-0.5 active:scale-95"
              >
                <Box size={19} />
                <span>START 3D PRINTING</span>
                <ArrowRight
                  size={18}
                  className="transition-transform duration-200 group-hover:translate-x-1"
                />
              </Link>

              <button
                type="button"
                onClick={handleExploreServices}
                className="inline-flex items-center justify-center gap-2 bg-white/10 hover:bg-white/20 text-white border border-white/25 hover:border-amber-300/60 backdrop-blur-sm font-bold px-6 py-3.5 rounded-lg text-sm sm:text-base transition-all duration-200 hover:-translate-y-0.5 active:scale-95"
              >
                <Compass size={18} className="text-amber-300" />
                <span>EXPLORE OUR SERVICES</span>
              </button>
            </div>

            {/* Trust Micro-bar */}
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-[11px] text-slate-300 pt-1">
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck size={14} className="text-emerald-400" />
                ₹0 Minimum Order Charge
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Layers size={14} className="text-cyan-400" />
                0.12 mm – 0.28 mm Layer Resolution
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Sparkles size={14} className="text-amber-400" />
                Direct Owner WhatsApp Order Confirmation
              </span>
            </div>
          </div>

          {/* Right Column: Interactive-styled 3D Printer & STL CAD Visual Showcase */}
          <div className="lg:col-span-5">
            <div className="relative rounded-2xl bg-gradient-to-b from-slate-900/95 to-slate-950/95 border border-amber-400/30 p-5 sm:p-6 shadow-2xl shadow-black/60">
              {/* Top Viewport Header */}
              <div className="flex items-center justify-between border-b border-white/10 pb-3 mb-4">
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse" />
                  <span className="text-xs font-bold tracking-wider uppercase text-slate-200">
                    PLA Instant Print Quote Engine
                  </span>
                </div>
                <span className="text-[11px] font-black bg-amber-400 text-slate-950 px-2.5 py-0.5 rounded">
                  ₹10 / GRAM
                </span>
              </div>

              {/* Stylized 3D Printer Gantry + Isometric Printed Part Illustration */}
              <div className="relative rounded-xl bg-[#060a12] border border-cyan-500/20 p-4 overflow-hidden">
                <svg
                  viewBox="0 0 360 220"
                  className="w-full h-44 sm:h-52"
                  role="img"
                  aria-label="Custom 3D Printer fabricating an engineering PLA model"
                >
                  <defs>
                    <linearGradient id="gantryBeam" x1="0" y1="0" x2="1" y2="0">
                      <stop offset="0%" stopColor="#334155" />
                      <stop offset="50%" stopColor="#64748b" />
                      <stop offset="100%" stopColor="#334155" />
                    </linearGradient>
                    <linearGradient id="partAmber" x1="0" y1="0" x2="1" y2="1">
                      <stop offset="0%" stopColor="#fbbf24" />
                      <stop offset="100%" stopColor="#f97316" />
                    </linearGradient>
                    <linearGradient id="laserGlow" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.9" />
                      <stop offset="100%" stopColor="#fbbf24" stopOpacity="0.1" />
                    </linearGradient>
                  </defs>

                  {/* Printer Frame Pillars & Crossbar */}
                  <rect x="44" y="16" width="12" height="170" rx="3" fill="#1e293b" stroke="#475569" />
                  <rect x="304" y="16" width="12" height="170" rx="3" fill="#1e293b" stroke="#475569" />
                  <rect x="40" y="14" width="280" height="14" rx="4" fill="url(#gantryBeam)" />

                  {/* X-Axis Rail */}
                  <rect x="56" y="48" width="248" height="9" rx="2" fill="#475569" />

                  {/* Moving Print Head Extruder */}
                  <g>
                    <animateTransform
                      attributeName="transform"
                      type="translate"
                      values="-28 0; 28 0; -28 0"
                      dur="5s"
                      repeatCount="indefinite"
                    />
                    <rect x="160" y="34" width="40" height="32" rx="5" fill="#0f172a" stroke="#fbbf24" strokeWidth="2" />
                    <circle cx="180" cy="49" r="6" fill="#38bdf8" />
                    <polygon points="174,66 186,66 180,79" fill="#fbbf24" />
                    <line x1="180" y1="79" x2="180" y2="112" stroke="url(#laserGlow)" strokeWidth="2.5" strokeDasharray="3 3" />
                  </g>

                  {/* Heated Print Bed Grid Perspective */}
                  <polygon points="75,180 285,180 310,152 100,152" fill="#0f172a" stroke="#38bdf8" strokeOpacity="0.45" strokeWidth="1.5" />
                  <line x1="115" y1="180" x2="136" y2="152" stroke="#1e293b" strokeWidth="1" />
                  <line x1="155" y1="180" x2="173" y2="152" stroke="#1e293b" strokeWidth="1" />
                  <line x1="195" y1="180" x2="210" y2="152" stroke="#1e293b" strokeWidth="1" />
                  <line x1="235" y1="180" x2="247" y2="152" stroke="#1e293b" strokeWidth="1" />
                  <line x1="88" y1="166" x2="298" y2="166" stroke="#1e293b" strokeWidth="1" />

                  {/* Isometric 3D Printed Mechanical Bracket / Cube Mesh */}
                  <g transform="translate(180, 126)">
                    {/* Left & Right Extruded Surfaces */}
                    <polygon points="0,-28 -44,-8 -44,24 0,40" fill="#d97706" fillOpacity="0.88" stroke="#fde68a" strokeWidth="1.2" />
                    <polygon points="0,-28 44,-8 44,24 0,40" fill="#b45309" fillOpacity="0.9" stroke="#fde68a" strokeWidth="1.2" />
                    <polygon points="0,-46 -44,-26 0,-6 44,-26" fill="url(#partAmber)" transform="translate(0, 18)" stroke="#fef3c7" strokeWidth="1.3" />
                    {/* Wireframe Layer Lines */}
                    <polyline points="-44,4 0,20 44,4" fill="none" stroke="#fef3c7" strokeOpacity="0.45" strokeWidth="1" />
                    <polyline points="-44,14 0,30 44,14" fill="none" stroke="#fef3c7" strokeOpacity="0.45" strokeWidth="1" />
                    <circle cx="0" cy="-2" r="10" fill="#0f172a" stroke="#38bdf8" strokeWidth="1.5" />
                  </g>

                  {/* Coordinate Dimension Callouts */}
                  <text x="16" y="205" fill="#94a3b8" fontSize="10" fontFamily="monospace">
                    PLA 205°C • BED 60°C
                  </text>
                  <text x="232" y="205" fill="#38bdf8" fontSize="10" fontFamily="monospace">
                    STL WIREFRAME LIVE
                  </text>
                </svg>
              </div>

              {/* Sample Instant Quotation Strip */}
              <div className="mt-4 grid grid-cols-3 gap-2.5 text-center">
                <div className="rounded-lg bg-white/5 border border-white/10 p-2.5">
                  <div className="text-[10px] uppercase tracking-wider text-slate-400">Material</div>
                  <div className="text-sm font-black text-white mt-0.5">PLA</div>
                </div>
                <div className="rounded-lg bg-white/5 border border-white/10 p-2.5">
                  <div className="text-[10px] uppercase tracking-wider text-slate-400">Print Rate</div>
                  <div className="text-sm font-black text-amber-400 mt-0.5">₹10 / g</div>
                </div>
                <div className="rounded-lg bg-white/5 border border-white/10 p-2.5">
                  <div className="text-[10px] uppercase tracking-wider text-slate-400">Min. Order</div>
                  <div className="text-sm font-black text-emerald-400 mt-0.5">₹0</div>
                </div>
              </div>

              <div className="mt-4 pt-3 border-t border-white/10 flex items-center justify-between text-xs text-slate-300">
                <span>Example: 25g part × 2 pcs = ₹500</span>
                <Link
                  to="/custom-3d-printing"
                  className="text-amber-300 hover:text-amber-200 font-bold inline-flex items-center gap-1"
                >
                  <span>Upload STL</span>
                  <ArrowRight size={13} />
                </Link>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
