import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import app from '../src/index.js';
import { db } from '../src/database.js';
import {
  roundCurrency,
  getEffectiveUnitPrice,
  calculateCustomPrintPricing,
  calculateUnifiedOrderBilling
} from '../src/services/billing.js';
import { config } from '../src/config.js';
import { buildCustomPrintOwnerWhatsAppText } from '../src/services/notifications.js';

/** Builds a valid closed Binary STL rectangular prism of (dx × dy × dz) mm with outward normals */
function createBinaryBoxStlBuffer(dx: number, dy: number, dz: number): Buffer {
  const triangles: Array<[[number, number, number], [number, number, number][]]> = [
    // Bottom (z=0), normal -Z
    [[0, 0, -1], [[0, 0, 0], [0, dy, 0], [dx, dy, 0]]],
    [[0, 0, -1], [[0, 0, 0], [dx, dy, 0], [dx, 0, 0]]],
    // Top (z=dz), normal +Z
    [[0, 0, 1], [[0, 0, dz], [dx, 0, dz], [dx, dy, dz]]],
    [[0, 0, 1], [[0, 0, dz], [dx, dy, dz], [0, dy, dz]]],
    // Front (y=0), normal -Y
    [[0, -1, 0], [[0, 0, 0], [dx, 0, 0], [dx, 0, dz]]],
    [[0, -1, 0], [[0, 0, 0], [dx, 0, dz], [0, 0, dz]]],
    // Back (y=dy), normal +Y
    [[0, 1, 0], [[0, dy, 0], [dx, dy, dz], [dx, dy, 0]]],
    [[0, 1, 0], [[0, dy, 0], [0, dy, dz], [0, dy, dz]]],
    // Left (x=0), normal -X
    [[-1, 0, 0], [[0, 0, 0], [0, 0, dz], [0, dy, dz]]],
    [[-1, 0, 0], [[0, 0, 0], [0, dy, dz], [0, dy, 0]]],
    // Right (x=dx), normal +X
    [[1, 0, 0], [[dx, 0, 0], [dx, dy, 0], [dx, dy, dz]]],
    [[1, 0, 0], [[dx, 0, 0], [dx, dy, dz], [dx, 0, dz]]],
  ];

  const buf = Buffer.alloc(84 + triangles.length * 50, 0);
  buf.write('VK Technology Test Binary STL Box', 0, 'ascii');
  buf.writeUInt32LE(triangles.length, 80);

  triangles.forEach(([n, pts], idx) => {
    const off = 84 + idx * 50;
    buf.writeFloatLE(n[0], off);
    buf.writeFloatLE(n[1], off + 4);
    buf.writeFloatLE(n[2], off + 8);
    pts.forEach((p, vi) => {
      buf.writeFloatLE(p[0], off + 12 + vi * 12);
      buf.writeFloatLE(p[1], off + 16 + vi * 12);
      buf.writeFloatLE(p[2], off + 20 + vi * 12);
    });
  });

  return buf;
}

/** Builds a valid closed ASCII STL tetrahedron */
function createAsciiStlBuffer(size: number): Buffer {
  const ascii = `solid tetra
  facet normal 0 0 -1
    outer loop
      vertex 0 0 0
      vertex 0 ${size} 0
      vertex ${size} 0 0
    endloop
  endfacet
  facet normal 0 -1 0
    outer loop
      vertex 0 0 0
      vertex ${size} 0 0
      vertex 0 0 ${size}
    endloop
  endfacet
  facet normal -1 0 0
    outer loop
      vertex 0 0 0
      vertex 0 0 ${size}
      vertex 0 ${size} 0
    endloop
  endfacet
  facet normal 0.577 0.577 0.577
    outer loop
      vertex ${size} 0 0
      vertex 0 ${size} 0
      vertex 0 0 ${size}
    endloop
  endfacet
endsolid tetra
`;
  return Buffer.from(ascii, 'utf8');
}

