import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Trash2,
  Heart,
  ShoppingCart,
  ArrowRight,
  ShieldCheck,
  CheckCircle2,
  Tag,
  AlertCircle,
  Box,
  Sliders,
  Download,
  Cpu
} from 'lucide-react';
import { useCart } from '../context/CartContext';
import { useWishlist } from '../context/WishlistContext';

export const CartPage: React.FC = () => {
  const navigate = useNavigate();
  const {
    items,
    customItems,
    variantItems,
    subtotal,
    productSubtotal,
    customPrintSubtotal,
    variantSubtotal,
    isDigitalOnly,
    count,
    appliedCoupon,
    couponEligible,
    discountAmount,
    shippingFee,
    totalAmount,
    pendingKeys,
    updateQuantity,
    removeFromCart,
    updateVariantQuantity,
    removeVariantFromCart,
    updateCustomPrintItem,
    removeCustomPrintItem,
    clearCart,
    applyCoupon,
    removeCoupon
  } = useCart();

  const { toggleWishlist } = useWishlist();

  const [couponCode, setCouponCode] = useState('');
  const [couponError, setCouponError] = useState('');
  const [couponSuccess, setCouponSuccess] = useState('');
  const [applyingCoupon, setApplyingCoupon] = useState(false);
  const [cartActionError, setCartActionError] = useState('');

  const handleSafeProductQty = async (productId: number, nextQty: number) => {
    setCartActionError('');
    try {
      await updateQuantity(productId, nextQty);
    } catch (err: any) {
      setCartActionError(err.message || 'Unable to update item quantity.');
    }
  };

  const handleSafeProductRemove = async (productId: number) => {
    setCartActionError('');
    try {
      await removeFromCart(productId);
    } catch (err: any) {
      setCartActionError(err.message || 'Unable to remove item.');
    }
  };

  const handleSafeCustomQty = async (customOrderId: string, nextQty: number) => {
    setCartActionError('');
    try {
      if (nextQty <= 0) {
        await removeCustomPrintItem(customOrderId);
      } else {
        await updateCustomPrintItem(customOrderId, { quantity: nextQty });
      }
    } catch (err: any) {
      setCartActionError(err.message || 'Unable to update custom 3D printing quantity.');
    }
  };

  const handleSafeCustomRemove = async (customOrderId: string) => {
    setCartActionError('');
    try {
      await removeCustomPrintItem(customOrderId);
    } catch (err: any) {
      setCartActionError(err.message || 'Unable to remove custom 3D print.');
    }
  };

  const handleSafeVariantQty = async (variantId: string, nextQty: number) => {
    setCartActionError('');
    try {
      await updateVariantQuantity(variantId, nextQty);
    } catch (err: any) {
      setCartActionError(err.message || 'Unable to update project option quantity.');
    }
  };

  const handleSafeVariantRemove = async (variantId: string) => {
    setCartActionError('');
    try {
      await removeVariantFromCart(variantId);
    } catch (err: any) {
      setCartActionError(err.message || 'Unable to remove project option.');
    }
  };

  const freeShippingThreshold = 999;
  const freeShippingDifference = Math.max(0, freeShippingThreshold - subtotal);
  const freeShippingProgress = Math.min(100, (subtotal / freeShippingThreshold) * 100);

  const handleApplyCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    setCouponError('');
    setCouponSuccess('');
    if (!couponCode.trim()) return;

    try {
      setApplyingCoupon(true);
      await applyCoupon(couponCode.trim());
      setCouponSuccess(`Coupon code "${couponCode.trim().toUpperCase()}" applied successfully!`);
      setCouponCode('');
    } catch (err: any) {
      setCouponError(err.message || 'Invalid or expired coupon code.');
    } finally {
      setApplyingCoupon(false);
    }
  };

  const handleMoveToWishlist = async (item: any) => {
    await toggleWishlist({
      id: item.product_id,
      name: item.name,
      slug: item.slug,
      sku: item.sku,
      regular_price: item.regular_price,
      discounted_price: item.discounted_price,
      stock_quantity: item.stock_quantity,
      category_id: 1,
      description: '',
      is_featured: 0,
      is_active: 1,
      rating_avg: 4.8,
      rating_count: 1
    });
    await removeFromCart(item.product_id);
  };

  if (items.length === 0 && customItems.length === 0 && variantItems.length === 0) {
    return (
      <div className="bg-[#eaeded] min-h-screen py-8 sm:py-12">
        <div className="max-w-4xl mx-auto px-4">
          <div className="bg-white p-8 sm:p-12 rounded-lg shadow-sm border border-gray-200 text-center space-y-4">
            <div className="w-20 h-20 bg-amber-100 text-amber-700 rounded-full flex items-center justify-center mx-auto">
              <ShoppingCart size={40} />
            </div>
            <h2 className="text-2xl font-bold text-gray-900">Your Shopping Cart is empty</h2>
            <p className="text-sm text-gray-500 max-w-md mx-auto">
              Explore our range of Arduino boards, sensors, drone kits, or upload an STL file for Custom 3D Printing.
            </p>
            <div className="pt-2 flex flex-wrap justify-center gap-3">
              <Link
                to="/products"
                className="inline-flex items-center space-x-2 bg-amber-400 hover:bg-amber-500 text-gray-950 font-bold px-6 py-3 rounded-md text-sm shadow transition"
              >
                <span>Browse Products</span>
              </Link>
              <Link
                to="/custom-3d-printing"
                className="inline-flex items-center space-x-2 bg-gray-900 hover:bg-gray-800 text-white font-bold px-6 py-3 rounded-md text-sm shadow transition"
              >
                <Box size={16} />
                <span>Custom 3D Printing</span>
              </Link>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-[#eaeded] min-h-screen py-4 sm:py-6 text-left">
      <div className="max-w-[1400px] mx-auto px-2 sm:px-4">
        {/* Free Shipping / Digital Delivery Notification Bar */}
        <div className="bg-white p-4 rounded-lg shadow-sm border border-gray-200 mb-4">
          {isDigitalOnly ? (
            <div className="flex items-center text-xs font-bold text-indigo-900 space-x-2">
              <Download size={18} className="text-indigo-600" />
              <span>Digital Resources Order — <strong>₹0 Shipping Fee</strong> & Instant Authorized Download Access after payment verification.</span>
            </div>
          ) : freeShippingDifference === 0 ? (
            <div className="flex items-center text-xs font-bold text-emerald-800 space-x-2">
              <CheckCircle2 size={18} className="text-emerald-600" />
              <span>Congratulations! Your order qualifies for <strong>FREE Delivery</strong> across India.</span>
            </div>
          ) : (
            <div className="space-y-1.5">
              <div className="flex justify-between items-center text-xs font-semibold text-gray-800">
                <span>
                  Add <strong className="text-vk-price">₹{freeShippingDifference.toFixed(2)}</strong> more of eligible items to your order for <strong>FREE Delivery</strong>
                </span>
                <span className="text-gray-500">{Math.round(freeShippingProgress)}%</span>
              </div>
              <div className="w-full bg-gray-200 rounded-full h-2 overflow-hidden">
                <div
                  className="bg-amber-400 h-2 rounded-full transition-all duration-300"
                  style={{ width: `${freeShippingProgress}%` }}
                />
              </div>
            </div>
          )}
        </div>

        {/* Cart Main Columns */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Items List (8 cols) */}
          <div className="lg:col-span-8 bg-white p-4 sm:p-6 rounded-lg shadow-sm border border-gray-200 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-gray-200">
              <h1 className="text-xl sm:text-2xl font-bold text-gray-900">
                Shopping Cart ({count} {count === 1 ? 'item' : 'items'})
              </h1>
              <button
                onClick={clearCart}
                className="text-xs text-red-600 hover:underline font-semibold"
              >
                Clear Cart
              </button>
            </div>

            {/* Cart Items Header & Error Alert */}
            {cartActionError && (
              <div className="mb-3 bg-red-50 border border-red-200 text-red-700 text-xs p-3 rounded flex items-center space-x-2">
                <AlertCircle size={15} className="shrink-0" />
                <span>{cartActionError}</span>
              </div>
            )}

            {/* Standard Store Products */}
            {items.length > 0 && (
            <div className="divide-y divide-gray-200">
              {items.map((item) => (
                <div key={item.product_id} className="py-4 flex flex-col sm:flex-row gap-4">
                  {/* Thumbnail */}
                  <Link
                    to={`/product/${item.slug}`}
                    className="w-24 h-24 sm:w-28 sm:h-28 bg-gray-50 rounded border border-gray-200 p-2 shrink-0 flex items-center justify-center self-center sm:self-start"
                  >
                    <img
                      src={item.image_url}
                      alt={item.name}
                      className="max-h-full max-w-full object-contain"
                    />
                  </Link>

                  {/* Details */}
                  <div className="flex-1 flex flex-col justify-between">
                    <div>
                      <div className="flex justify-between items-start gap-2">
                        <Link
                          to={`/product/${item.slug}`}
                          className="font-semibold text-sm text-gray-900 hover:text-amber-600 leading-snug line-clamp-2"
                        >
                          {item.name}
                        </Link>
                        <div className="text-right shrink-0">
                          <span className="text-base font-bold text-gray-900">
                            ₹{(item.price * item.quantity).toLocaleString('en-IN')}
                          </span>
                          {item.quantity > 1 && (
                            <span className="block text-[11px] text-gray-500">
                              (₹{item.price} each)
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="text-xs text-gray-500 mt-1">
                        SKU: <span className="font-mono text-gray-700">{item.sku}</span>
                      </div>

                      {/* Stock availability */}
                      <span className="text-xs text-vk-stockGreen font-medium block mt-1">
                        In Stock ({item.stock_quantity} available)
                      </span>
                    </div>

                    {/* Quantity Controls & Delete */}
                    <div className="flex flex-wrap items-center gap-3 mt-3 pt-2 border-t border-gray-100 text-xs">
                      {/* Qty Box */}
                      <div className="flex items-center border border-gray-300 rounded overflow-hidden">
                        <button
                          onClick={() => handleSafeProductQty(item.product_id, item.quantity - 1)}
                          disabled={pendingKeys.includes(`prod:${item.product_id}`)}
                          className="px-2.5 py-1 bg-gray-100 hover:bg-gray-200 font-bold text-gray-700 transition disabled:opacity-40"
                        >
                          -
                        </button>
                        <span className="px-3 py-1 font-bold text-gray-800">
                          {item.quantity}
                        </span>
                        <button
                          onClick={() => handleSafeProductQty(item.product_id, item.quantity + 1)}
                          disabled={item.quantity >= item.stock_quantity || pendingKeys.includes(`prod:${item.product_id}`)}
                          className="px-2.5 py-1 bg-gray-100 hover:bg-gray-200 font-bold text-gray-700 transition disabled:opacity-40"
                        >
                          +
                        </button>
                      </div>

                      <span className="text-gray-300">|</span>

                      <button
                        onClick={() => handleSafeProductRemove(item.product_id)}
                        disabled={pendingKeys.includes(`prod:${item.product_id}`)}
                        className="text-red-600 hover:underline flex items-center space-x-1 disabled:opacity-40"
                      >
                        <Trash2 size={13} />
                        <span>Delete</span>
                      </button>

                      <span className="text-gray-300">|</span>

                      <button
                        onClick={() => handleMoveToWishlist(item)}
                        className="text-vk-blue hover:underline flex items-center space-x-1"
                      >
                        <Heart size={13} />
                        <span>Save for later</span>
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
            )}

            {/* Dedicated Custom 3D Printing Orders Section */}
            {customItems.length > 0 && (
              <div className={items.length > 0 ? 'mt-6 pt-5 border-t-2 border-amber-200' : ''}>
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center space-x-2">
                    <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-bold bg-amber-100 text-amber-800">
                      <Box size={13} className="mr-1.5" />
                      Custom 3D Printing Orders ({customItems.length})
                    </span>
                    <span className="text-[11px] text-gray-500">PLA • ₹{customItems[0].rate_per_gram}/g • Shipping separate</span>
                  </div>
                  <Link
                    to="/custom-3d-printing"
                    className="text-xs text-vk-blue hover:underline font-semibold"
                  >
                    + Upload Another STL
                  </Link>
                </div>

                <div className="divide-y divide-amber-100 bg-amber-50/40 rounded-lg border border-amber-200/80 px-4">
                  {customItems.map((c) => {
                    const totalWeight = Math.round(c.estimated_weight * c.quantity * 100) / 100;
                    const busy = pendingKeys.includes(`custom:${c.custom_order_id}`);
                    return (
                      <div key={c.custom_order_id} className="py-4 flex flex-col sm:flex-row gap-4 justify-between">
                        <div className="space-y-1.5 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-bold text-sm text-gray-900">{c.original_file_name}</span>
                            <span className="text-[10px] font-mono bg-white border border-gray-200 px-1.5 py-0.5 rounded text-gray-600">
                              ID: {c.custom_order_id}
                            </span>
                          </div>
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] text-gray-600 pt-1">
                            <div>
                              <span className="text-gray-400">Material:</span>{' '}
                              <strong className="text-gray-800">{c.material}</strong>
                            </div>
                            <div>
                              <span className="text-gray-400">Dimensions:</span>{' '}
                              <strong className="text-gray-800">
                                {c.dimensions.xMm}×{c.dimensions.yMm}×{c.dimensions.zMm} mm
                              </strong>
                            </div>
                            <div>
                              <span className="text-gray-400">Settings:</span>{' '}
                              <strong className="text-gray-800">
                                {c.infill}% infill • {c.layer_height}mm • {c.print_quality}
                              </strong>
                            </div>
                            <div>
                              <span className="text-gray-400">Est. Weight:</span>{' '}
                              <strong className="text-gray-800">
                                {c.estimated_weight}g/pc ({totalWeight}g total)
                              </strong>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-3 pt-2 text-xs">
                            <div className="flex items-center border border-gray-300 bg-white rounded overflow-hidden">
                              <button
                                onClick={() => handleSafeCustomQty(c.custom_order_id, c.quantity - 1)}
                                disabled={busy}
                                className="px-2.5 py-1 bg-gray-100 hover:bg-gray-200 font-bold text-gray-700 disabled:opacity-40"
                              >
                                -
                              </button>
                              <span className="px-3 py-1 font-bold text-gray-800">{c.quantity}</span>
                              <button
                                onClick={() => handleSafeCustomQty(c.custom_order_id, c.quantity + 1)}
                                disabled={busy}
                                className="px-2.5 py-1 bg-gray-100 hover:bg-gray-200 font-bold text-gray-700 disabled:opacity-40"
                              >
                                +
                              </button>
                            </div>

                            <span className="text-gray-300">|</span>

                            <Link
                              to={`/custom-3d-printing?edit=${encodeURIComponent(c.custom_order_id)}`}
                              className="text-vk-blue hover:underline flex items-center space-x-1 font-medium"
                            >
                              <Sliders size={12} />
                              <span>Edit Settings</span>
                            </Link>

                            <span className="text-gray-300">|</span>

                            <button
                              onClick={() => handleSafeCustomRemove(c.custom_order_id)}
                              disabled={busy}
                              className="text-red-600 hover:underline flex items-center space-x-1 disabled:opacity-40"
                            >
                              <Trash2 size={13} />
                              <span>Remove</span>
                            </button>
                          </div>
                        </div>

                        <div className="text-left sm:text-right shrink-0">
                          <div className="text-base font-extrabold text-gray-900">
                            ₹{c.printing_subtotal.toLocaleString('en-IN')}
                          </div>
                          <div className="text-[11px] text-gray-500">
                            {c.estimated_weight}g × ₹{c.rate_per_gram}/g × {c.quantity}
                          </div>
                          <div className="text-[10px] text-amber-700 font-medium mt-0.5">
                            Shipping calculated separately
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Project Purchase Variants & Digital Bundles */}
            {variantItems.length > 0 && (
              <div className={items.length > 0 || customItems.length > 0 ? 'mt-6 pt-5 border-t-2 border-indigo-200' : ''}>
                <div className="flex items-center justify-between mb-3">
                  <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-bold bg-indigo-100 text-indigo-800">
                    <Cpu size={13} className="mr-1.5" />
                    Engineering Project Kits & Digital Resources ({variantItems.length})
                  </span>
                  <Link to="/projects" className="text-xs text-vk-blue hover:underline font-semibold">
                    + Browse More Projects
                  </Link>
                </div>

                <div className="divide-y divide-indigo-100 bg-indigo-50/40 rounded-lg border border-indigo-200/80 px-4">
                  {variantItems.map((v) => {
                    const busy = pendingKeys.includes(`var:${v.variant_id}`);
                    const isDigital = v.fulfillment_type === 'digital';
                    return (
                      <div key={v.variant_id} className="py-4 flex flex-col sm:flex-row gap-4 justify-between items-start sm:items-center">
                        <div className="space-y-1 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <Link to={`/projects/${v.project_slug}`} className="font-bold text-sm text-gray-900 hover:text-amber-700">
                              {v.project_title}
                            </Link>
                            <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase ${
                              isDigital ? 'bg-indigo-600 text-white' : 'bg-emerald-100 text-emerald-800'
                            }`}>
                              {isDigital ? 'Digital Download' : 'Physical Hardware'}
                            </span>
                          </div>
                          <div className="text-xs font-semibold text-indigo-900">{v.label}</div>
                          <div className="text-[11px] text-gray-500 font-mono">SKU: {v.sku}</div>
                          {isDigital && (
                            <p className="text-[11px] text-indigo-700 font-medium">
                              Unlocks signed file download links in Account → Downloads right after payment.
                            </p>
                          )}

                          <div className="flex flex-wrap items-center gap-3 pt-2 text-xs">
                            {!isDigital ? (
                              <div className="flex items-center border border-gray-300 bg-white rounded overflow-hidden">
                                <button
                                  onClick={() => handleSafeVariantQty(v.variant_id, v.quantity - 1)}
                                  disabled={busy}
                                  className="px-2.5 py-1 bg-gray-100 hover:bg-gray-200 font-bold text-gray-700 disabled:opacity-40"
                                >
                                  -
                                </button>
                                <span className="px-3 py-1 font-bold text-gray-800">{v.quantity}</span>
                                <button
                                  onClick={() => handleSafeVariantQty(v.variant_id, v.quantity + 1)}
                                  disabled={v.quantity >= v.stock_quantity || busy}
                                  className="px-2.5 py-1 bg-gray-100 hover:bg-gray-200 font-bold text-gray-700 disabled:opacity-40"
                                >
                                  +
                                </button>
                              </div>
                            ) : (
                              <span className="text-[11px] text-gray-600 font-semibold">License Qty: 1 (Instant Access)</span>
                            )}

                            <span className="text-gray-300">|</span>

                            <button
                              onClick={() => handleSafeVariantRemove(v.variant_id)}
                              disabled={busy}
                              className="text-red-600 hover:underline flex items-center space-x-1 disabled:opacity-40"
                            >
                              <Trash2 size={13} />
                              <span>Remove</span>
                            </button>
                          </div>
                        </div>

                        <div className="text-left sm:text-right shrink-0">
                          <div className="text-base font-extrabold text-gray-900">
                            ₹{(v.price * v.quantity).toLocaleString('en-IN')}
                          </div>
                          {!isDigital && v.quantity > 1 && (
                            <div className="text-[11px] text-gray-500">₹{v.price} each</div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Subtotal Footer */}
            <div className="text-right pt-4 border-t border-gray-200 text-sm">
              <span>Subtotal ({count} items): </span>
              <strong className="text-base text-gray-900 font-extrabold">
                ₹{subtotal.toLocaleString('en-IN')}
              </strong>
            </div>
          </div>

          {/* Right Summary Column (4 cols) */}
          <div className="lg:col-span-4 space-y-4">
            {/* Order Summary Box */}
            <div className="bg-white p-5 rounded-lg shadow-sm border border-gray-200 space-y-4">
              <h3 className="font-bold text-base text-gray-900 border-b border-gray-100 pb-2">
                Order Summary
              </h3>

              <div className="space-y-2 text-xs text-gray-700">
                {(items.length > 0 && (customItems.length > 0 || variantItems.length > 0)) || (customItems.length > 0 && variantItems.length > 0) ? (
                  <>
                    {productSubtotal > 0 && (
                      <div className="flex justify-between text-gray-500">
                        <span>Standard Products Subtotal:</span>
                        <span>₹{productSubtotal.toLocaleString('en-IN')}</span>
                      </div>
                    )}
                    {customPrintSubtotal > 0 && (
                      <div className="flex justify-between text-amber-800">
                        <span>Custom 3D Printing Subtotal:</span>
                        <span>₹{customPrintSubtotal.toLocaleString('en-IN')}</span>
                      </div>
                    )}
                    {variantSubtotal > 0 && (
                      <div className="flex justify-between text-indigo-800">
                        <span>Project Kits & Resources Subtotal:</span>
                        <span>₹{variantSubtotal.toLocaleString('en-IN')}</span>
                      </div>
                    )}
                  </>
                ) : null}

                <div className="flex justify-between">
                  <span>Items Subtotal:</span>
                  <span className="font-semibold text-gray-900">₹{subtotal.toLocaleString('en-IN')}</span>
                </div>

                {appliedCoupon && !couponEligible && (
                  <div className="text-[11px] text-amber-800 bg-amber-50 p-2 rounded border border-amber-200">
                    Coupon <strong>{appliedCoupon.code}</strong> requires minimum order ₹{appliedCoupon.min_order_value}.
                  </div>
                )}

                {appliedCoupon && (
                  <div className="flex justify-between text-emerald-700 font-semibold bg-emerald-50 p-2 rounded border border-emerald-200">
                    <div>
                      <span>Coupon ({appliedCoupon.code}):</span>
                      <button
                        onClick={removeCoupon}
                        className="block text-[10px] text-red-600 hover:underline font-normal"
                      >
                        Remove
                      </button>
                    </div>
                    <span>-₹{discountAmount.toLocaleString('en-IN')}</span>
                  </div>
                )}

                <div className="flex justify-between">
                  <span>Estimated Shipping:</span>
                  <span>
                    {shippingFee === 0 ? (
                      <strong className="text-emerald-700">FREE</strong>
                    ) : (
                      `₹${shippingFee}`
                    )}
                  </span>
                </div>

                <div className="border-t border-gray-200 pt-3 flex justify-between text-base font-extrabold text-gray-900">
                  <span>Order Total:</span>
                  <span className="text-vk-price">
                    ₹{totalAmount.toLocaleString('en-IN')}
                  </span>
                </div>
              </div>

              {/* Proceed to checkout button */}
              <button
                onClick={() => navigate('/checkout')}
                className="w-full bg-amber-400 hover:bg-amber-500 text-gray-950 font-bold py-3 rounded-md text-xs sm:text-sm shadow transition flex items-center justify-center space-x-2 active:scale-95"
              >
                <span>Proceed to Checkout</span>
                <ArrowRight size={16} />
              </button>

              <div className="text-[11px] text-gray-500 text-center flex items-center justify-center space-x-1.5">
                <ShieldCheck size={14} className="text-emerald-600" />
                <span>Safe & Secure Checkout via Razorpay & COD</span>
              </div>
            </div>

            {/* Apply Coupon Box */}
            <div className="bg-white p-5 rounded-lg shadow-sm border border-gray-200 space-y-3">
              <div className="flex items-center space-x-2 text-xs font-bold text-gray-800">
                <Tag size={16} className="text-amber-500" />
                <span>Have a Promotional Coupon?</span>
              </div>

              {couponSuccess && (
                <div className="bg-emerald-50 border border-emerald-300 text-emerald-800 p-2 rounded text-xs">
                  {couponSuccess}
                </div>
              )}

              {couponError && (
                <div className="bg-red-50 border border-red-300 text-red-800 p-2 rounded text-xs">
                  {couponError}
                </div>
              )}

              <form onSubmit={handleApplyCoupon} className="flex gap-2">
                <input
                  type="text"
                  placeholder="Enter coupon code (e.g. WELCOMEVK)"
                  value={couponCode}
                  onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                  className="flex-1 px-3 py-2 border border-gray-300 rounded text-xs font-mono font-bold focus:outline-none focus:ring-1 focus:ring-amber-500 uppercase"
                />
                <button
                  type="submit"
                  disabled={applyingCoupon}
                  className="bg-gray-100 hover:bg-gray-200 border border-gray-300 text-gray-800 font-bold px-3 py-2 rounded text-xs transition disabled:opacity-50"
                >
                  {applyingCoupon ? '...' : 'Apply'}
                </button>
              </form>

              <div className="text-[10px] text-gray-500">
                Available codes: <strong className="text-amber-700">WELCOMEVK</strong> (10% off), <strong className="text-amber-700">FREESHIP</strong>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
