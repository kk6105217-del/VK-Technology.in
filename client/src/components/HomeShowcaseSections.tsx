import React from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Bot,
  Box,
  Cpu,
  GraduationCap,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  Sparkles,
} from 'lucide-react';

/**
 * Section 5 on Homepage: VK Technology Core Engineering & Manufacturing Services.
 */
export const OurServicesSection: React.FC = () => {
  const services = [
    {
      title: 'Custom 3D Printing (PLA)',
      badge: '₹10 / Gram',
      description:
        'Upload STL files for rapid prototyping, enclosures, mounts, and robot brackets with live 3D inspection and instant weight calculation.',
      cta: 'Upload STL Model',
      to: '/custom-3d-printing',
      icon: Box,
      accent: 'from-amber-500/15 to-orange-500/10 border-amber-300/70',
      iconBg: 'bg-amber-100 text-amber-800',
    },
    {
      title: 'DIY Electronics Project Kits',
      badge: 'With Code & Schematics',
      description:
        'Ready-to-build Arduino, ESP32, and IoT mini/major project kits complete with tested firmware, circuit diagrams, and documentation.',
      cta: 'Explore Project Kits',
      to: '/projects',
      icon: GraduationCap,
      accent: 'from-emerald-500/10 to-teal-500/5 border-emerald-200',
      iconBg: 'bg-emerald-100 text-emerald-800',
    },
    {
      title: 'Robotics, IoT & Sensors Supply',
      badge: '200+ Verified Parts',
      description:
        'Genuine microcontrollers, sensor modules, LiPo power systems, brushless drone motors, and robotic chassis shipped across India.',
      cta: 'Browse Catalog',
      to: '/products',
      icon: Bot,
      accent: 'from-blue-500/10 to-cyan-500/5 border-blue-200',
      iconBg: 'bg-blue-100 text-blue-800',
    },
    {
      title: 'Custom Project Development',
      badge: 'On-Demand Quote',
      description:
        'Need a bespoke B.Tech/M.Tech prototype, custom sensors, assembled kit & IEEE documentation? Request a tailored engineering quote.',
      cta: 'Request Project Quote',
      to: '/custom-project',
      icon: Cpu,
      accent: 'from-purple-500/10 to-indigo-500/5 border-purple-200',
      iconBg: 'bg-purple-100 text-purple-800',
    },
  ];

  return (
    <section
      id="our-services"
      className="bg-white p-5 sm:p-7 rounded-lg shadow-sm border border-gray-200 scroll-mt-24"
    >
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-6 border-b border-gray-200 pb-4">
        <div>
          <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-amber-700 bg-amber-50 border border-amber-200 px-2.5 py-0.5 rounded-full">
            <Sparkles size={12} />
            Our Services
          </span>
          <h2 className="text-xl sm:text-2xl font-black text-gray-900 mt-2">
            End-to-End 3D Printing, DIY Hardware & Prototyping Services
          </h2>
          <p className="text-xs sm:text-sm text-gray-600 mt-1">
            Everything students, makers, and robotics engineers need to go from schematic to hardware.
          </p>
        </div>
        <Link
          to="/custom-3d-printing"
          className="text-xs font-bold text-vk-blue hover:text-amber-700 hover:underline flex items-center shrink-0"
        >
          <span>Start a 3D print quote</span>
          <ArrowRight size={14} className="ml-1" />
        </Link>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {services.map((srv) => {
          const Icon = srv.icon;
          return (
            <div
              key={srv.title}
              className={`group rounded-xl bg-gradient-to-br ${srv.accent} border p-5 flex flex-col justify-between transition-all duration-200 hover:shadow-md hover:-translate-y-0.5`}
            >
              <div>
                <div className="flex items-center justify-between gap-2 mb-3">
                  <div
                    className={`w-10 h-10 rounded-lg ${srv.iconBg} flex items-center justify-center shrink-0`}
                  >
                    <Icon size={20} />
                  </div>
                  <span className="text-[10px] font-extrabold uppercase tracking-wide bg-white/90 text-gray-800 border border-gray-200 px-2 py-0.5 rounded-full">
                    {srv.badge}
                  </span>
                </div>
                <h3 className="text-base font-bold text-gray-900">{srv.title}</h3>
                <p className="text-xs text-gray-600 mt-1.5 leading-relaxed">{srv.description}</p>
              </div>

              <Link
                to={srv.to}
                className="mt-4 pt-3 border-t border-black/5 inline-flex items-center justify-between text-xs font-bold text-gray-900 group-hover:text-amber-700"
              >
                <span>{srv.cta}</span>
                <ArrowRight
                  size={14}
                  className="transition-transform group-hover:translate-x-1"
                />
              </Link>
            </div>
          );
        })}
      </div>
    </section>
  );
};

