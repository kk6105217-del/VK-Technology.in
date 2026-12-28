"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.ordersRouter = void 0;
const express_1 = require("express");
const crypto_1 = __importDefault(require("crypto"));
const database_js_1 = require("../database.js");
const config_js_1 = require("../config.js");
const paymentService_js_1 = require("../services/paymentService.js");
const auth_js_1 = require("../middleware/auth.js");
const database_js_2 = require("../config/database.js");
const Product_js_1 = require("../models/Product.js");
const Order_js_1 = require("../models/Order.js");
const CustomPrintingOrder_js_1 = require("../models/CustomPrintingOrder.js");
const cart_js_1 = require("./cart.js");
const billing_js_1 = require("../services/billing.js");
const stlSlicer_js_1 = require("../services/stlSlicer.js");
const stlStorage_js_1 = require("../services/stlStorage.js");
const custom3dPrinting_js_1 = require("./custom3dPrinting.js");
const notifications_js_1 = require("../services/notifications.js");
const projectVariantSeeder_js_1 = require("../services/projectVariantSeeder.js");
const digitalDownloads_js_1 = require("../services/digitalDownloads.js");
exports.ordersRouter = (0, express_1.Router)();
// Helper to generate unique order number
function generateOrderNumber() {
    const randomSuffix = Math.floor(1000 + Math.random() * 9000);
    const timestamp = Date.now().toString().slice(-4);
    return `VK-${new Date().getFullYear()}-${timestamp}${randomSuffix}`;
}
// Create a new order (Supports both logged-in users and guests)
exports.ordersRouter.post('/', auth_js_1.optionalToken, async (req, res) => {
    try {
        const { customer_name, customer_email, customer_phone, shipping_address, items = [], custom_items = [], variant_items = [], coupon_code, payment_method, // 'razorpay' | 'cod' | 'upi_qr'
        notes, utr_number, payment_screenshot } = req.body;
        const regularItemsInput = Array.isArray(items) ? items : [];
        const customItemsInput = Array.isArray(custom_items) ? custom_items : [];
        const variantItemsInput = Array.isArray(variant_items) ? variant_items : [];
        if (!customer_name ||
            !customer_email ||
            !customer_phone ||
            (regularItemsInput.length === 0 && customItemsInput.length === 0 && variantItemsInput.length === 0)) {
            res.status(400).json({ error: 'Please provide all customer details and at least one item.' });
            return;
        }
        if (!['razorpay', 'cod', 'upi_qr'].includes(payment_method)) {
            res.status(400).json({ error: 'Invalid payment method selected.' });
            return;
        }
        const userId = req.user ? Number(req.user.id) : null;
        const guestId = (req.headers['x-guest-id'] || '').trim() || null;
        // Server-side validation of regular products, prices, and stock (NEVER trust client prices)
        const validatedItems = [];
        for (const item of regularItemsInput) {
            const productId = Number(item?.product_id);
            const quantity = Math.floor(Number(item?.quantity));
            if (!Number.isInteger(productId) || productId <= 0 || !Number.isInteger(quantity) || quantity <= 0) {
                res.status(400).json({ error: 'Invalid product or quantity in order payload.' });
                return;
            }
            let product = database_js_1.db.prepare(`
        SELECT p.*, 
          (SELECT image_url FROM product_images pi WHERE pi.product_id = p.id ORDER BY pi.is_primary DESC LIMIT 1) as primary_image
        FROM products p 
        WHERE p.id = ? AND p.is_active = 1 AND p.deleted_at IS NULL
      `).get(productId);
            if (!product && (0, database_js_2.isMongoConnected)()) {
                const mongoProd = await Product_js_1.Product.findOne({ id: productId, is_active: true, deleted_at: null }).lean();
                if (mongoProd) {
                    product = {
                        id: Number(mongoProd.id),
                        name: mongoProd.name,
                        sku: mongoProd.sku,
                        regular_price: mongoProd.price,
                        discounted_price: mongoProd.discounted_price,
                        stock_quantity: mongoProd.stock_quantity,
                        primary_image: mongoProd.image_url || ''
                    };
                }
            }
            if (!product) {
                res.status(400).json({ error: `Product ID #${productId} is no longer available.` });
                return;
            }
            if (Number(product.stock_quantity) < quantity) {
                res.status(400).json({
                    error: `Insufficient stock for "${product.name}". Only ${product.stock_quantity} left in stock.`
                });
                return;
            }
            const unitPrice = (0, billing_js_1.getEffectiveUnitPrice)(product.regular_price, product.discounted_price);
            const itemTotal = (0, billing_js_1.roundCurrency)(unitPrice * quantity);
            validatedItems.push({
                item_type: 'product',
                product_id: Number(product.id),
                fulfillment_type: 'physical',
                product_name: product.name,
                product_sku: product.sku,
                product_image: product.primary_image || '',
                unit_price: unitPrice,
                quantity,
                total_price: itemTotal
            });
        }
        // Server-side validation of Project Purchase Variants (Kit, Assembled, Report/PPT, Code, Circuit)
        const validatedVariantItems = [];
        for (const vInput of variantItemsInput) {
            const variantId = String(vInput?.variant_id || '').trim();
            const rawQty = Math.floor(Number(vInput?.quantity ?? 1));
            if (!variantId || !Number.isInteger(rawQty) || rawQty < 1 || rawQty > 100) {
                res.status(400).json({ error: 'Invalid project purchase variant or quantity.' });
                return;
            }
            const variant = await (0, projectVariantSeeder_js_1.getProjectVariantById)(variantId);
            if (!variant || !variant.is_active) {
                res.status(400).json({ error: `Project option (${variantId}) is currently unavailable.` });
                return;
            }
            const finalQty = variant.fulfillment_type === 'digital' ? 1 : rawQty;
            if (variant.fulfillment_type === 'physical' && variant.stock_quantity < finalQty) {
                res.status(400).json({
                    error: `Insufficient stock for "${variant.project_title} - ${variant.label}". Only ${variant.stock_quantity} left.`
                });
                return;
            }
            const itemTotal = (0, billing_js_1.roundCurrency)(variant.price * finalQty);
            validatedItems.push({
                item_type: 'project_variant',
                product_id: variant.linked_product_id || null,
                variant_id: variant.variant_id,
                variant_type: variant.variant_type,
                project_slug: variant.project_slug,
                fulfillment_type: variant.fulfillment_type,
                product_name: `${variant.project_title} — ${variant.label}`,
                product_sku: variant.sku,
                product_image: variant.image_url || '',
                unit_price: variant.price,
                quantity: finalQty,
                total_price: itemTotal
            });
            validatedVariantItems.push({
                variant_id: variant.variant_id,
                quantity: finalQty,
                fulfillment_type: variant.fulfillment_type,
                linked_product_id: variant.linked_product_id || null,
            });
        }
        // Server-side validation and re-slicing of Custom 3D Printing items
        const settings = customItemsInput.length > 0 ? await (0, stlSlicer_js_1.getPrintingEngineSettings)() : null;
        const validatedCustomItems = [];
        for (const cItem of customItemsInput) {
            const stlFileId = String(cItem?.stlFileId || cItem?.stl_file_id || '').trim();
            if (!stlFileId) {
                res.status(400).json({ error: 'Custom 3D print item is missing stlFileId.' });
                return;
            }
            const material = String(cItem?.material || 'PLA').toUpperCase();
            if (material !== 'PLA') {
                res.status(400).json({ error: 'Only PLA material is supported for Custom 3D Printing.' });
                return;
            }
            const infill = Number(cItem?.infill ?? 20);
            const layerHeight = Number(cItem?.layerHeight ?? cItem?.layer_height ?? 0.2);
            const printQuality = (cItem?.printQuality || cItem?.print_quality || 'Standard');
            const quantity = Math.floor(Number(cItem?.quantity ?? 1));
            if (!stlSlicer_js_1.ALLOWED_INFILL_VALUES.includes(infill) ||
                !stlSlicer_js_1.ALLOWED_LAYER_HEIGHTS.includes(layerHeight) ||
                !stlSlicer_js_1.ALLOWED_PRINT_QUALITIES.includes(printQuality) ||
                !Number.isInteger(quantity) ||
                quantity < 1 ||
                quantity > 1000) {
                res.status(400).json({ error: 'Invalid Custom 3D Printing configuration or quantity.' });
                return;
            }
            const meta = await (0, stlStorage_js_1.getStlMetadata)(stlFileId);
            const stlBuffer = await (0, stlStorage_js_1.readStlBuffer)(stlFileId);
            if (!meta || !stlBuffer) {
                res.status(400).json({ error: `STL model (${stlFileId}) is unavailable or expired. Please upload again.` });
                return;
            }
            // Prevent accessing another customer's uploaded STL
            if (meta.userId && userId && Number(meta.userId) !== userId && req.user?.role !== 'SUPER_ADMIN' && req.user?.role !== 'admin') {
                res.status(403).json({ error: 'Unauthorized access to uploaded STL file.' });
                return;
            }
            if (!userId && meta.guestId && guestId && meta.guestId !== guestId) {
                res.status(403).json({ error: 'Unauthorized guest session for STL file.' });
                return;
            }
            const parsedMesh = (0, stlSlicer_js_1.parseStlBuffer)(stlBuffer);
            const sliceRes = await (0, stlSlicer_js_1.sliceStlModel)(stlBuffer, { material: 'PLA', infill, layerHeight, printQuality }, parsedMesh);
            const pricing = (0, billing_js_1.calculateCustomPrintPricing)(sliceRes.estimatedWeightGrams, quantity, settings.ratePerGram);
            const customOrderId = typeof cItem?.custom_order_id === 'string' && cItem.custom_order_id.trim()
                ? cItem.custom_order_id.trim()
                : `3DP-${Date.now().toString(36).toUpperCase()}-${crypto_1.default.randomBytes(3).toString('hex').toUpperCase()}`;
            const internalCostEstimate = (0, custom3dPrinting_js_1.computeInternalProductionCost)(pricing.estimatedWeightPerPieceGrams, pricing.quantity, sliceRes.estimatedPrintTimeMinutes, pricing.printingSubtotal, settings.internalCosts);
            validatedItems.push({
                item_type: 'custom_3d_print',
                product_id: null,
                product_name: `Custom 3D Print (PLA): ${meta.originalFileName} [${infill}% infill, ${layerHeight}mm]`,
                product_sku: `VK-3DP-${customOrderId.slice(-6)}`,
                product_image: '',
                unit_price: pricing.unitPrintingPrice,
                quantity: pricing.quantity,
                total_price: pricing.printingSubtotal,
                custom_order_id: customOrderId,
                custom_config: {
                    stlFileId,
                    stlFileUrl: `/api/custom-3d-printing/files/${stlFileId}`,
                    originalFileName: meta.originalFileName,
                    fileSize: meta.fileSize,
                    dimensions: parsedMesh.dimensions,
                    material: 'PLA',
                    infill,
                    layerHeight,
                    printQuality,
                    estimatedWeight: pricing.estimatedWeightPerPieceGrams,
                    estimatedPrintTimeMinutes: sliceRes.estimatedPrintTimeMinutes,
                    slicerEngine: sliceRes.slicerEngine,
                    ratePerGram: pricing.ratePerGram,
                    printingSubtotal: pricing.printingSubtotal,
                    internalCostEstimate
                }
            });
            validatedCustomItems.push({
                customOrderId,
                stlFileId,
                stlFileUrl: `/api/custom-3d-printing/files/${stlFileId}`,
                originalFileName: meta.originalFileName,
                fileSize: meta.fileSize,
                dimensions: parsedMesh.dimensions,
                material: 'PLA',
                infill,
                layerHeight,
                printQuality,
                estimatedWeight: pricing.estimatedWeightPerPieceGrams,
                estimatedPrintTimeMinutes: sliceRes.estimatedPrintTimeMinutes,
                slicerEngine: sliceRes.slicerEngine,
                ratePerGram: pricing.ratePerGram,
                quantity: pricing.quantity,
                printingSubtotal: pricing.printingSubtotal,
                internalCostEstimate
            });
        }
        // Coupon calculation via shared billing engine
        let appliedCoupon = null;
        if (coupon_code) {
            const coupon = database_js_1.db.prepare('SELECT * FROM coupons WHERE code = ? AND is_active = 1').get(coupon_code.trim().toUpperCase());
            if (coupon) {
                appliedCoupon = coupon;
            }
        }
        const hasPhysicalItems = regularItemsInput.length > 0 ||
            validatedCustomItems.length > 0 ||
            validatedVariantItems.some((v) => v.fulfillment_type === 'physical');
        const isDigitalOnlyOrder = !hasPhysicalItems;
        if (hasPhysicalItems && (!shipping_address || !shipping_address.address_line1 || !shipping_address.city || !shipping_address.postal_code)) {
            res.status(400).json({ error: 'Please provide a complete shipping address for physical hardware delivery.' });
            return;
        }
        if (isDigitalOnlyOrder && payment_method === 'cod') {
            res.status(400).json({ error: 'Cash on Delivery is unavailable for digital-only orders. Please pay online via UPI or Razorpay.' });
            return;
        }
        const effectiveShippingAddress = isDigitalOnlyOrder
            ? {
                full_name: customer_name.trim(),
                phone: customer_phone.trim(),
                address_line1: 'Digital Delivery — Instant Account Download',
                city: 'Online',
                state: 'India',
                postal_code: '500000',
            }
            : shipping_address;
        const billing = (0, billing_js_1.calculateUnifiedOrderBilling)({
            productItemSubtotals: validatedItems.filter((i) => i.item_type === 'product').map((i) => i.total_price),
            customPrintSubtotals: validatedCustomItems.map((c) => c.printingSubtotal),
            variantItemSubtotals: validatedItems.filter((i) => i.item_type === 'project_variant').map((i) => i.total_price),
            hasPhysicalItems,
            coupon: appliedCoupon,
            paymentMethod: payment_method
        });
        if (appliedCoupon && !billing.couponApplied) {
            appliedCoupon = null;
        }
        const subtotal = billing.subtotal;
        const discountAmount = billing.discountAmount;
        const shippingFee = billing.shippingFee;
        const totalAmount = billing.totalAmount;
        const orderNumber = generateOrderNumber();
        // Initial status
        let paymentStatus = 'Pending Payment';
        let orderStatus = 'Pending Payment';
        if (payment_method === 'cod') {
            paymentStatus = 'Pending Payment (COD)';
            orderStatus = 'Confirmed';
        }
        else if (payment_method === 'upi_qr') {
            paymentStatus = 'Pending Verification';
            orderStatus = 'Processing';
        }
        // Insert order in transaction
        const insertOrderStmt = database_js_1.db.prepare(`
      INSERT INTO orders (
        order_number, user_id, customer_name, customer_email, customer_phone,
        shipping_address_json, subtotal, discount_amount, coupon_code,
        shipping_fee, tax_amount, total_amount, payment_method, payment_status,
        order_status, notes, utr_number, payment_screenshot, is_digital_only
      ) VALUES (
        ?, ?, ?, ?, ?,
        ?, ?, ?, ?,
        ?, 0, ?, ?, ?,
        ?, ?, ?, ?, ?
      )
    `);
        const insertResult = insertOrderStmt.run(orderNumber, userId, customer_name.trim(), customer_email.trim().toLowerCase(), customer_phone.trim(), JSON.stringify(effectiveShippingAddress), subtotal, discountAmount, appliedCoupon ? appliedCoupon.code : null, shippingFee, totalAmount, payment_method, paymentStatus, orderStatus, notes || null, utr_number || null, payment_screenshot || null, isDigitalOnlyOrder ? 1 : 0);
        const orderId = Number(insertResult.lastInsertRowid);
        // Insert order items (regular products, Custom 3D Printing, and Project Purchase Variants)
        const insertItemStmt = database_js_1.db.prepare(`
      INSERT INTO order_items (
        order_id, product_id, item_type, custom_order_id, custom_config_json,
        variant_id, variant_type, project_slug, fulfillment_type,
        product_name, product_sku, product_image, unit_price, quantity, total_price
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
        for (const item of validatedItems) {
            insertItemStmt.run(orderId, item.product_id || null, item.item_type || 'product', item.custom_order_id || null, item.custom_config ? JSON.stringify(item.custom_config) : null, item.variant_id || null, item.variant_type || null, item.project_slug || null, item.fulfillment_type || 'physical', item.product_name, item.product_sku, item.product_image, item.unit_price, item.quantity, item.total_price);
        }
        // Create dedicated CustomPrintingOrder records (SQLite + MongoDB) for Admin Dashboard management
        const hasRegularProducts = validatedItems.some((i) => i.item_type === 'product');
        const customOnlyShippingShare = !hasRegularProducts && validatedCustomItems.length > 0
            ? (0, billing_js_1.roundCurrency)(shippingFee / validatedCustomItems.length)
            : 0;
        if (validatedCustomItems.length > 0) {
            const insertCustomOrderStmt = database_js_1.db.prepare(`
        INSERT INTO custom_printing_orders (
          order_id, linked_order_id, linked_order_number, user_id, guest_id,
          customer_name, customer_email, customer_phone,
          stl_file_id, stl_file_url, original_file_name, file_size, dimensions_json,
          material, infill, layer_height, print_quality,
          estimated_weight, estimated_print_time_minutes, slicer_engine,
          rate_per_gram, quantity, printing_subtotal, shipping_charge, final_total,
          payment_status, order_status, internal_cost_json
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
            for (let idx = 0; idx < validatedCustomItems.length; idx++) {
                const c = validatedCustomItems[idx];
                // Allocate exact shipping without rounding drift if custom-only order; otherwise separate shipping lives on parent order
                const allocatedShipping = !hasRegularProducts && idx === 0
                    ? (0, billing_js_1.roundCurrency)(shippingFee - customOnlyShippingShare * (validatedCustomItems.length - 1))
                    : customOnlyShippingShare;
                const customFinalTotal = (0, billing_js_1.roundCurrency)(c.printingSubtotal + allocatedShipping);
                insertCustomOrderStmt.run(c.customOrderId, orderId, orderNumber, userId, guestId, customer_name.trim(), customer_email.trim().toLowerCase(), customer_phone.trim(), c.stlFileId, c.stlFileUrl, c.originalFileName, c.fileSize, JSON.stringify(c.dimensions), c.material, c.infill, c.layerHeight, c.printQuality, c.estimatedWeight, c.estimatedPrintTimeMinutes, c.slicerEngine, c.ratePerGram, c.quantity, c.printingSubtotal, allocatedShipping, customFinalTotal, paymentStatus, 'Pending', JSON.stringify(c.internalCostEstimate));
                if ((0, database_js_2.isMongoConnected)()) {
                    try {
                        await CustomPrintingOrder_js_1.CustomPrintingOrder.create({
                            orderId: c.customOrderId,
                            linkedOrderId: orderId,
                            linkedOrderNumber: orderNumber,
                            userId,
                            guestId,
                            customerName: customer_name.trim(),
                            customerEmail: customer_email.trim().toLowerCase(),
                            customerPhone: customer_phone.trim(),
                            stlFileId: c.stlFileId,
                            stlFileUrl: c.stlFileUrl,
                            originalFileName: c.originalFileName,
                            fileSize: c.fileSize,
                            dimensions: c.dimensions,
                            material: c.material,
                            infill: c.infill,
                            layerHeight: c.layerHeight,
                            printQuality: c.printQuality,
                            estimatedWeight: c.estimatedWeight,
                            estimatedPrintTimeMinutes: c.estimatedPrintTimeMinutes,
                            slicerEngine: c.slicerEngine,
                            ratePerGram: c.ratePerGram,
                            quantity: c.quantity,
                            printingSubtotal: c.printingSubtotal,
                            shippingCharge: allocatedShipping,
                            finalTotal: customFinalTotal,
                            paymentStatus,
                            orderStatus: 'Pending',
                            internalCostEstimate: c.internalCostEstimate
                        });
                    }
                    catch (mongoCustomErr) {
                        console.warn('[Custom3D] Mongo CustomPrintingOrder sync warning:', mongoCustomErr.message);
                    }
                }
            }
        }
        // Mirror main order to MongoDB Atlas Order collection
        if ((0, database_js_2.isMongoConnected)()) {
            try {
                const mongoPaymentStatus = paymentStatus === 'Paid' ? 'completed' : paymentStatus === 'Failed' ? 'failed' : 'pending';
                await Order_js_1.Order.create({
                    id: orderId,
                    order_number: orderNumber,
                    customer_id: userId || undefined,
                    customer_name: customer_name.trim(),
                    customer_email: customer_email.trim().toLowerCase(),
                    customer_phone: customer_phone.trim(),
                    items: validatedItems.map((i) => ({
                        product_id: i.product_id || undefined,
                        item_type: i.item_type || 'product',
                        custom_order_id: i.custom_order_id || undefined,
                        variant_id: i.variant_id || undefined,
                        variant_type: i.variant_type || undefined,
                        project_slug: i.project_slug || undefined,
                        fulfillment_type: i.fulfillment_type || 'physical',
                        custom_config: i.custom_config || undefined,
                        name: i.product_name,
                        sku: i.product_sku,
                        price: i.unit_price,
                        quantity: i.quantity,
                        total: i.total_price,
                        image_url: i.product_image || ''
                    })),
                    pricing: {
                        subtotal,
                        discount_amount: discountAmount,
                        coupon_code: appliedCoupon ? appliedCoupon.code : undefined,
                        shipping_fee: shippingFee,
                        gst_amount: 0,
                        total_amount: totalAmount
                    },
                    payment_method,
                    payment_status: mongoPaymentStatus,
                    order_status: payment_method === 'cod' || payment_method === 'upi_qr' ? 'processing' : 'pending',
                    shipping_address: {
                        full_name: effectiveShippingAddress.full_name || customer_name.trim(),
                        phone: effectiveShippingAddress.phone || customer_phone.trim(),
                        address_line1: effectiveShippingAddress.address_line1 || '',
                        address_line2: effectiveShippingAddress.address_line2 || '',
                        landmark: effectiveShippingAddress.landmark || '',
                        city: effectiveShippingAddress.city || '',
                        state: effectiveShippingAddress.state || '',
                        postal_code: effectiveShippingAddress.postal_code || ''
                    }
                });
            }
            catch (mongoOrderErr) {
                console.warn('[Orders] MongoDB order mirror warning:', mongoOrderErr.message);
            }
        }
        // If Cash On Delivery or UPI QR, decrement stock, clear cart & dispatch notifications
        let notificationResult = null;
        if (payment_method === 'cod' || payment_method === 'upi_qr') {
            for (const item of validatedItems) {
                if (item.product_id) {
                    database_js_1.db.prepare('UPDATE products SET stock_quantity = stock_quantity - ?, updated_at = datetime(\'now\') WHERE id = ?').run(item.quantity, item.product_id);
                }
                if (item.item_type === 'project_variant' && item.variant_id && item.fulfillment_type === 'physical') {
                    database_js_1.db.prepare(`UPDATE project_variants SET stock_quantity = MAX(0, stock_quantity - ?), updated_at = datetime('now') WHERE variant_id = ?`).run(item.quantity, item.variant_id);
                }
            }
            if (appliedCoupon) {
                database_js_1.db.prepare('UPDATE coupons SET times_used = times_used + 1 WHERE id = ?').run(appliedCoupon.id);
            }
            await (0, cart_js_1.clearCartForIdentity)(userId, guestId);
            // Dispatch Owner WhatsApp Notification specifically for any Custom 3D Printing items in this order
            for (const c of validatedCustomItems) {
                try {
                    await (0, notifications_js_1.dispatchCustomPrintOwnerWhatsApp)(c.customOrderId);
                }
                catch { }
            }
            // Record in upi_payments table if UPI QR
            if (payment_method === 'upi_qr') {
                database_js_1.db.prepare(`
          INSERT INTO upi_payments (order_id, order_number, customer_name, customer_phone, customer_email, amount, utr_number, screenshot_url, status)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'Pending Verification')
        `).run(orderId, orderNumber, customer_name.trim(), customer_phone.trim(), customer_email.trim(), totalAmount, utr_number || 'Pending Verification', payment_screenshot || null);
            }
            notificationResult = await (0, notifications_js_1.sendOrderNotifications)({
                orderNumber,
                customerName: customer_name,
                customerEmail: customer_email,
                customerPhone: customer_phone,
                shippingAddress: effectiveShippingAddress,
                items: validatedItems,
                subtotal,
                discountAmount,
                shippingFee,
                totalAmount,
                paymentMethod: payment_method === 'upi_qr' ? 'UPI QR Code' : 'COD (Cash on Delivery)',
                paymentStatus,
                orderStatus,
                createdAt: new Date().toISOString(),
                utrNumber: utr_number || null
            }, orderId);
        }
        res.status(201).json({
            message: 'Order created successfully.',
            order: {
                id: orderId,
                order_number: orderNumber,
                total_amount: totalAmount,
                payment_method,
                payment_status: paymentStatus,
                order_status: orderStatus,
                subtotal: subtotal,
                shipping_fee: shippingFee,
                discount_amount: discountAmount,
                is_digital_only: isDigitalOnlyOrder
            },
            notifications: notificationResult
        });
    }
    catch (error) {
        console.error('Order creation error:', error);
        res.status(500).json({ error: 'Failed to process order. Please try again.' });
    }
});
// Create Razorpay server order
exports.ordersRouter.post('/create-razorpay-order', auth_js_1.optionalToken, async (req, res) => {
    try {
        const { order_id } = req.body;
        const order = database_js_1.db.prepare('SELECT * FROM orders WHERE id = ?').get(order_id);
        if (!order) {
            res.status(404).json({ error: 'Order not found.' });
            return;
        }
        const amountInPaise = Math.round(order.total_amount * 100);
        // If Razorpay keys are configured, use official API
        if (config_js_1.config.razorpayKeyId && config_js_1.config.razorpayKeySecret) {
            const basicAuth = Buffer.from(`${config_js_1.config.razorpayKeyId}:${config_js_1.config.razorpayKeySecret}`).toString('base64');
            const response = await fetch('https://api.razorpay.com/v1/orders', {
                method: 'POST',
                headers: {
                    'Authorization': `Basic ${basicAuth}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    amount: amountInPaise,
                    currency: 'INR',
                    receipt: order.order_number,
                    payment_capture: 1
                })
            });
            if (!response.ok) {
                const err = (await response.json());
                res.status(400).json({ error: err.error?.description || 'Razorpay order creation failed.' });
                return;
            }
            const razorpayOrder = (await response.json());
            database_js_1.db.prepare('UPDATE orders SET razorpay_order_id = ? WHERE id = ?').run(razorpayOrder.id, order.id);
            res.json({
                key: config_js_1.config.razorpayKeyId,
                razorpay_order_id: razorpayOrder.id,
                amount: amountInPaise,
                currency: 'INR',
                order_number: order.order_number,
                is_mock: false
            });
        }
        else {
            // Test sandbox mode when live credentials are not yet added
            const mockRazorpayId = `order_mock_${Date.now()}`;
            database_js_1.db.prepare('UPDATE orders SET razorpay_order_id = ? WHERE id = ?').run(mockRazorpayId, order.id);
            res.json({
                key: 'rzp_test_vktech_sandbox',
                razorpay_order_id: mockRazorpayId,
                amount: amountInPaise,
                currency: 'INR',
                order_number: order.order_number,
                is_mock: true,
                message: 'Razorpay keys not yet configured in .env. Test simulation mode enabled.'
            });
        }
    }
    catch (error) {
        res.status(500).json({ error: 'Failed to initialize payment.' });
    }
});
// Verify Payment and finalize order
exports.ordersRouter.post('/verify-payment', auth_js_1.optionalToken, async (req, res) => {
    try {
        const { order_id, razorpay_order_id, razorpay_payment_id, razorpay_signature, is_mock } = req.body;
        const order = database_js_1.db.prepare('SELECT * FROM orders WHERE id = ?').get(order_id);
        if (!order) {
            res.status(404).json({ error: 'Order not found.' });
            return;
        }
        if (order.payment_status === 'Paid') {
            res.json({ message: 'Order is already marked as paid.', order_number: order.order_number });
            return;
        }
        // Verify signature using unified PaymentService
        if (!is_mock) {
            const isValid = paymentService_js_1.PaymentService.verifyRazorpaySignature(razorpay_order_id, razorpay_payment_id, razorpay_signature);
            if (!isValid) {
                res.status(400).json({ error: 'Payment signature verification failed. Transaction was not verified.' });
                return;
            }
        }
        // Update order status to Paid and Confirmed
        database_js_1.db.prepare(`
      UPDATE orders SET
        payment_status = 'Paid',
        order_status = 'Confirmed',
        razorpay_order_id = ?,
        razorpay_payment_id = ?,
        updated_at = datetime('now')
      WHERE id = ?
    `).run(razorpay_order_id || 'mock_order', razorpay_payment_id || `pay_${Date.now()}`, order.id);
        // Record payment
        database_js_1.db.prepare(`
      INSERT INTO payments (order_id, payment_method, transaction_id, razorpay_order_id, razorpay_payment_id, razorpay_signature, amount, status)
      VALUES (?, 'razorpay', ?, ?, ?, ?, ?, 'success')
    `).run(order.id, razorpay_payment_id || `pay_${Date.now()}`, razorpay_order_id || null, razorpay_payment_id || null, razorpay_signature || null, order.total_amount);
        // Update linked custom 3D printing orders & clear cart after verified payment
        try {
            database_js_1.db.prepare(`
        UPDATE custom_printing_orders
        SET payment_status = 'Paid', updated_at = datetime('now')
        WHERE linked_order_id = ?
      `).run(order.id);
            if ((0, database_js_2.isMongoConnected)()) {
                await CustomPrintingOrder_js_1.CustomPrintingOrder.updateMany({ linkedOrderId: order.id }, { $set: { paymentStatus: 'Paid' } });
                await Order_js_1.Order.findOneAndUpdate({ id: order.id }, { $set: { payment_status: 'completed', order_status: 'processing' } });
            }
            const guestHdr = (req.headers['x-guest-id'] || '').trim() || null;
            await (0, cart_js_1.clearCartForIdentity)(order.user_id ? Number(order.user_id) : null, guestHdr);
            const linkedCustoms = database_js_1.db
                .prepare('SELECT order_id FROM custom_printing_orders WHERE linked_order_id = ?')
                .all(order.id);
            for (const lc of linkedCustoms) {
                try {
                    await (0, notifications_js_1.dispatchCustomPrintOwnerWhatsApp)(lc.order_id);
                }
                catch { }
            }
        }
        catch { }
        // Decrement stock for confirmed order & unlock paid digital project downloads
        const orderItems = database_js_1.db.prepare('SELECT product_id, variant_id, item_type, quantity FROM order_items WHERE order_id = ?').all(order.id);
        for (const item of orderItems) {
            if (item.product_id) {
                database_js_1.db.prepare('UPDATE products SET stock_quantity = stock_quantity - ?, updated_at = datetime(\'now\') WHERE id = ?').run(item.quantity, item.product_id);
            }
            if (item.item_type === 'project_variant' && item.variant_id) {
                database_js_1.db.prepare(`UPDATE project_variants SET stock_quantity = MAX(0, stock_quantity - ?), updated_at = datetime('now') WHERE variant_id = ? AND fulfillment_type = 'physical'`).run(item.quantity, item.variant_id);
            }
        }
        const unlockedDownloads = await (0, digitalDownloads_js_1.unlockDigitalDownloadsForOrder)(order.id).catch(() => 0);
        // Fetch full order details to send notifications
        const items = database_js_1.db.prepare('SELECT * FROM order_items WHERE order_id = ?').all(order.id);
        const notificationResult = await (0, notifications_js_1.sendOrderNotifications)({
            orderNumber: order.order_number,
            customerName: order.customer_name,
            customerEmail: order.customer_email,
            customerPhone: order.customer_phone,
            shippingAddress: JSON.parse(order.shipping_address_json),
            items: items.map(i => ({
                product_name: i.product_name,
                product_sku: i.product_sku,
                unit_price: i.unit_price,
                quantity: i.quantity,
                total_price: i.total_price
            })),
            subtotal: order.subtotal,
            discountAmount: order.discount_amount,
            shippingFee: order.shipping_fee,
            totalAmount: order.total_amount,
            paymentMethod: 'Razorpay UPI/Cards/Netbanking',
            paymentStatus: 'Paid',
            orderStatus: 'Confirmed',
            createdAt: order.created_at
        }, order.id);
        res.json({
            message: 'Payment verified and order confirmed!',
            order_number: order.order_number,
            unlocked_downloads: unlockedDownloads,
            notifications: notificationResult
        });
    }
    catch (error) {
        console.error('Payment verification error:', error);
        res.status(500).json({ error: 'Payment verification failed.' });
    }
});
// Customer: Get my orders
exports.ordersRouter.get('/my-orders', auth_js_1.authenticateToken, (req, res) => {
    try {
        const orders = database_js_1.db.prepare(`
      SELECT o.*,
        (SELECT COUNT(*) FROM order_items oi WHERE oi.order_id = o.id) as total_items
      FROM orders o
      WHERE o.user_id = ?
      ORDER BY o.id DESC
    `).all(req.user.id);
        const formattedOrders = orders.map((ord) => ({
            ...ord,
            shipping_address: JSON.parse(ord.shipping_address_json)
        }));
        res.json({ orders: formattedOrders });
    }
    catch (error) {
        res.status(500).json({ error: 'Failed to fetch customer orders.' });
    }
});
// Lookup order by Order Number and Phone/Email (for guest order tracking or customer)
exports.ordersRouter.get('/track/:orderNumber', (req, res) => {
    try {
        const { email } = req.query;
        const orderNumber = req.params.orderNumber.trim();
        let sql = 'SELECT * FROM orders WHERE order_number = ?';
        let params = [orderNumber];
        if (email) {
            sql += ' AND customer_email = ?';
            params.push(email.trim().toLowerCase());
        }
        const order = database_js_1.db.prepare(sql).get(...params);
        if (!order) {
            res.status(404).json({ error: 'Order not found. Please verify your order number and email address.' });
            return;
        }
        const items = database_js_1.db.prepare('SELECT * FROM order_items WHERE order_id = ?').all(order.id);
        res.json({
            order: {
                ...order,
                shipping_address: JSON.parse(order.shipping_address_json),
                items
            }
        });
    }
    catch (error) {
        res.status(500).json({ error: 'Failed to track order.' });
    }
});
// Admin: Get multi-channel notification status & delivery history for an order
exports.ordersRouter.get('/admin/:id/notifications', auth_js_1.authenticateToken, auth_js_1.requireAdmin, async (req, res) => {
    try {
        const orderId = Number(req.params.id);
        const order = await (0, notifications_js_1.resolveOrderData)(orderId);
        if (!order) {
            res.status(404).json({ error: 'Order not found.' });
            return;
        }
        const sqliteOrder = database_js_1.db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId);
        const logs = database_js_1.db.prepare('SELECT * FROM notification_logs WHERE order_id = ? ORDER BY id DESC').all(orderId);
        const ownerWhatsAppLink = (0, notifications_js_1.generateOwnerWhatsAppLink)(order);
        const customerWhatsAppLink = (0, notifications_js_1.generateCustomerWhatsAppLink)(order);
        res.json({
            orderId,
            orderNumber: order.orderNumber,
            channels: {
                ownerEmail: {
                    recipient: 'karthik.suroju@gmail.com',
                    status: sqliteOrder?.owner_email_status || 'PENDING',
                },
                ownerWhatsApp: {
                    recipient: '+91 8555997052',
                    status: sqliteOrder?.owner_whatsapp_status || 'PENDING',
                    directLink: ownerWhatsAppLink,
                },
                customerEmail: {
                    recipient: order.customerEmail,
                    status: sqliteOrder?.customer_email_status || 'PENDING',
                },
                customerWhatsApp: {
                    recipient: order.customerPhone,
                    status: sqliteOrder?.customer_whatsapp_status || 'PENDING',
                    directLink: customerWhatsAppLink,
                },
            },
            notificationSentAt: sqliteOrder?.notification_sent_at || null,
            notificationError: sqliteOrder?.notification_error || null,
            retryCount: sqliteOrder?.retry_count || 0,
            whatsappMessageId: sqliteOrder?.whatsapp_message_id || null,
            logs,
        });
    }
    catch (error) {
        res.status(500).json({ error: 'Failed to fetch notification details: ' + error.message });
    }
});
// Admin: Retry failed notifications (individual channel or all failed)
exports.ordersRouter.post('/admin/:id/retry-notification', auth_js_1.authenticateToken, auth_js_1.requireAdmin, async (req, res) => {
    try {
        const orderId = Number(req.params.id);
        const { channel, log_id } = req.body || {};
        if (log_id) {
            const result = await (0, notifications_js_1.retryNotification)(Number(log_id));
            return res.json(result);
        }
        // Determine target channels
        let forceChannels = [];
        if (channel && channel !== 'all') {
            forceChannels = [channel];
        }
        // Increment retry count
        try {
            database_js_1.db.prepare('UPDATE orders SET retry_count = COALESCE(retry_count, 0) + 1 WHERE id = ?').run(orderId);
        }
        catch { }
        const dispatch = await (0, notifications_js_1.dispatchOrderNotifications)(orderId, { forceChannels });
        res.json({
            success: true,
            message: 'Notification retry triggered successfully.',
            dispatch,
        });
    }
    catch (error) {
        res.status(500).json({ error: 'Failed to retry notification: ' + error.message });
    }
});
// Get single order details with ownership verification
exports.ordersRouter.get('/:id', auth_js_1.optionalToken, (req, res) => {
    try {
        const orderId = req.params.id;
        const order = database_js_1.db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId);
        if (!order) {
            res.status(404).json({ error: 'Order not found.' });
            return;
        }
        // Security check: Customer can only view their own order, unless admin
        if (order.user_id) {
            if (!req.user || (req.user.role !== 'admin' && req.user.id !== order.user_id)) {
                res.status(403).json({ error: 'You are not authorized to view this order.' });
                return;
            }
        }
        const items = database_js_1.db.prepare('SELECT * FROM order_items WHERE order_id = ?').all(order.id);
        res.json({
            order: {
                ...order,
                shipping_address: JSON.parse(order.shipping_address_json),
                items
            }
        });
    }
    catch (error) {
        res.status(500).json({ error: 'Failed to fetch order details.' });
    }
});
// Admin: Get all orders with filtering and search
exports.ordersRouter.get('/admin/all', auth_js_1.authenticateToken, auth_js_1.requireAdmin, (req, res) => {
    try {
        const { status, payment_status, search, page = 1, limit = 50 } = req.query;
        let conditions = ['1=1'];
        let params = [];
        if (status && status !== 'all') {
            conditions.push('o.order_status = ?');
            params.push(status);
        }
        if (payment_status && payment_status !== 'all') {
            conditions.push('o.payment_status = ?');
            params.push(payment_status);
        }
        if (search && typeof search === 'string') {
            conditions.push('(o.order_number LIKE ? OR o.customer_name LIKE ? OR o.customer_email LIKE ? OR o.customer_phone LIKE ?)');
            const s = `%${search.trim()}%`;
            params.push(s, s, s, s);
        }
        const whereClause = conditions.join(' AND ');
        const countSql = `SELECT COUNT(*) as total FROM orders o WHERE ${whereClause}`;
        const countRow = database_js_1.db.prepare(countSql).get(...params);
        const offset = (Number(page) - 1) * Number(limit);
        const sql = `
      SELECT o.*,
        (SELECT COUNT(*) FROM order_items oi WHERE oi.order_id = o.id) as item_count
      FROM orders o
      WHERE ${whereClause}
      ORDER BY o.id DESC
      LIMIT ? OFFSET ?
    `;
        const orders = database_js_1.db.prepare(sql).all(...params, Number(limit), offset);
        const formattedOrders = orders.map((ord) => ({
            ...ord,
            shipping_address: JSON.parse(ord.shipping_address_json)
        }));
        res.json({
            orders: formattedOrders,
            total: countRow.total,
            page: Number(page),
            totalPages: Math.ceil(countRow.total / Number(limit))
        });
    }
    catch (error) {
        res.status(500).json({ error: 'Failed to fetch admin orders.' });
    }
});
// Admin: Update order status & tracking
const handleOrderStatusUpdate = async (req, res) => {
    try {
        const { order_status, payment_status, tracking_number, courier_name, tracking_url, notes } = req.body;
        const orderId = req.params.id;
        const existingOrder = database_js_1.db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId);
        if (!existingOrder) {
            res.status(404).json({ error: 'Order not found.' });
            return;
        }
        // Auto-restore inventory stock if order is cancelled or refunded
        const oldStatus = existingOrder.order_status;
        const isNewCancelOrRefund = (order_status === 'Cancelled' || order_status === 'Refunded');
        const wasAlreadyCancelOrRefund = (oldStatus === 'Cancelled' || oldStatus === 'Refunded');
        if (isNewCancelOrRefund && !wasAlreadyCancelOrRefund) {
            try {
                const items = database_js_1.db.prepare('SELECT product_id, quantity FROM order_items WHERE order_id = ?').all(orderId);
                for (const item of items) {
                    if (item.product_id) {
                        database_js_1.db.prepare('UPDATE products SET stock_quantity = stock_quantity + ?, updated_at = datetime(\'now\') WHERE id = ?').run(item.quantity, item.product_id);
                    }
                }
            }
            catch (stockErr) {
                console.warn('Failed to restore stock on cancellation:', stockErr);
            }
        }
        // Use safe parameter fallback to null to prevent undefined binding errors in node:sqlite
        database_js_1.db.prepare(`
      UPDATE orders SET
        order_status = COALESCE(?, order_status),
        payment_status = COALESCE(?, payment_status),
        tracking_number = COALESCE(?, tracking_number),
        courier_name = COALESCE(?, courier_name),
        tracking_url = COALESCE(?, tracking_url),
        notes = COALESCE(?, notes),
        updated_at = datetime('now')
      WHERE id = ?
    `).run(order_status !== undefined ? order_status : null, payment_status !== undefined ? payment_status : null, tracking_number !== undefined ? tracking_number : null, courier_name !== undefined ? courier_name : null, tracking_url !== undefined ? tracking_url : null, notes !== undefined ? notes : null, orderId);
        // Record audit log
        database_js_1.db.prepare(`
      INSERT INTO admin_audit_logs (admin_email, action, target_type, target_id, details)
      VALUES (?, 'update_order_status', 'order', ?, ?)
    `).run(req.user?.email || config_js_1.config.adminEmail, String(orderId), `Updated status to '${order_status || existingOrder.order_status}', payment '${payment_status || existingOrder.payment_status}'`);
        // Send customer notification if status changed to Shipped or Delivered
        if (order_status && order_status !== existingOrder.order_status) {
            (0, notifications_js_1.sendOrderStatusUpdate)(Number(orderId), order_status, tracking_number || existingOrder.tracking_number).catch(() => { });
        }
        // Sync Digital Download access when admin marks order Paid or revokes on Cancel/Refund
        if (payment_status === 'Paid' && !isNewCancelOrRefund) {
            await (0, digitalDownloads_js_1.unlockDigitalDownloadsForOrder)(Number(orderId)).catch(() => 0);
        }
        if (isNewCancelOrRefund || payment_status === 'Refunded') {
            await (0, digitalDownloads_js_1.revokeDigitalDownloadsForOrder)(Number(orderId)).catch(() => { });
        }
        res.json({ message: 'Order status updated successfully.' });
    }
    catch (error) {
        console.error('Failed to update order status:', error);
        res.status(500).json({ error: error.message || 'Failed to update order status.' });
    }
};
// Get Tax Invoice for Order
exports.ordersRouter.get('/:id/invoice', auth_js_1.optionalToken, (req, res) => {
    try {
        const orderId = req.params.id;
        const order = database_js_1.db.prepare('SELECT * FROM orders WHERE id = ? OR order_number = ?').get(orderId, orderId);
        if (!order) {
            res.status(404).json({ error: 'Order not found.' });
            return;
        }
        // Customer isolation check: if not admin, ensure order belongs to requesting user
        const isAdmin = req.user?.role && ['admin', 'SUPER_ADMIN', 'PRODUCT_MANAGER', 'ORDER_MANAGER', 'INVENTORY_MANAGER'].includes(req.user.role);
        if (!isAdmin && req.user && order.user_id && Number(order.user_id) !== Number(req.user.id)) {
            res.status(403).json({ error: 'Unauthorized to view this invoice.' });
            return;
        }
        const items = database_js_1.db.prepare(`
      SELECT oi.*, p.sku, p.hsn_code 
      FROM order_items oi
      LEFT JOIN products p ON oi.product_id = p.id
      WHERE oi.order_id = ?
    `).all(order.id);
        let shippingAddress = null;
        try {
            shippingAddress = JSON.parse(order.shipping_address_json);
        }
        catch { }
        const invoiceNumber = `INV-VK-${String(order.id).padStart(6, '0')}`;
        const invoiceDate = order.created_at;
        // Calculation for Indian GST (9% CGST + 9% SGST for Intra-state AP, or 18% IGST for Inter-state)
        const isAndhraPradesh = (shippingAddress?.state || '').toLowerCase().includes('andhra');
        const taxableAmount = order.subtotal - (order.discount_amount || 0);
        const cgstRate = isAndhraPradesh ? 9 : 0;
        const sgstRate = isAndhraPradesh ? 9 : 0;
        const igstRate = isAndhraPradesh ? 0 : 18;
        const cgstAmount = isAndhraPradesh ? Math.round((taxableAmount * 0.09) * 100) / 100 : 0;
        const sgstAmount = isAndhraPradesh ? Math.round((taxableAmount * 0.09) * 100) / 100 : 0;
        const igstAmount = !isAndhraPradesh ? Math.round((taxableAmount * 0.18) * 100) / 100 : 0;
        res.json({
            invoice: {
                invoice_number: invoiceNumber,
                invoice_date: invoiceDate,
                order_number: order.order_number,
                order_date: order.created_at,
                payment_method: order.payment_method,
                payment_status: order.payment_status,
                tracking_number: order.tracking_number,
                courier_name: order.courier_name,
                seller: {
                    name: 'VK Technology',
                    proprietor: 'S. J. V. Karthik',
                    address: 'Pedamiram, Bhimavaram, West Godavari District, Andhra Pradesh, India - 534204',
                    phone: '+91 8555997052',
                    email: 'orders@vktechnology.shop',
                    website: 'https://vktechnology.shop',
                    gstin: '37AAJFK8291M1ZX',
                    state: 'Andhra Pradesh',
                    state_code: '37'
                },
                buyer: {
                    name: order.customer_name,
                    email: order.customer_email,
                    phone: order.customer_phone,
                    shipping_address: shippingAddress
                },
                items: items.map(item => ({
                    id: item.id,
                    product_name: item.product_name,
                    sku: item.sku || item.product_sku || 'VK-GEN',
                    hsn_code: item.hsn_code || '85423100',
                    quantity: item.quantity,
                    unit_price: item.unit_price,
                    total_price: item.total_price
                })),
                pricing: {
                    subtotal: order.subtotal,
                    discount_amount: order.discount_amount || 0,
                    shipping_fee: order.shipping_fee || 0,
                    taxable_amount: taxableAmount,
                    cgst_rate: cgstRate,
                    cgst_amount: cgstAmount,
                    sgst_rate: sgstRate,
                    sgst_amount: sgstAmount,
                    igst_rate: igstRate,
                    igst_amount: igstAmount,
                    total_amount: order.total_amount
                }
            }
        });
    }
    catch (error) {
        res.status(500).json({ error: 'Failed to generate tax invoice.' });
    }
});
exports.ordersRouter.patch('/admin/:id/status', auth_js_1.authenticateToken, auth_js_1.requireAdmin, handleOrderStatusUpdate);
exports.ordersRouter.patch('/:id/status', auth_js_1.authenticateToken, auth_js_1.requireAdmin, handleOrderStatusUpdate);
exports.ordersRouter.put('/admin/:id/status', auth_js_1.authenticateToken, auth_js_1.requireAdmin, handleOrderStatusUpdate);
exports.ordersRouter.put('/:id/status', auth_js_1.authenticateToken, auth_js_1.requireAdmin, handleOrderStatusUpdate);
// Admin: Export Orders to CSV
exports.ordersRouter.get('/admin/export/csv', auth_js_1.authenticateToken, auth_js_1.requireAdmin, (req, res) => {
    try {
        const orders = database_js_1.db.prepare(`
      SELECT o.*, 
        (SELECT GROUP_CONCAT(product_name || ' (x' || quantity || ')', '; ') FROM order_items oi WHERE oi.order_id = o.id) as items_summary
      FROM orders o
      ORDER BY o.id DESC
    `).all();
        const headers = [
            'Order Number',
            'Date',
            'Customer Name',
            'Email',
            'Phone',
            'Shipping City',
            'Shipping State',
            'Pincode',
            'Subtotal',
            'Discount',
            'Shipping Fee',
            'Total Amount',
            'Payment Method',
            'Payment Status',
            'Order Status',
            'Tracking Number',
            'Items Purchased'
        ];
        const rows = orders.map(o => {
            const addr = JSON.parse(o.shipping_address_json || '{}');
            return [
                o.order_number,
                o.created_at,
                `"${(o.customer_name || '').replace(/"/g, '""')}"`,
                o.customer_email,
                o.customer_phone,
                `"${(addr.city || '').replace(/"/g, '""')}"`,
                `"${(addr.state || '').replace(/"/g, '""')}"`,
                addr.postal_code || '',
                o.subtotal,
                o.discount_amount,
                o.shipping_fee,
                o.total_amount,
                o.payment_method,
                o.payment_status,
                o.order_status,
                o.tracking_number || '',
                `"${(o.items_summary || '').replace(/"/g, '""')}"`
            ].join(',');
        });
        const csvContent = [headers.join(','), ...rows].join('\n');
        res.setHeader('Content-Type', 'text/csv');
        res.setHeader('Content-Disposition', `attachment; filename=vk_technology_orders_${new Date().toISOString().slice(0, 10)}.csv`);
        res.send(csvContent);
    }
    catch (error) {
        res.status(500).json({ error: 'Failed to export orders to CSV.' });
    }
});
