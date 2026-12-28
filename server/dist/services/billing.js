"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.roundCurrency = roundCurrency;
exports.getEffectiveUnitPrice = getEffectiveUnitPrice;
exports.calculateCustomPrintPricing = calculateCustomPrintPricing;
exports.calculateUnifiedOrderBilling = calculateUnifiedOrderBilling;
function roundCurrency(value) {
    const num = Number(value);
    if (!Number.isFinite(num))
        return 0;
    return Math.round((num + Number.EPSILON) * 100) / 100;
}
/**
 * Resolves effective selling unit price cleanly without treating 0 or empty values as a ₹0 sale price.
 */
function getEffectiveUnitPrice(regularPrice, discountedPrice) {
    const reg = Number(regularPrice);
    const safeReg = Number.isFinite(reg) && reg >= 0 ? reg : 0;
    if (discountedPrice !== null &&
        discountedPrice !== undefined &&
        String(discountedPrice).trim() !== '') {
        const disc = Number(discountedPrice);
        if (Number.isFinite(disc) && disc > 0 && disc < safeReg) {
            return roundCurrency(disc);
        }
    }
    return roundCurrency(safeReg);
}
/**
 * Calculates custom 3D printing pricing according to fixed VK Technology business rules:
 * - Rate per gram (default ₹10/gram, admin configurable)
 * - Minimum order charge: ₹0
 * - Shipping is calculated separately (never bundled into per-gram rate)
 * - Formula: Estimated Weight (grams) × Rate Per Gram × Quantity
 */
function calculateCustomPrintPricing(estimatedWeightGrams, quantity, ratePerGram = 10) {
    const safeWeight = Math.max(0, Number(estimatedWeightGrams) || 0);
    const safeQty = Math.max(1, Math.floor(Number(quantity) || 1));
    const safeRate = Math.max(0, Number(ratePerGram) || 0);
    const unitPrintingPrice = roundCurrency(safeWeight * safeRate);
    const totalEstimatedWeightGrams = Math.round((safeWeight * safeQty + Number.EPSILON) * 100) / 100;
    const printingSubtotal = roundCurrency(safeWeight * safeRate * safeQty);
    return {
        material: 'PLA',
        estimatedWeightPerPieceGrams: safeWeight,
        quantity: safeQty,
        totalEstimatedWeightGrams,
        ratePerGram: safeRate,
        unitPrintingPrice,
        printingSubtotal,
        minimumOrderCharge: 0
    };
}
function calculateUnifiedOrderBilling(input) {
    const productSubtotal = roundCurrency(input.productItemSubtotals.reduce((sum, val) => sum + roundCurrency(val), 0));
    const customPrintSubtotal = roundCurrency(input.customPrintSubtotals.reduce((sum, val) => sum + roundCurrency(val), 0));
    const variantSubtotal = roundCurrency((input.variantItemSubtotals || []).reduce((sum, val) => sum + roundCurrency(val), 0));
    const subtotal = roundCurrency(productSubtotal + customPrintSubtotal + variantSubtotal);
    let discountAmount = 0;
    let couponApplied = false;
    if (input.coupon && subtotal > 0) {
        const minOrder = Number(input.coupon.min_order_value || 0);
        if (subtotal >= minOrder) {
            couponApplied = true;
            if (input.coupon.discount_type === 'percentage' || input.coupon.discount_type === 'percent') {
                discountAmount = (subtotal * Number(input.coupon.discount_value)) / 100;
                if (input.coupon.max_discount_amount && discountAmount > Number(input.coupon.max_discount_amount)) {
                    discountAmount = Number(input.coupon.max_discount_amount);
                }
            }
            else {
                discountAmount = Number(input.coupon.discount_value);
            }
            discountAmount = roundCurrency(Math.min(subtotal, Math.max(0, discountAmount)));
        }
    }
    // Shipping calculated separately from product/printing charges; skipped completely for digital-only orders
    const requiresPhysicalShipping = input.hasPhysicalItems !== false;
    const freeShippingThreshold = 999;
    const baseShipping = subtotal <= 0 || !requiresPhysicalShipping
        ? 0
        : input.customShippingOverride !== undefined && input.customShippingOverride !== null
            ? Math.max(0, roundCurrency(input.customShippingOverride))
            : subtotal >= freeShippingThreshold
                ? 0
                : 60;
    const codFee = input.paymentMethod === 'cod' && subtotal > 0 && requiresPhysicalShipping ? 40 : 0;
    const shippingFee = roundCurrency(baseShipping + codFee);
    const taxAmount = 0; // Taxes inclusive or calculated per GST setting
    const totalAmount = roundCurrency(Math.max(0, subtotal - discountAmount + shippingFee + taxAmount));
    return {
        productSubtotal,
        customPrintSubtotal,
        variantSubtotal,
        requiresPhysicalShipping,
        subtotal,
        discountAmount,
        couponApplied,
        baseShipping,
        codFee,
        shippingFee,
        taxAmount,
        totalAmount
    };
}