describe('VK Technology Custom 3D Printing & Cart Billing Fix Suite', () => {
  let adminToken = '';
  let customerToken = '';
  let otherCustomerToken = '';
  let testProduct1: { id: number; regular_price: number; effectivePrice: number };
  let testProduct2: { id: number; regular_price: number; effectivePrice: number };
  let testCouponCode = '';

  beforeAll(async () => {
    // Ensure printing_rate_per_gram starts at 10 before suite runs
    db.prepare(`
      INSERT INTO website_settings (key, value, updated_at)
      VALUES ('printing_rate_per_gram', '10', datetime('now'))
      ON CONFLICT(key) DO UPDATE SET value = '10'
    `).run();

    // Admin login
    const adminRes = await request(app)
      .post('/api/auth/admin-login')
      .send({ email: 'admin@vktechnology.shop', password: 'admin' });
    if (adminRes.status === 200 && adminRes.body.token) {
      adminToken = adminRes.body.token;
    } else {
      const fallbackAdmin = await request(app)
        .post('/api/auth/admin-login')
        .send({ email: 'karthik.suroju@gmail.com', password: 'Admin@VK2026!' });
      adminToken = fallbackAdmin.body.token || '';
    }

    // Two distinct customer accounts for auth isolation tests
    const cust1 = await request(app).post('/api/auth/register').send({
      full_name: 'STL Customer One',
      email: `stl_c1_${Date.now()}@example.com`,
      password: 'Password123!',
      phone: '+91 9876500001'
    });
    customerToken = cust1.body.token || '';

    const cust2 = await request(app).post('/api/auth/register').send({
      full_name: 'STL Customer Two',
      email: `stl_c2_${Date.now()}@example.com`,
      password: 'Password123!',
      phone: '+91 9876500002'
    });
    otherCustomerToken = cust2.body.token || '';

    // Create two reliable active products directly for deterministic cart math
    const cat = db.prepare('SELECT id FROM categories LIMIT 1').get() as { id: number };
    const categoryId = cat?.id || 1;
    const p1Res = await request(app)
      .post('/api/products')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Precision Cart Test Board A',
        sku: `VK-CART-A-${Date.now()}`,
        category_id: categoryId,
        description: 'Cart billing test board A',
        regular_price: 450,
        discounted_price: 399,
        stock_quantity: 25,
        is_active: 1
      });
    const p2Res = await request(app)
      .post('/api/products')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Precision Cart Test Sensor B',
        sku: `VK-CART-B-${Date.now()}`,
        category_id: categoryId,
        description: 'Cart billing test sensor B',
        regular_price: 199.5,
        stock_quantity: 20,
        is_active: 1
      });

    testProduct1 = {
      id: p1Res.body.productId,
      regular_price: 450,
      effectivePrice: getEffectiveUnitPrice(450, 399)
    };
    testProduct2 = {
      id: p2Res.body.productId,
      regular_price: 199.5,
      effectivePrice: getEffectiveUnitPrice(199.5, null)
    };

    // Create a coupon with min_order_value = 500 to verify min_order threshold behavior
    testCouponCode = `MIN500_${Date.now().toString().slice(-4)}`;
    db.prepare(`
      INSERT INTO coupons (code, description, discount_type, discount_value, min_order_value, is_active)
      VALUES (?, '₹100 off above ₹500', 'fixed', 100, 500, 1)
    `).run(testCouponCode);
  });

  afterAll(() => {
    // Restore default ₹10/g cleanly so DB isn't altered after test run
    db.prepare(`
      INSERT INTO website_settings (key, value, updated_at)
      VALUES ('printing_rate_per_gram', '10', datetime('now'))
      ON CONFLICT(key) DO UPDATE SET value = '10'
    `).run();
  });

  it('Enforces exact ₹10/gram pricing matrix & ₹0 minimum order rule', () => {
    expect(calculateCustomPrintPricing(5, 1, 10).printingSubtotal).toBe(50);
    expect(calculateCustomPrintPricing(10, 1, 10).printingSubtotal).toBe(100);
    expect(calculateCustomPrintPricing(25, 2, 10).printingSubtotal).toBe(500);
    expect(calculateCustomPrintPricing(50, 2, 10).printingSubtotal).toBe(1000);
    expect(calculateCustomPrintPricing(100, 3, 10).printingSubtotal).toBe(3000);
    expect(calculateCustomPrintPricing(0.5, 1, 10).printingSubtotal).toBe(5);
    expect(calculateCustomPrintPricing(25, 2, 10).minimumOrderCharge).toBe(0);

    // Shipping stays strictly separate
    const billLow = calculateUnifiedOrderBilling({
      productItemSubtotals: [],
      customPrintSubtotals: [500],
      paymentMethod: 'upi_qr'
    });
    expect(billLow.subtotal).toBe(500);
    expect(billLow.baseShipping).toBe(60);
    expect(billLow.totalAmount).toBe(560);

    const billFreeShip = calculateUnifiedOrderBilling({
      productItemSubtotals: [],
      customPrintSubtotals: [1000],
      paymentMethod: 'upi_qr'
    });
    expect(billFreeShip.subtotal).toBe(1000);
    expect(billFreeShip.baseShipping).toBe(0);
    expect(billFreeShip.totalAmount).toBe(1000);
  });

  it('Handles getEffectiveUnitPrice safely without treating discounted_price=0 or >=regular as a free sale price', () => {
    expect(getEffectiveUnitPrice(450, 0)).toBe(450);
    expect(getEffectiveUnitPrice(450, null)).toBe(450);
    expect(getEffectiveUnitPrice(450, '')).toBe(450);
    expect(getEffectiveUnitPrice(450, 500)).toBe(450);
    expect(getEffectiveUnitPrice(450, 399)).toBe(399);
    expect(roundCurrency(19.995)).toBe(20);
  });

  it('Completes all 10 shopping cart billing, deduplication, persistence, coupon threshold & checkout integrity tests', async () => {
    const guestId = `guest_cart_test_${Date.now()}`;

    // 1. Add one product
    const r1 = await request(app)
      .post('/api/cart/items')
      .set('x-guest-id', guestId)
      .send({ product_id: testProduct1.id, quantity: 1 });
    expect(r1.status).toBe(200);
    expect(r1.body.items).toHaveLength(1);
    expect(r1.body.subtotal).toBe(399);

    // 2. Add second product
    const r2 = await request(app)
      .post('/api/cart/items')
      .set('x-guest-id', guestId)
      .send({ product_id: testProduct2.id, quantity: 1 });
    expect(r2.status).toBe(200);
    expect(r2.body.items).toHaveLength(2);
    expect(r2.body.subtotal).toBe(598.5);

    // 3. Add same first product twice -> deduplicates cleanly (still 2 items, qty = 2 for product1)
    const r3 = await request(app)
      .post('/api/cart/items')
      .set('x-guest-id', guestId)
      .send({ product_id: testProduct1.id, quantity: 1 });
    expect(r3.status).toBe(200);
    expect(r3.body.items).toHaveLength(2);
    const p1AfterDouble = r3.body.items.find((i: any) => i.product_id === testProduct1.id);
    expect(p1AfterDouble.quantity).toBe(2);
    expect(r3.body.subtotal).toBe(997.5);

    // 4. Increase quantity via PUT
    const r4 = await request(app)
      .put(`/api/cart/items/${testProduct1.id}`)
      .set('x-guest-id', guestId)
      .send({ quantity: 3 });
    expect(r4.status).toBe(200);
    expect(r4.body.subtotal).toBe(1396.5);

    // 5. Decrease quantity via PUT -> coupon threshold check
    const r5 = await request(app)
      .put(`/api/cart/items/${testProduct1.id}`)
      .set('x-guest-id', guestId)
      .send({ quantity: 1 });
    expect(r5.status).toBe(200);
    expect(r5.body.subtotal).toBe(598.5);

    // Validate coupon at 598.5 >= 500
    const couponOk = await request(app)
      .post('/api/coupons/validate')
      .send({ code: testCouponCode, subtotal: r5.body.subtotal });
    expect(couponOk.status).toBe(200);
    expect(couponOk.body.coupon.min_order_value).toBe(500);
    expect(couponOk.body.coupon.discount_amount).toBe(100);

    // 6. Remove ONLY one product -> subtotal drops accurately to product2 (199.5 < 500 min_order)
    const r6 = await request(app)
      .delete(`/api/cart/items/${testProduct1.id}`)
      .set('x-guest-id', guestId);
    expect(r6.status).toBe(200);
    expect(r6.body.items).toHaveLength(1);
    expect(r6.body.items[0].product_id).toBe(testProduct2.id);
    expect(r6.body.subtotal).toBe(199.5);

    // 8. Simulate page refresh (GET /api/cart)
    const refreshRes = await request(app).get('/api/cart').set('x-guest-id', guestId);
    expect(refreshRes.status).toBe(200);
    expect(refreshRes.body.items).toHaveLength(1);
    expect(refreshRes.body.subtotal).toBe(199.5);

    // 9 & 10. Checkout with spoofed client price/coupon below min_order -> server enforces real price & rejects below-min coupon
    const orderRes = await request(app)
      .post('/api/orders')
      .set('x-guest-id', guestId)
      .send({
        customer_name: 'Cart Verifier',
        customer_email: 'verifier@example.com',
        customer_phone: '+91 9876543210',
        shipping_address: {
          full_name: 'Cart Verifier',
          phone: '+91 9876543210',
          address_line1: '123 Test Rd',
          city: 'Bhimavaram',
          state: 'Andhra Pradesh',
          postal_code: '534204'
        },
        items: [{ product_id: testProduct2.id, quantity: 1, price: 1 }], // spoofed price ignored!
        coupon_code: testCouponCode, // subtotal 199.5 < 500 min_order, so discount must be 0
        payment_method: 'upi_qr'
      });
    expect(orderRes.status).toBe(201);
    expect(orderRes.body.order.subtotal).toBe(199.5);
    expect(orderRes.body.order.discount_amount).toBe(0);
    expect(orderRes.body.order.shipping_fee).toBe(60);
    expect(orderRes.body.order.total_amount).toBe(259.5);

    // 7. Clear cart empties completely
    const clearRes = await request(app).delete('/api/cart/clear').set('x-guest-id', guestId);
    expect(clearRes.status).toBe(200);
    expect(clearRes.body.items).toHaveLength(0);
    expect(clearRes.body.subtotal).toBe(0);
  });

  it('Rejects invalid or non-STL uploads and enforces STL access security', async () => {
    // Reject non-.stl file extension
    const imgReject = await request(app)
      .post('/api/custom-3d-printing/upload-stl')
      .set('Authorization', `Bearer ${customerToken}`)
      .attach('stlFile', Buffer.from('not an stl'), 'photo.png');
    expect(imgReject.status).toBe(400);

    // Reject disguised PNG bytes renamed to .stl
    const fakeStlReject = await request(app)
      .post('/api/custom-3d-printing/upload-stl')
      .set('Authorization', `Bearer ${customerToken}`)
      .attach('stlFile', Buffer.from('\x89PNG\r\n\x1a\n00000000'), 'malicious.stl');
    expect(fakeStlReject.status).toBe(400);

    // Accept ASCII STL upload & verify file protection
    const asciiStl = createAsciiStlBuffer(15);
    const okAscii = await request(app)
      .post('/api/custom-3d-printing/upload-stl')
      .set('Authorization', `Bearer ${customerToken}`)
      .field('material', 'PLA')
      .field('infill', '20')
      .field('layerHeight', '0.20')
      .field('printQuality', 'Standard')
      .field('quantity', '1')
      .attach('stlFile', asciiStl, 'bracket.stl');

    expect(okAscii.status).toBe(201);
    expect(okAscii.body.format).toBe('ascii');
    expect(okAscii.body.dimensions.xMm).toBe(15);
    expect(okAscii.body.quotation.material).toBe('PLA');
    expect(okAscii.body.quotation.ratePerGram).toBe(10);

    const fId = okAscii.body.fileId;

    // Unauthenticated STL file access -> 401
    const anonDownload = await request(app).get(`/api/custom-3d-printing/files/${fId}`);
    expect(anonDownload.status).toBe(401);

    // Another customer downloading first customer's STL -> 403
    const otherCustDownload = await request(app)
      .get(`/api/custom-3d-printing/files/${fId}`)
      .set('Authorization', `Bearer ${otherCustomerToken}`);
    expect(otherCustDownload.status).toBe(403);

    // Uploader customer downloading own STL -> 200
    const ownerDownload = await request(app)
      .get(`/api/custom-3d-printing/files/${fId}`)
      .set('Authorization', `Bearer ${customerToken}`);
    expect(ownerDownload.status).toBe(200);
  });

  it('Slices uploaded Binary STL with real settings sensitivity, integrates cart + checkout without double-counting, and enforces Admin controls', async () => {
    // Upload 20×20×20mm Binary STL cube
    const boxBuffer = createBinaryBoxStlBuffer(20, 20, 20);
    const upRes = await request(app)
      .post('/api/custom-3d-printing/upload-stl')
      .set('Authorization', `Bearer ${customerToken}`)
      .field('infill', '10')
      .field('layerHeight', '0.28')
      .field('printQuality', 'Draft')
      .field('quantity', '1')
      .attach('stlFile', boxBuffer, 'enclosure_cube.stl');

    expect(upRes.status).toBe(201);
    expect(upRes.body.format).toBe('binary');
    expect(upRes.body.dimensions.xMm).toBe(20);
    expect(upRes.body.dimensions.yMm).toBe(20);
    expect(upRes.body.dimensions.zMm).toBe(20);

    const fileId = upRes.body.fileId;
    const weight10Infill = upRes.body.sliceEstimate.estimatedWeightGrams;
    const layers028 = upRes.body.sliceEstimate.layerCount;
    expect(weight10Infill).toBeGreaterThan(1);

    // Reject non-PLA material
    const absRes = await request(app)
      .post('/api/custom-3d-printing/quote')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ fileId, material: 'ABS', infill: 20, layerHeight: 0.20, printQuality: 'Standard', quantity: 1 });
    expect(absRes.status).toBe(400);

    // Quote at 100% infill & 0.12 mm layer height -> strictly higher weight and more layers
    const quote100 = await request(app)
      .post('/api/custom-3d-printing/quote')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ fileId, material: 'PLA', infill: 100, layerHeight: 0.12, printQuality: 'High Quality', quantity: 2 });

    expect(quote100.status).toBe(200);
    expect(quote100.body.sliceEstimate.estimatedWeightGrams).toBeGreaterThan(weight10Infill);
    expect(quote100.body.sliceEstimate.layerCount).toBeGreaterThan(layers028);

    const expectedWeight = quote100.body.quotation.estimatedWeightPerPieceGrams;
    const expectedSubtotal = roundCurrency(expectedWeight * 10 * 2);
    expect(quote100.body.quotation.printingSubtotal).toBe(expectedSubtotal);

    // Add Custom Print to Cart (server ignores fake price/rate fields if supplied)
    const addCustomCart = await request(app)
      .post('/api/cart/custom-items')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        stlFileId: fileId,
        material: 'PLA',
        infill: 50,
        layerHeight: 0.20,
        printQuality: 'Standard',
        quantity: 2,
        ratePerGram: 0.01 // ignored
      });
    expect(addCustomCart.status).toBe(201);
    expect(addCustomCart.body.custom_items).toHaveLength(1);
    const addedItem = addCustomCart.body.added_custom_item;
    expect(addedItem.rate_per_gram).toBe(10);
    expect(addCustomCart.body.subtotal).toBe(addedItem.printing_subtotal);
    expect(addCustomCart.body.subtotal).toBe(roundCurrency(addedItem.estimated_weight * 10 * 2));

    // Edit Custom Print item config in cart (bump quantity to 3)
    const editCartCustom = await request(app)
      .put(`/api/cart/custom-items/${addedItem.custom_order_id}`)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ quantity: 3 });
    expect(editCartCustom.status).toBe(200);
    const expectedAfterEdit = roundCurrency(addedItem.estimated_weight * 10 * 3);
    expect(editCartCustom.body.custom_print_subtotal).toBe(expectedAfterEdit);

    // Submit Checkout Order (no double counting, separate shipping)
    const checkoutRes = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        customer_name: 'STL Customer One',
        customer_email: 'stlcustomer@example.com',
        customer_phone: '+91 9876500001',
        shipping_address: {
          full_name: 'STL Customer One',
          phone: '+91 9876500001',
          address_line1: 'Plot 42, Maker Park',
          city: 'Vijayawada',
          state: 'Andhra Pradesh',
          postal_code: '520001'
        },
        items: [],
        custom_items: [
          {
            custom_order_id: addedItem.custom_order_id,
            stlFileId: fileId,
            material: 'PLA',
            infill: 50,
            layerHeight: 0.20,
            printQuality: 'Standard',
            quantity: 3
          }
        ],
        payment_method: 'upi_qr'
      });

    expect(checkoutRes.status).toBe(201);
    expect(checkoutRes.body.order.subtotal).toBe(expectedAfterEdit);
    const expectedShipping = expectedAfterEdit >= 999 ? 0 : 60;
    expect(checkoutRes.body.order.shipping_fee).toBe(expectedShipping);
    expect(checkoutRes.body.order.total_amount).toBe(roundCurrency(expectedAfterEdit + expectedShipping));

    // Customer cannot access Admin Custom 3D Printing APIs
    const custAdminAttempt = await request(app)
      .get('/api/custom-3d-printing/admin/orders')
      .set('Authorization', `Bearer ${customerToken}`);
    expect(custAdminAttempt.status).toBe(403);

    const custRateAttempt = await request(app)
      .put('/api/custom-3d-printing/admin/settings')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ ratePerGram: 1 });
    expect(custRateAttempt.status).toBe(403);

    // Admin views Custom 3D Printing Orders & downloads STL
    const adminList = await request(app)
      .get('/api/custom-3d-printing/admin/orders')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminList.status).toBe(200);
    const orderInAdmin = adminList.body.orders.find((o: any) => o.orderId === addedItem.custom_order_id);
    expect(orderInAdmin).toBeDefined();
    expect(orderInAdmin.printingSubtotal).toBe(expectedAfterEdit);

    const adminStlDownload = await request(app)
      .get(`/api/custom-3d-printing/admin/files/${fileId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminStlDownload.status).toBe(200);

    // Admin approves & updates order status + shipping
    const approveRes = await request(app)
      .post(`/api/custom-3d-printing/admin/orders/${addedItem.custom_order_id}/approve`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ shippingCharge: 75 });
    expect(approveRes.status).toBe(200);
    expect(approveRes.body.order.orderStatus).toBe('Quotation Approved');
    expect(approveRes.body.order.finalTotal).toBe(roundCurrency(expectedAfterEdit + 75));

    // Admin updates ₹/g rate & verifies audit log
    const updateRateRes = await request(app)
      .put('/api/custom-3d-printing/admin/settings')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ ratePerGram: 12 });
    expect(updateRateRes.status).toBe(200);
    expect(updateRateRes.body.settings.ratePerGram).toBe(12);

    const auditCheck = await request(app)
      .get('/api/custom-3d-printing/admin/settings')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(auditCheck.status).toBe(200);
    expect(auditCheck.body.auditLogs.some((l: any) => l.action === 'CUSTOM_3D_PRINT_SETTINGS_UPDATE')).toBe(true);

    // Restore ₹10/g before subsequent direct order confirmation test
    await request(app)
      .put('/api/custom-3d-printing/admin/settings')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ ratePerGram: 10 });
  });

  it('Handles uppercase ASCII STL, trailing-padded Binary STL, >50MB rejection, chunked STL assembly, Confirm Order idempotency & resilient Owner WhatsApp notification', async () => {
    const guestId = `guest_3dp_direct_${Date.now()}`;

    // 1. Disguised HTML renamed to .stl must fail 400
    const htmlReject = await request(app)
      .post('/api/custom-printing/upload')
      .set('x-guest-id', guestId)
      .attach('stlFile', Buffer.from('<html><body>not an stl</body></html>', 'utf8'), 'page.stl');
    expect(htmlReject.status).toBe(400);

    // 2. Oversized upload > 50 MB completion must fail 413
    const hugeReject = await request(app)
      .post('/api/custom-printing/upload-complete')
      .set('x-guest-id', guestId)
      .send({
        uploadId: 'huge_test_1',
        totalChunks: 22,
        originalFileName: 'giant.stl',
        totalSize: 55 * 1024 * 1024
      });
    expect(hugeReject.status).toBe(413);

    // 3. Uppercase ASCII STL upload via /api/custom-printing/upload
    const upperAscii = Buffer.from(createAsciiStlBuffer(12).toString('utf8').toUpperCase(), 'utf8');
    const upUpper = await request(app)
      .post('/api/custom-printing/upload')
      .set('x-guest-id', guestId)
      .attach('stlFile', upperAscii, 'UPPERCASE_MODEL.STL');
    expect(upUpper.status).toBe(201);
    expect(upUpper.body.success).toBe(true);
    expect(upUpper.body.fileId).toBeDefined();
    expect(upUpper.body.dimensions.xMm).toBe(12);

    // 4. Binary STL with trailing padding bytes via Chunked Upload (/upload-chunk + /upload-complete)
    const boxBuf = createBinaryBoxStlBuffer(18, 18, 18);
    const paddedBinary = Buffer.concat([boxBuf, Buffer.alloc(64, 0)]);
    const half = Math.floor(paddedBinary.length / 2);
    const chunkUploadId = `chunk_${Date.now()}`;

    const c1 = await request(app)
      .post('/api/custom-printing/upload-chunk')
      .set('x-guest-id', guestId)
      .field('uploadId', chunkUploadId)
      .field('chunkIndex', '0')
      .field('totalChunks', '2')
      .field('originalFileName', 'motor_mount.stl')
      .attach('chunk', paddedBinary.subarray(0, half), 'motor_mount.stl');
    expect(c1.status).toBe(200);

    const c2 = await request(app)
      .post('/api/custom-printing/upload-chunk')
      .set('x-guest-id', guestId)
      .field('uploadId', chunkUploadId)
      .field('chunkIndex', '1')
      .field('totalChunks', '2')
      .field('originalFileName', 'motor_mount.stl')
      .attach('chunk', paddedBinary.subarray(half), 'motor_mount.stl');
    expect(c2.status).toBe(200);

    const assembled = await request(app)
      .post('/api/custom-printing/upload-complete')
      .set('x-guest-id', guestId)
      .send({
        uploadId: chunkUploadId,
        totalChunks: 2,
        originalFileName: 'motor_mount.stl',
        totalSize: paddedBinary.length,
        infill: 25,
        layerHeight: 0.2,
        printQuality: 'Standard',
        quantity: 2
      });
    expect(assembled.status).toBe(201);
    expect(assembled.body.format).toBe('binary');
    expect(assembled.body.dimensions.xMm).toBe(18);

    const uploadedFileId = assembled.body.fileId;
    const expectedSub = assembled.body.quotation.printingSubtotal;
    const expectedShip = expectedSub >= 999 ? 0 : 60;

    // 5. Direct "CONFIRM 3D PRINTING ORDER" when Meta credentials are unset -> saves order cleanly with FAILED WA status
    const idemKey = `idem_direct_${Date.now()}`;
    const confirmRes = await request(app)
      .post('/api/custom-printing/confirm-order')
      .set('x-guest-id', guestId)
      .send({
        fileId: uploadedFileId,
        material: 'PLA',
        infill: 25,
        layerHeight: 0.2,
        printQuality: 'Standard',
        quantity: 2,
        customerName: 'Ramesh Maker',
        customerPhone: '9876543210',
        customerEmail: 'ramesh@example.com',
        shippingAddress: { summary: 'Hyderabad, 500001' },
        idempotencyKey: idemKey
      });

    expect(confirmRes.status).toBe(201);
    expect(confirmRes.body.success).toBe(true);
    expect(confirmRes.body.message).toBe('YOUR CUSTOM 3D PRINTING ORDER HAS BEEN RECEIVED!');
    expect(confirmRes.body.order.orderStatus).toBe('Pending');
    expect(confirmRes.body.order.printingSubtotal).toBe(expectedSub);
    expect(confirmRes.body.order.shippingCharge).toBe(expectedShip);
    expect(confirmRes.body.order.finalTotal).toBe(roundCurrency(expectedSub + expectedShip));
    expect(confirmRes.body.order.whatsappNotificationStatus).toBe('FAILED');

    const confirmedOrderId = confirmRes.body.order.orderId;

    // 6. Duplicate submission with same idempotencyKey must prevent duplicate order creation
    const dupRes = await request(app)
      .post('/api/custom-printing/confirm-order')
      .set('x-guest-id', guestId)
      .send({
        fileId: uploadedFileId,
        material: 'PLA',
        infill: 25,
        layerHeight: 0.2,
        printQuality: 'Standard',
        quantity: 2,
        customerName: 'Ramesh Maker',
        customerPhone: '9876543210',
        idempotencyKey: idemKey
      });
    expect(dupRes.status).toBe(200);
    expect(dupRes.body.duplicatePrevented).toBe(true);
    expect(dupRes.body.order.orderId).toBe(confirmedOrderId);

    // 7. Verify exact Owner WhatsApp message template formatting & retry via mocked Meta Cloud API
    const previewMsg = buildCustomPrintOwnerWhatsAppText(confirmRes.body.order);
    expect(previewMsg).toContain('NEW CUSTOM 3D PRINTING ORDER – VK TECHNOLOGY');
    expect(previewMsg).toContain(`Order ID: ${confirmedOrderId}`);
    expect(previewMsg).toContain('STL File: motor_mount.stl');
    expect(previewMsg).toContain('Printing Rate: ₹10/gram');

    const prevToken = config.whatsappAccessToken;
    const prevPhoneId = config.whatsappPhoneNumberId;
    const prevFetch = global.fetch;
    try {
      config.whatsappAccessToken = 'test_wa_cloud_token';
      config.whatsappPhoneNumberId = '1234567890';
      const capturedBodies: any[] = [];

      global.fetch = (async (_url: any, init: any) => {
        capturedBodies.push(JSON.parse(init?.body || '{}'));
        return new Response(JSON.stringify({ messages: [{ id: 'wamid.test_owner_3d_001' }] }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' }
        });
      }) as any;

      const retryRes = await request(app)
        .post(`/api/custom-3d-printing/admin/orders/${confirmedOrderId}/retry-whatsapp`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ force: true });

      expect(retryRes.status).toBe(200);
      expect(retryRes.body.success).toBe(true);
      expect(retryRes.body.whatsappNotification.status).toBe('SENT');
      expect(retryRes.body.whatsappNotification.messageId).toBe('wamid.test_owner_3d_001');
      expect(capturedBodies[0].to).toBe('918555997052');

      // Admin Dashboard lists updated WhatsApp status SENT + message ID
      const adminOrdersAfter = await request(app)
        .get('/api/custom-3d-printing/admin/orders')
        .set('Authorization', `Bearer ${adminToken}`);
      const updatedOrder = adminOrdersAfter.body.orders.find((o: any) => o.orderId === confirmedOrderId);
      expect(updatedOrder).toBeDefined();
      expect(updatedOrder.whatsappNotificationStatus).toBe('SENT');
      expect(updatedOrder.whatsappMessageId).toBe('wamid.test_owner_3d_001');
    } finally {
      config.whatsappAccessToken = prevToken;
      config.whatsappPhoneNumberId = prevPhoneId;
      global.fetch = prevFetch;
    }
  });
});
