import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import http from 'http';
import jwt from 'jsonwebtoken';
import app from '../src/index.js';
import { config } from '../src/config.js';
import { db } from '../src/database.js';

let server: http.Server;
let baseUrl: string;
let adminToken: string;
let customerToken: string;
let otherCustomerToken: string;
let customerUser: any;
let otherUser: any;

async function apiReq(method: string, path: string, body?: any, headers: Record<string, string> = {}) {
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...headers,
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json: any = null;
  try {
    json = JSON.parse(text);
  } catch {}
  return { status: res.status, json, text, headers: res.headers };
}

beforeAll(async () => {
  await new Promise<void>((resolve) => {
    server = app.listen(0, () => {
      const addr = server.address() as any;
      baseUrl = `http://127.0.0.1:${addr.port}`;
      resolve();
    });
  });

  const adminRow = db.prepare(`SELECT id, email, role FROM users WHERE role = 'SUPER_ADMIN' LIMIT 1`).get() as any;
  adminToken = jwt.sign(
    { id: adminRow.id, email: adminRow.email, role: adminRow.role },
    config.jwtSecret,
    { expiresIn: '2h' }
  );

  // Create/fetch two isolated customer accounts
  const ensureCust = (email: string, name: string) => {
    let row = db.prepare(`SELECT id, email, full_name, role FROM users WHERE email = ?`).get(email) as any;
    if (!row) {
      const r = db
        .prepare(`INSERT INTO users (email, password_hash, full_name, phone, role) VALUES (?, 'x', ?, '9876543210', 'customer')`)
        .run(email, name);
      row = { id: Number(r.lastInsertRowid), email, full_name: name, role: 'customer' };
    }
    return row;
  };

  customerUser = ensureCust('variant_buyer@example.com', 'Variant Buyer');
  otherUser = ensureCust('other_buyer@example.com', 'Other Buyer');

  customerToken = jwt.sign(
    { id: customerUser.id, email: customerUser.email, role: 'customer' },
    config.jwtSecret,
    { expiresIn: '2h' }
  );
  otherCustomerToken = jwt.sign(
    { id: otherUser.id, email: otherUser.email, role: 'customer' },
    config.jwtSecret,
    { expiresIn: '2h' }
  );
});