/**
 * Section 9 Contact strip placed immediately before newsletter & site footer.
 */
export const HomeContactSection: React.FC = () => {
  return (
    <section
      id="contact-vk"
      className="bg-white p-5 sm:p-7 rounded-lg shadow-sm border border-gray-200"
    >
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
        <div className="lg:col-span-5">
          <span className="text-xs font-bold tracking-wider uppercase text-amber-700 bg-amber-50 px-2.5 py-1 rounded-full border border-amber-200">
            Contact VK Technology
          </span>
          <h2 className="text-xl sm:text-2xl font-black text-gray-900 mt-2">
            Need Custom 3D Printing or Bulk Project Support?
          </h2>
          <p className="text-xs sm:text-sm text-gray-600 mt-1.5 leading-relaxed">
            Reach out to owner S. J. V. Karthik and the VK Technology workshop team for STL print
            guidance, component sourcing, or order status updates.
          </p>
        </div>

        <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-3 gap-3">
          <a
            href="https://api.whatsapp.com/send?phone=918555997052&text=Hi%20VK%20Technology,%20I%20would%20like%20help%20with%20Custom%203D%20Printing%20or%20Electronics"
            target="_blank"
            rel="noreferrer"
            className="flex items-start gap-3 p-4 rounded-xl bg-emerald-50 border border-emerald-200 hover:border-emerald-400 transition"
          >
            <div className="w-9 h-9 rounded-lg bg-emerald-600 text-white flex items-center justify-center shrink-0">
              <MessageCircle size={18} />
            </div>
            <div>
              <p className="text-xs font-bold text-gray-900">WhatsApp Support</p>
              <p className="text-xs font-semibold text-emerald-800 mt-0.5">+91 8555997052</p>
              <p className="text-[11px] text-gray-600 mt-0.5">Instant chat & print queries</p>
            </div>
          </a>

          <a
            href="mailto:karthik.suroju@gmail.com"
            className="flex items-start gap-3 p-4 rounded-xl bg-amber-50 border border-amber-200 hover:border-amber-400 transition"
          >
            <div className="w-9 h-9 rounded-lg bg-amber-500 text-slate-950 flex items-center justify-center shrink-0">
              <Mail size={18} />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-bold text-gray-900">Email & Quotations</p>
              <p className="text-xs font-semibold text-amber-900 truncate mt-0.5">
                karthik.suroju@gmail.com
              </p>
              <p className="text-[11px] text-gray-600 mt-0.5">Mon–Sat, 9AM–8PM IST</p>
            </div>
          </a>

          <Link
            to="/contact"
            className="flex items-start gap-3 p-4 rounded-xl bg-slate-50 border border-slate-200 hover:border-slate-400 transition"
          >
            <div className="w-9 h-9 rounded-lg bg-slate-800 text-white flex items-center justify-center shrink-0">
              <MapPin size={18} />
            </div>
            <div>
              <p className="text-xs font-bold text-gray-900">Workshop & Contact</p>
              <p className="text-xs font-semibold text-slate-800 mt-0.5">West Godavari, AP</p>
              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-vk-blue mt-0.5">
                <Phone size={11} />
                Open Contact Form
              </span>
            </div>
          </Link>
        </div>
      </div>
    </section>
  );
};
