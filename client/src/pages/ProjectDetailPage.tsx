import React, { useState, useEffect } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { api } from '../services/api';
import { Project, ProjectComponent, ProjectVariant, Product } from '../types';
import { useCart } from '../context/CartContext';
import {
  Clock,
  Layers,
  ArrowLeft,
  ExternalLink,
  Code,
  Video,
  ShoppingBag,
  Truck,
  ShieldCheck,
  ShoppingCart,
  Check,
  Zap,
  FileText,
  Lock,
  Cpu,
  Wrench,
  Sparkles,
  Download
} from 'lucide-react';

const FALLBACK_PROJECT_IMAGE = 'https://images.unsplash.com/photo-1518770660439-4636190af475?auto=format&fit=crop&w=800&q=80';

export const ProjectDetailPage: React.FC = () => {
  const { slug } = useParams<{ slug: string }>();
  const navigate = useNavigate();
  const { addToCart, addVariantToCart } = useCart();
  const [project, setProject] = useState<Project | null>(null);
  const [components, setComponents] = useState<ProjectComponent[]>([]);
  const [variants, setVariants] = useState<ProjectVariant[]>([]);
  const [selectedVariantId, setSelectedVariantId] = useState<string>('');
  const [activeTab, setActiveTab] = useState<'overview' | 'components' | 'resources'>('overview');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [addingKit, setAddingKit] = useState(false);
  const [kitAdded, setKitAdded] = useState(false);
  const [qty, setQty] = useState(1);

  useEffect(() => {
    if (slug) {
      loadProject(slug);
    }
  }, [slug]);

  const loadProject = async (projectSlug: string) => {
    try {
      setLoading(true);
      setError(null);
      const res = await api.projects.getBySlug(projectSlug);
      setProject(res.project);
      setComponents(res.components || []);
      const loadedVariants = res.variants || [];
      setVariants(loadedVariants);
      if (loadedVariants.length > 0) {
        setSelectedVariantId(loadedVariants[0].variant_id);
      }
    } catch (err: any) {
      setError(err.message || 'Failed to load DIY project details');
    } finally {
      setLoading(false);
    }
  };

  const selectedVariant = variants.find((v) => v.variant_id === selectedVariantId) || variants[0] || null;
  const allDigitalResources = variants.flatMap((v) =>
    (v.resources || []).map((r) => ({
      ...r,
      variant_id: v.variant_id,
      variant_label: v.label,
      variant_price: v.price
    }))
  );

  const buildKitProductPayload = (): Product | null => {
    if (!project || !project.kit_product) return null;
    const kit = project.kit_product;
    return {
      id: kit.id,
      slug: kit.slug,
      name: kit.name,
      sku: kit.sku,
      category_id: 14,
      category_slug: kit.category_slug || 'student-diy-project-kits',
      description: project.description,
      regular_price: kit.regular_price,
      discounted_price: kit.discounted_price ?? null,
      stock_quantity: kit.stock_quantity,
      primary_image: kit.primary_image || project.image_url,
      is_featured: project.is_featured,
      is_active: 1,
      rating_avg: 4.9,
      rating_count: 15
    };
  };

  const handleAddSelectedToCart = async (goCheckout = false) => {
    if (addingKit) return;
    try {
      setAddingKit(true);
      if (selectedVariant) {
        const finalQty = selectedVariant.fulfillment_type === 'digital' ? 1 : qty;
        if (selectedVariant.fulfillment_type === 'physical' && selectedVariant.stock_quantity <= 0) return;
        await addVariantToCart(selectedVariant.variant_id, finalQty);
      } else {
        const payload = buildKitProductPayload();
        if (!payload || payload.stock_quantity <= 0) return;
        await addToCart(payload, qty);
      }

      if (goCheckout) {
        navigate('/checkout');
      } else {
        setKitAdded(true);
        setTimeout(() => setKitAdded(false), 2500);
      }
    } catch (err: any) {
      alert(err.message || 'Failed to add selected project option to cart');
    } finally {
      setAddingKit(false);
    }
  };

  if (loading) {
    return (
      <div className="bg-[#eaeded] min-h-screen py-12 flex justify-center items-center">
        <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-amber-500"></div>
      </div>
    );
  }

  if (error || !project) {
    return (
      <div className="bg-[#eaeded] min-h-screen py-12">
        <div className="max-w-xl mx-auto bg-white p-8 rounded-lg shadow-sm text-center space-y-4">
          <h2 className="text-lg font-bold text-gray-900">Project Not Found</h2>
          <p className="text-xs text-gray-500">{error || 'The requested DIY project could not be found.'}</p>
          <Link to="/projects" className="inline-flex items-center space-x-1 text-xs font-bold text-amber-600 hover:underline">
            <ArrowLeft size={14} />
            <span>Back to All Projects</span>
          </Link>
        </div>
      </div>
    );
  }

  const displayPrice = selectedVariant
    ? selectedVariant.price
    : Number(project.kit_product?.discounted_price ?? project.kit_product?.regular_price ?? 0);
  const compareAtPrice = selectedVariant
    ? selectedVariant.compare_at_price
    : project.kit_product?.regular_price;
  const isOutOfStock = selectedVariant
    ? selectedVariant.fulfillment_type === 'physical' && selectedVariant.stock_quantity <= 0
    : !project.kit_product || project.kit_product.stock_quantity <= 0;
  const isDigitalSelected = selectedVariant?.fulfillment_type === 'digital';

  return (
    <div className="bg-[#eaeded] min-h-screen py-6 sm:py-8 text-left">
      <div className="max-w-[1250px] mx-auto px-4 space-y-6">
        {/* Breadcrumb */}
        <div className="text-xs text-gray-500 flex items-center space-x-1.5 flex-wrap">
          <Link to="/" className="hover:underline">Home</Link>
          <span>›</span>
          <Link to="/projects" className="hover:underline">DIY Projects</Link>
          <span>›</span>
          <span className="font-semibold text-gray-900 truncate max-w-xs">{project.title}</span>
        </div>

        {/* Main Project Purchase & Variant Card */}
        <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 p-6 sm:p-8">
            <div className="lg:col-span-7 space-y-4">
              <div className="flex gap-2 items-center flex-wrap">
                <span className="bg-amber-100 text-amber-900 text-xs font-bold px-2.5 py-0.5 rounded">
                  {project.category}
                </span>
                <span
                  className={`text-xs font-bold px-2.5 py-0.5 rounded ${
                    project.difficulty === 'Beginner'
                      ? 'bg-emerald-100 text-emerald-800'
                      : project.difficulty === 'Intermediate'
                      ? 'bg-amber-100 text-amber-800'
                      : 'bg-red-100 text-red-800'
                  }`}
                >
                  Difficulty: {project.difficulty}
                </span>
                <span className="bg-gray-100 text-gray-700 text-xs font-medium px-2.5 py-0.5 rounded flex items-center">
                  <Clock size={12} className="mr-1 text-amber-600" />
                  Time: {project.estimated_time}
                </span>
              </div>

              <h1 className="text-2xl sm:text-3xl font-extrabold text-gray-900">
                {project.title}
              </h1>

              <p className="text-sm text-gray-600 leading-relaxed">
                {project.description}
              </p>

              {/* Selectable Purchase Variant Box */}
              {(variants.length > 0 || project.kit_product) && (
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 sm:p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="text-[11px] font-bold uppercase tracking-wider text-amber-800 block">
                        Select Purchase Option
                      </span>
                      <div className="flex items-baseline space-x-2 mt-0.5">
                        <span className="text-2xl font-black text-gray-900">
                          ₹{Number(displayPrice).toLocaleString('en-IN')}
                        </span>
                        {compareAtPrice && compareAtPrice > displayPrice && (
                          <span className="text-sm text-gray-400 line-through">
                            ₹{Number(compareAtPrice).toLocaleString('en-IN')}
                          </span>
                        )}
                      </div>
                    </div>

                    <span
                      className={`text-xs font-bold px-3 py-1 rounded-full ${
                        isDigitalSelected
                          ? 'bg-indigo-100 text-indigo-800'
                          : !isOutOfStock
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-red-100 text-red-800'
                      }`}
                    >
                      {isDigitalSelected
                        ? 'Instant Digital Unlock (₹0 Shipping)'
                        : !isOutOfStock
                        ? `In Stock (${selectedVariant?.stock_quantity ?? project.kit_product?.stock_quantity} available)`
                        : 'Out of Stock'}
                    </span>
                  </div>

                  {/* Variant Cards Selector */}
                  {variants.length > 0 && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {variants.map((v) => {
                        const active = selectedVariant?.variant_id === v.variant_id;
                        const isDig = v.fulfillment_type === 'digital';
                        return (
                          <button
                            key={v.variant_id}
                            type="button"
                            onClick={() => setSelectedVariantId(v.variant_id)}
                            className={`text-left p-3 rounded-lg border transition-all ${
                              active
                                ? 'bg-white border-amber-500 ring-2 ring-amber-300/60 shadow-sm'
                                : 'bg-white/70 border-gray-200 hover:border-amber-300'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-bold text-gray-900">{v.label}</span>
                              <span className="text-xs font-black text-gray-900">₹{v.price}</span>
                            </div>
                            <div className="flex items-center justify-between gap-2 mt-1">
                              <span
                                className={`text-[10px] font-bold px-1.5 py-0.5 rounded uppercase ${
                                  isDig ? 'bg-indigo-100 text-indigo-700' : 'bg-emerald-100 text-emerald-700'
                                }`}
                              >
                                {isDig ? 'Digital Download' : 'Physical Hardware'}
                              </span>
                              <span className="text-[10px] text-gray-400 font-mono">{v.sku}</span>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {selectedVariant && (
                    <p className="text-xs text-gray-600 bg-white border border-gray-200 rounded-lg p-3">
                      <strong className="text-gray-900">{selectedVariant.label}:</strong> {selectedVariant.description}
                    </p>
                  )}

                  <div className="flex flex-wrap items-center gap-2.5">
                    {!isDigitalSelected && (
                      <select
                        aria-label="Quantity"
                        value={qty}
                        onChange={(e) => setQty(Number(e.target.value))}
                        className="px-2.5 py-2 border border-gray-300 bg-white rounded text-xs font-bold"
                      >
                        {[1, 2, 3, 5, 10].map((n) => (
                          <option key={n} value={n}>Qty: {n}</option>
                        ))}
                      </select>
                    )}

                    <button
                      onClick={() => handleAddSelectedToCart(false)}
                      disabled={isOutOfStock || addingKit}
                      className={`px-4 py-2.5 rounded font-bold text-xs flex items-center space-x-1.5 transition shadow-xs ${
                        kitAdded
                          ? 'bg-emerald-600 text-white'
                          : 'bg-amber-400 hover:bg-amber-500 text-gray-950'
                      } disabled:opacity-50`}
                    >
                      {kitAdded ? <Check size={14} /> : <ShoppingCart size={14} />}
                      <span>
                        {kitAdded
                          ? 'Added to Cart!'
                          : addingKit
                          ? 'Adding...'
                          : isDigitalSelected
                          ? 'Add Digital Resource to Cart'
                          : 'Add Selected Option to Cart'}
                      </span>
                    </button>

                    <button
                      onClick={() => handleAddSelectedToCart(true)}
                      disabled={isOutOfStock || addingKit}
                      className="px-4 py-2.5 bg-orange-500 hover:bg-orange-600 text-white font-bold rounded text-xs flex items-center space-x-1.5 transition shadow-xs disabled:opacity-50"
                    >
                      <Zap size={14} />
                      <span>{isDigitalSelected ? 'Buy & Unlock Download' : 'Buy Now'}</span>
                    </button>

                    {project.kit_product && (
                      <Link
                        to={`/product/${project.kit_product.slug}`}
                        className="text-xs font-bold text-amber-800 hover:underline px-2 py-1"
                      >
                        View Hardware Spec →
                      </Link>
                    )}
                  </div>
                </div>
              )}

              {/* Resource Quick Links + Custom Project CTA */}
              <div className="pt-1 flex flex-wrap gap-2.5">
                {project.code_url && (
                  <a
                    href={project.code_url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center space-x-1.5 px-3 py-1.5 bg-gray-900 text-white rounded text-xs font-bold hover:bg-gray-800 transition"
                  >
                    <Code size={14} />
                    <span>Reference Repository</span>
                    <ExternalLink size={12} />
                  </a>
                )}
                {project.youtube_url && (
                  <a
                    href={project.youtube_url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center space-x-1.5 px-3 py-1.5 bg-red-600 text-white rounded text-xs font-bold hover:bg-red-700 transition"
                  >
                    <Video size={14} />
                    <span>Watch Video Demo</span>
                    <ExternalLink size={12} />
                  </a>
                )}
                <Link
                  to={`/custom-project?ref=${encodeURIComponent(project.title)}`}
                  className="inline-flex items-center space-x-1.5 px-3 py-1.5 bg-indigo-50 text-indigo-800 border border-indigo-200 rounded text-xs font-bold hover:bg-indigo-100 transition"
                >
                  <Wrench size={14} />
                  <span>Need Custom Changes? Request Quote</span>
                </Link>
              </div>
            </div>

            <div className="lg:col-span-5 flex flex-col justify-between gap-4">
              <div className="rounded-lg overflow-hidden border border-gray-200 shadow-sm bg-gray-50 max-h-80">
                <img
                  src={project.kit_product?.primary_image || project.image_url || FALLBACK_PROJECT_IMAGE}
                  alt={project.title}
                  referrerPolicy="no-referrer"
                  onError={(e) => {
                    const target = e.currentTarget as HTMLImageElement;
                    if (target.src !== FALLBACK_PROJECT_IMAGE) {
                      target.src = FALLBACK_PROJECT_IMAGE;
                    }
                  }}
                  className="w-full h-full object-cover"
                />
              </div>

              <div className="rounded-xl bg-gradient-to-br from-slate-900 to-slate-950 text-white p-4 border border-amber-400/25 space-y-2">
                <div className="flex items-center gap-2 text-xs font-bold text-amber-300">
                  <Sparkles size={14} />
                  <span>Custom Project Modifications Available</span>
                </div>
                <p className="text-[11px] text-slate-300 leading-relaxed">
                  Want to swap sensors, upgrade the microcontroller (Arduino → ESP32), add custom 3D printed enclosures, or request tailored documentation for your academic viva?
                </p>
                <Link
                  to={`/custom-project?ref=${encodeURIComponent(project.title)}`}
                  className="inline-flex items-center gap-1.5 text-xs font-black text-amber-400 hover:text-amber-300"
                >
                  <span>Submit Custom Project Requirement</span>
                  <span>→</span>
                </Link>
              </div>
            </div>
          </div>
        </div>

        {/* Below-the-Fold Tabbed Engineering Details */}
        <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
          <div className="flex flex-wrap border-b border-gray-200 bg-gray-50 text-xs font-bold">
            <button
              type="button"
              onClick={() => setActiveTab('overview')}
              className={`px-5 py-3.5 border-b-2 flex items-center gap-1.5 transition ${
                activeTab === 'overview'
                  ? 'border-amber-500 text-amber-900 bg-white'
                  : 'border-transparent text-gray-600 hover:text-gray-900'
              }`}
            >
              <Cpu size={14} />
              <span>Working Principle & Overview</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('components')}
              className={`px-5 py-3.5 border-b-2 flex items-center gap-1.5 transition ${
                activeTab === 'components'
                  ? 'border-amber-500 text-amber-900 bg-white'
                  : 'border-transparent text-gray-600 hover:text-gray-900'
              }`}
            >
              <Layers size={14} />
              <span>Components Required ({components.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('resources')}
              className={`px-5 py-3.5 border-b-2 flex items-center gap-1.5 transition ${
                activeTab === 'resources'
                  ? 'border-amber-500 text-amber-900 bg-white'
                  : 'border-transparent text-gray-600 hover:text-gray-900'
              }`}
            >
              <FileText size={14} />
              <span>Digital Resources Preview ({allDigitalResources.length})</span>
            </button>
          </div>

          <div className="p-6 sm:p-8">
            {activeTab === 'overview' && (
              <div className="space-y-4 text-xs sm:text-sm text-gray-700 leading-relaxed">
                <h2 className="text-lg font-bold text-gray-900">Engineering Architecture & Working Principle</h2>
                <p>{project.short_description || project.description}</p>
                <p>{project.description}</p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
                  <div className="p-4 rounded-lg bg-gray-50 border border-gray-200">
                    <span className="text-[11px] font-bold uppercase text-gray-500">Category Domain</span>
                    <p className="font-bold text-gray-900 mt-1">{project.category}</p>
                  </div>
                  <div className="p-4 rounded-lg bg-gray-50 border border-gray-200">
                    <span className="text-[11px] font-bold uppercase text-gray-500">Skill & Build Level</span>
                    <p className="font-bold text-gray-900 mt-1">{project.difficulty}</p>
                  </div>
                  <div className="p-4 rounded-lg bg-gray-50 border border-gray-200">
                    <span className="text-[11px] font-bold uppercase text-gray-500">Estimated Assembly</span>
                    <p className="font-bold text-gray-900 mt-1">{project.estimated_time}</p>
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'components' && (
              <div className="space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b border-gray-100 gap-2">
                  <div>
                    <h2 className="text-lg font-bold text-gray-900 flex items-center space-x-2">
                      <Layers className="text-amber-500" size={20} />
                      <span>Required Hardware Components (Bill of Materials)</span>
                    </h2>
                    <p className="text-xs text-gray-500 mt-0.5">
                      All components are individually bench-tested and available directly from VK Technology.
                    </p>
                  </div>
                  <Link
                    to="/products"
                    className="inline-flex items-center space-x-1 px-4 py-2 bg-amber-400 hover:bg-amber-500 text-gray-950 font-bold rounded text-xs transition shrink-0"
                  >
                    <ShoppingBag size={14} />
                    <span>Browse All Kit Components</span>
                  </Link>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="bg-gray-50 text-gray-600 font-bold border-b border-gray-200">
                        <th className="py-2.5 px-3">#</th>
                        <th className="py-2.5 px-3">Component Name</th>
                        <th className="py-2.5 px-3 text-center">Required Qty</th>
                        <th className="py-2.5 px-3">Specification / Notes</th>
                        <th className="py-2.5 px-3 text-right">Store Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100 text-gray-700">
                      {components.map((comp, idx) => (
                        <tr key={comp.id || idx} className="hover:bg-gray-50/80">
                          <td className="py-2.5 px-3 font-semibold text-gray-400">{idx + 1}</td>
                          <td className="py-2.5 px-3 font-bold text-gray-900">{comp.name}</td>
                          <td className="py-2.5 px-3 text-center font-bold text-amber-700 bg-amber-50/50 rounded">
                            {comp.quantity}x
                          </td>
                          <td className="py-2.5 px-3 text-gray-500">{comp.notes || 'Standard project requirement'}</td>
                          <td className="py-2.5 px-3 text-right">
                            {comp.product_slug ? (
                              <Link
                                to={`/product/${comp.product_slug}`}
                                className="text-amber-600 font-bold hover:underline"
                              >
                                View In Store & Buy →
                              </Link>
                            ) : project.kit_product ? (
                              <Link
                                to={`/product/${project.kit_product.slug}`}
                                className="text-emerald-700 font-semibold hover:underline"
                              >
                                Included in Full Kit →
                              </Link>
                            ) : (
                              <span className="text-emerald-700 font-medium">Included in Full Kit</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {activeTab === 'resources' && (
              <div className="space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-gray-100">
                  <div>
                    <h2 className="text-lg font-bold text-gray-900 flex items-center gap-2">
                      <Download className="text-indigo-600" size={20} />
                      <span>Authorised Project Documentation, Source Code & Schematics</span>
                    </h2>
                    <p className="text-xs text-gray-500 mt-0.5">
                      Purchase any digital option above to unlock short-lived signed download links in your VK Technology account.
                    </p>
                  </div>
                  <Link
                    to="/account?tab=downloads"
                    className="text-xs font-bold text-indigo-700 hover:underline shrink-0"
                  >
                    Already purchased? Open My Downloads →
                  </Link>
                </div>

                {allDigitalResources.length === 0 ? (
                  <p className="text-xs text-gray-500">Digital packages for this project will appear shortly.</p>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {allDigitalResources.map((res, idx) => (
                      <div key={`${res.variant_id}-${res.resource_key}-${idx}`} className="border border-gray-200 rounded-xl p-4 bg-gray-50/70 space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-indigo-100 text-indigo-800">
                              {res.format} • {res.variant_label}
                            </span>
                            <h3 className="text-sm font-bold text-gray-900 mt-1.5">{res.title}</h3>
                          </div>
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold bg-amber-100 text-amber-900 px-2 py-1 rounded shrink-0">
                            <Lock size={11} />
                            ₹{res.variant_price}
                          </span>
                        </div>
                        <p className="text-xs text-gray-600">{res.description}</p>
                        {res.preview_excerpt && (
                          <div className="text-[11px] bg-white border border-gray-200 rounded p-2.5 text-gray-700 italic">
                            Preview: {res.preview_excerpt}
                          </div>
                        )}
                        <div className="flex items-center justify-between pt-1">
                          <span className="text-[11px] font-mono text-gray-500">{res.file_name}</span>
                          <button
                            type="button"
                            onClick={() => setSelectedVariantId(res.variant_id)}
                            className="text-xs font-bold text-indigo-700 hover:underline"
                          >
                            Select "{res.variant_label}" ↑
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Delivery & Assurance Notice */}
            <div className="mt-6 p-4 bg-emerald-50 border border-emerald-200 rounded-lg flex flex-col sm:flex-row items-center justify-between text-xs text-emerald-900 gap-2">
              <div className="flex items-center space-x-2">
                <Truck size={18} className="text-emerald-700 shrink-0" />
                <span>
                  <strong>FREE delivery on physical kits over ₹999 • Instant ₹0 delivery on Digital Downloads</strong>
                </span>
              </div>
              <div className="flex items-center space-x-2 text-emerald-800">
                <ShieldCheck size={16} />
                <span>Direct Dispatches from Pedamiram, Andhra Pradesh</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