afterAll(async () => {
  if (server) {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

describe('VK Technology Project Purchase Variants, Digital Downloads & Custom Project Enquiries', () => {
  let digitalReportVariantId = '';
  let physicalKitVariantId = '';
  let digitalOrderId = 0;
  let unlockedDownloadId = '';
  let enquiryNumber = '';

  it('GET /api/projects/:slug seeds and returns 5 purchase variants without leaking internal storage refs', async () => {
    const res = await apiReq('GET', '/api/projects/smart-irrigation-system');
    expect(res.status).toBe(200);
    expect(res.json.project.slug).toBe('smart-irrigation-system');
    expect(Array.isArray(res.json.variants)).toBe(true);
    expect(res.json.variants.length).toBeGreaterThanOrEqual(5);

    const types = res.json.variants.map((v: any) => v.variant_type);
    expect(types).toContain('complete_kit');
    expect(types).toContain('assembled_project');
    expect(types).toContain('report_ppt');
    expect(types).toContain('source_code');
    expect(types).toContain('circuit_diagram');

    const reportVar = res.json.variants.find((v: any) => v.variant_type === 'report_ppt');
    const kitVar = res.json.variants.find((v: any) => v.variant_type === 'complete_kit');
    expect(reportVar.fulfillment_type).toBe('digital');
    expect(reportVar.resources[0].gridfs_file_id).toBeUndefined();
    expect(reportVar.resources[0].requires_purchase).toBe(true);

    digitalReportVariantId = reportVar.variant_id;
    physicalKitVariantId = kitVar.variant_id;
  });

  it('Cart calculates ₹0 shipping for digital-only project variant and restores shipping if physical kit added', async () => {
    const guestId = `guest_var_${Date.now()}`;
    const addDigital = await apiReq(
      'POST',
      '/api/cart/variants',
      { variant_id: digitalReportVariantId, quantity: 3 },
      { 'x-guest-id': guestId }
    );
    expect(addDigital.status).toBe(200);
    expect(addDigital.json.is_digital_only).toBe(true);
    expect(addDigital.json.shipping_fee).toBe(0);
    expect(addDigital.json.variant_items[0].quantity).toBe(1); // digital items clamped to qty 1

    const addKit = await apiReq(
      'POST',
      '/api/cart/variants',
      { variant_id: physicalKitVariantId, quantity: 1 },
      { 'x-guest-id': guestId }
    );
    expect(addKit.status).toBe(200);
    expect(addKit.json.is_digital_only).toBe(false);
    expect(addKit.json.requires_physical_shipping).toBe(true);
  });

  it('Rejects COD on digital-only order and skips shipping fee on digital-only Razorpay order', async () => {
    const rejectCod = await apiReq(
      'POST',
      '/api/orders',
      {
        customer_name: customerUser.full_name,
        customer_email: customerUser.email,
        customer_phone: '9876543210',
        variant_items: [{ variant_id: digitalReportVariantId, quantity: 1 }],
        payment_method: 'cod',
      },
      { Authorization: `Bearer ${customerToken}` }
    );
    expect(rejectCod.status).toBe(400);

    const createDigital = await apiReq(
      'POST',
      '/api/orders',
      {
        customer_name: customerUser.full_name,
        customer_email: customerUser.email,
        customer_phone: '9876543210',
        variant_items: [{ variant_id: digitalReportVariantId, quantity: 1 }],
        payment_method: 'razorpay',
      },
      { Authorization: `Bearer ${customerToken}` }
    );
    expect(createDigital.status).toBe(201);
    expect(createDigital.json.order.is_digital_only).toBe(true);
    expect(createDigital.json.order.shipping_fee).toBe(0);
    digitalOrderId = createDigital.json.order.id;

    // Before payment verification, customer should have 0 unlocked downloads from this order
    const prePayDownloads = await apiReq('GET', '/api/downloads/my', undefined, {
      Authorization: `Bearer ${customerToken}`,
    });
    expect(prePayDownloads.status).toBe(200);
    expect(prePayDownloads.json.downloads.some((d: any) => d.order_id === digitalOrderId)).toBe(false);
  });

  it('Payment verification unlocks short-lived signed downloads only for owner and revokes on refund', async () => {
    const verify = await apiReq(
      'POST',
      '/api/orders/verify-payment',
      {
        order_id: digitalOrderId,
        razorpay_order_id: `rzp_test_${Date.now()}`,
        razorpay_payment_id: `pay_test_${Date.now()}`,
        is_mock: true,
      },
      { Authorization: `Bearer ${customerToken}` }
    );
    expect(verify.status).toBe(200);
    expect(verify.json.unlocked_downloads).toBeGreaterThanOrEqual(1);

    const myDl = await apiReq('GET', '/api/downloads/my', undefined, {
      Authorization: `Bearer ${customerToken}`,
    });
    expect(myDl.status).toBe(200);
    const matching = myDl.json.downloads.find((d: any) => d.order_id === digitalOrderId);
    expect(matching).toBeTruthy();
    unlockedDownloadId = matching.download_id;

    // Another customer must receive 403 Forbidden
    const stealAttempt = await apiReq('POST', `/api/downloads/${unlockedDownloadId}/token`, undefined, {
      Authorization: `Bearer ${otherCustomerToken}`,
    });
    expect(stealAttempt.status).toBe(403);

    // Owner gets signed URL & downloads valid PDF
    const tokenRes = await apiReq('POST', `/api/downloads/${unlockedDownloadId}/token`, undefined, {
      Authorization: `Bearer ${customerToken}`,
    });
    expect(tokenRes.status).toBe(200);
    expect(tokenRes.json.download_url).toContain('?token=');

    const dlPath = tokenRes.json.download_url;
    const fileRes = await fetch(`${baseUrl}${dlPath}`);
    expect(fileRes.status).toBe(200);
    const buf = Buffer.from(await fileRes.arrayBuffer());
    expect(buf.toString('utf8', 0, 5)).toBe('%PDF-');

    // Tampered token must fail
    const badRes = await fetch(`${baseUrl}/api/downloads/file/${unlockedDownloadId}?token=tampered.signature`);
    expect(badRes.status).toBe(403);

    // Refunding the order immediately revokes digital downloads
    const refundRes = await apiReq(
      'PATCH',
      `/api/orders/admin/${digitalOrderId}/status`,
      { order_status: 'Refunded', payment_status: 'Refunded' },
      { Authorization: `Bearer ${adminToken}` }
    );
    expect(refundRes.status).toBe(200);

    const afterRefundToken = await apiReq('POST', `/api/downloads/${unlockedDownloadId}/token`, undefined, {
      Authorization: `Bearer ${customerToken}`,
    });
    expect(afterRefundToken.status).toBe(403);
  });

  it('Enforces end-to-end Custom Project Enquiry submission, admin quotation, privacy & acceptance', async () => {
    const submitRes = await apiReq(
      'POST',
      '/api/enquiries',
      {
        customer_name: customerUser.full_name,
        customer_email: customerUser.email,
        customer_phone: '9876543210',
        college_or_company: 'SRKR Engineering College',
        project_title: 'Solar LoRaWAN Cold Storage Monitor',
        category: 'ESP32 & Wireless Telemetry',
        controller_preference: 'ESP32',
        deliverable_type: 'hardware_plus_report',
        budget_range: '₹3,000 - ₹6,000',
        requirements: 'Measure -18C cold chain temp with LoRa transmission, alert SMS and IEEE project report.',
      },
      { Authorization: `Bearer ${customerToken}` }
    );
    expect(submitRes.status).toBe(201);
    enquiryNumber = submitRes.json.enquiry.enquiry_number;
    expect(enquiryNumber).toMatch(/^ENQ-/);

    // Customer cannot access admin enquiry update
    const forbiddenQuote = await apiReq(
      'PATCH',
      `/api/enquiries/admin/${enquiryNumber}`,
      { status: 'Quotation Sent', quoted_amount: 4500 },
      { Authorization: `Bearer ${customerToken}` }
    );
    expect(forbiddenQuote.status).toBe(403);

    // Admin attaches quotation and private internal notes
    const adminQuote = await apiReq(
      'PATCH',
      `/api/enquiries/admin/${enquiryNumber}`,
      {
        status: 'Quotation Sent',
        quoted_amount: 4800,
        advance_amount: 2000,
        estimated_days: '6 Business Days',
        quotation_notes: 'Includes 2x ESP32 LoRa nodes, DS18B20 probe, and IEEE report.',
        admin_notes: 'Margin check confidential note',
      },
      { Authorization: `Bearer ${adminToken}` }
    );
    expect(adminQuote.status).toBe(200);
    expect(adminQuote.json.enquiry.quoted_amount).toBe(4800);

    // Public tracker returns quote without exposing private admin_notes
    const trackRes = await apiReq(
      'GET',
      `/api/enquiries/track/${enquiryNumber}?email=${encodeURIComponent(customerUser.email)}`
    );
    expect(trackRes.status).toBe(200);
    expect(trackRes.json.enquiry.quoted_amount).toBe(4800);
    expect(trackRes.json.enquiry.admin_notes).toBeUndefined();

    // Customer accepts quote with UPI UTR
    const acceptRes = await apiReq(
      'POST',
      `/api/enquiries/${enquiryNumber}/accept-quotation`,
      { utr_number: '428901234567' },
      { Authorization: `Bearer ${customerToken}` }
    );
    expect(acceptRes.status).toBe(200);
    expect(acceptRes.json.enquiry.status).toBe('Advance Paid');
    expect(acceptRes.json.enquiry.payment_status).toBe('Advance Paid');
  });
});
