"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.storeProjectResourceFile = storeProjectResourceFile;
exports.generateDeliverableBuffer = generateDeliverableBuffer;
exports.unlockDigitalDownloadsForOrder = unlockDigitalDownloadsForOrder;
exports.revokeDigitalDownloadsForOrder = revokeDigitalDownloadsForOrder;
exports.createSignedDownloadToken = createSignedDownloadToken;
exports.verifySignedDownloadToken = verifySignedDownloadToken;
const crypto_1 = __importDefault(require("crypto"));
const fs_1 = __importDefault(require("fs"));
const os_1 = __importDefault(require("os"));
const path_1 = __importDefault(require("path"));
const mongoose_1 = __importDefault(require("mongoose"));
const database_js_1 = require("../database.js");
const config_js_1 = require("../config.js");
const database_js_2 = require("../config/database.js");
const DigitalDownload_js_1 = require("../models/DigitalDownload.js");
const Order_js_1 = require("../models/Order.js");
const projectVariantSeeder_js_1 = require("./projectVariantSeeder.js");
const LOCAL_RESOURCE_DIR = process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME
    ? path_1.default.join(os_1.default.tmpdir(), 'vk_project_resources')
    : path_1.default.resolve(process.cwd(), 'uploads', 'project_resources');
function ensureLocalResourceDir() {
    if (!fs_1.default.existsSync(LOCAL_RESOURCE_DIR)) {
        fs_1.default.mkdirSync(LOCAL_RESOURCE_DIR, { recursive: true });
    }
}
function getResourceBucket() {
    if (!(0, database_js_2.isMongoConnected)() || !mongoose_1.default.connection.db)
        return null;
    return new mongoose_1.default.mongo.GridFSBucket(mongoose_1.default.connection.db, {
        bucketName: 'project_resources',
    });
}
/**
 * Persists an admin-uploaded resource file (PDF, PPTX, ZIP, INO, SVG, PNG) into GridFS or local fallback.
 */
async function storeProjectResourceFile(params) {
    const safeName = params.fileName.replace(/[^a-zA-Z0-9._-]/g, '_');
    const bucket = getResourceBucket();
    if (bucket) {
        const id = await new Promise((resolve, reject) => {
            const uploadStream = bucket.openUploadStream(safeName, {
                contentType: params.mimeType,
                metadata: {
                    variantId: params.variantId,
                    resourceKey: params.resourceKey,
                    uploadedAt: new Date().toISOString(),
                },
            });
            uploadStream.on('error', reject);
            uploadStream.on('finish', () => resolve(uploadStream.id.toString()));
            uploadStream.end(params.buffer);
        });
        return `gridfs:${id}`;
    }
    ensureLocalResourceDir();
    const localKey = `${params.variantId}_${params.resourceKey}_${Date.now()}_${safeName}`;
    const fullPath = path_1.default.join(LOCAL_RESOURCE_DIR, localKey);
    fs_1.default.writeFileSync(fullPath, params.buffer);
    return `local:${localKey}`;
}
async function readStoredResourceBuffer(ref) {
    if (!ref)
        return null;
    if (ref.startsWith('gridfs:')) {
        const bucket = getResourceBucket();
        if (!bucket)
            return null;
        try {
            const objId = new mongoose_1.default.Types.ObjectId(ref.replace('gridfs:', ''));
            const chunks = [];
            await new Promise((resolve, reject) => {
                const stream = bucket.openDownloadStream(objId);
                stream.on('data', (d) => chunks.push(d));
                stream.on('error', reject);
                stream.on('end', () => resolve());
            });
            return Buffer.concat(chunks);
        }
        catch {
            return null;
        }
    }
    if (ref.startsWith('local:')) {
        const localKey = ref.replace('local:', '');
        const fullPath = path_1.default.join(LOCAL_RESOURCE_DIR, path_1.default.basename(localKey));
        if (fs_1.default.existsSync(fullPath)) {
            return fs_1.default.readFileSync(fullPath);
        }
    }
    return null;
}
/**
 * Generates a minimal valid single-page PDF document for curated VK Technology reports/presentations
 * when an external binary has not been manually uploaded by the administrator yet.
 */
function buildMinimalPdfBuffer(title, lines) {
    const esc = (s) => s
        .replace(/[^\x20-\x7E]/g, ' ')
        .replace(/\\/g, '\\\\')
        .replace(/\(/g, '\\(')
        .replace(/\)/g, '\\)');
    const textOps = [
        'BT',
        '/F1 15 Tf',
        '50 760 Td',
        `(${esc(title.slice(0, 75))}) Tj`,
        '/F1 10 Tf',
        '0 -24 Td',
        '(VK TECHNOLOGY - AUTHORIZED ENGINEERING RESOURCE) Tj',
        '0 -20 Td',
        ...lines.slice(0, 28).flatMap((ln) => [`(${esc(ln.slice(0, 92))}) Tj`, '0 -16 Td']),
        'ET',
    ].join('\n');
    const objects = [];
    objects.push('1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n');
    objects.push('2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n');
    objects.push('3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >> endobj\n');
    objects.push('4 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj\n');
    objects.push(`5 0 obj << /Length ${Buffer.byteLength(textOps, 'utf8')} >>\nstream\n${textOps}\nendstream\nendobj\n`);
    let pdf = '%PDF-1.4\n';
    const offsets = [0];
    for (const obj of objects) {
        offsets.push(Buffer.byteLength(pdf, 'utf8'));
        pdf += obj;
    }
    const xrefOffset = Buffer.byteLength(pdf, 'utf8');
    pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
    for (let i = 1; i <= objects.length; i++) {
        pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
    }
    pdf += `trailer << /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
    return Buffer.from(pdf, 'utf8');
}
async function generateDeliverableBuffer(download) {
    const customBuf = await readStoredResourceBuffer(download.gridfs_file_id);
    if (customBuf) {
        return {
            buffer: customBuf,
            mimeType: download.mime_type || 'application/octet-stream',
            fileName: download.file_name,
        };
    }
    const project = database_js_1.db
        .prepare('SELECT * FROM projects WHERE slug = ?')
        .get(download.project_slug);
    const components = project
        ? database_js_1.db.prepare('SELECT name, quantity, notes FROM project_components WHERE project_id = ?').all(project.id)
        : [];
    const title = download.project_title || project?.title || download.project_slug;
    const compLines = components.map((c, i) => `${i + 1}. ${c.name} (Qty: ${c.quantity}) - ${c.notes || 'Standard module'}`);
    if (download.file_name.endsWith('.svg')) {
        const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 920 540" width="920" height="540">
  <rect width="920" height="540" fill="#0f172a"/>
  <rect x="24" y="24" width="872" height="492" rx="12" fill="#1e293b" stroke="#fbbf24" stroke-width="2"/>
  <text x="48" y="68" fill="#fbbf24" font-family="Arial,sans-serif" font-size="22" font-weight="bold">VK TECHNOLOGY - CIRCUIT SCHEMATIC &amp; PINOUT</text>
  <text x="48" y="96" fill="#e2e8f0" font-family="Arial,sans-serif" font-size="16">${title.replace(/&/g, '&amp;')}</text>
  <rect x="48" y="130" width="250" height="190" rx="8" fill="#0f172a" stroke="#38bdf8" stroke-width="2"/>
  <text x="72" y="162" fill="#38bdf8" font-family="monospace" font-size="14">MAIN CONTROLLER UNIT</text>
  <text x="72" y="192" fill="#94a3b8" font-family="monospace" font-size="12">VCC: +5V / 3.3V Regulated</text>
  <text x="72" y="216" fill="#94a3b8" font-family="monospace" font-size="12">GND: Common Ground Rail</text>
  <text x="72" y="240" fill="#94a3b8" font-family="monospace" font-size="12">I/O: Digital + Analog GPIOs</text>
  <line x1="298" y1="225" x2="410" y2="225" stroke="#fbbf24" stroke-width="3"/>
  <rect x="410" y="130" width="460" height="340" rx="8" fill="#0f172a" stroke="#34d399" stroke-width="2"/>
  <text x="434" y="162" fill="#34d399" font-family="monospace" font-size="14">HARDWARE BOM &amp; WIRING CONNECTIONS</text>
  ${compLines
            .slice(0, 8)
            .map((line, idx) => `<text x="434" y="${195 + idx * 28}" fill="#e2e8f0" font-family="monospace" font-size="12">${line
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .slice(0, 58)}</text>`)
            .join('\n  ')}
  <text x="48" y="486" fill="#94a3b8" font-family="Arial,sans-serif" font-size="12">Support: karthik.suroju@gmail.com | WhatsApp: +91 8555997052 | vktechnology.shop</text>
</svg>`;
        return {
            buffer: Buffer.from(svg, 'utf8'),
            mimeType: 'image/svg+xml',
            fileName: download.file_name,
        };
    }
    if (download.file_name.endsWith('.ino') || download.file_name.endsWith('.txt')) {
        const codeText = [
            `/* ============================================================================`,
            ` * VK TECHNOLOGY - AUTHORIZED FIRMWARE & WIRING REFERENCE`,
            ` * Project: ${title}`,
            ` * Category: ${project?.category || 'Embedded & IoT'} | Difficulty: ${project?.difficulty || 'Standard'}`,
            ` * Support: karthik.suroju@gmail.com | +91 8555997052`,
            ` * ============================================================================ */`,
            ``,
            `// Hardware Bill of Materials:`,
            ...compLines.map((l) => `//  ${l}`),
            ``,
            `#define STATUS_LED_PIN 2`,
            `#define SENSOR_INPUT_PIN A0`,
            `#define ACTUATOR_PIN 8`,
            ``,
            `void setup() {`,
            `  Serial.begin(115200);`,
            `  pinMode(STATUS_LED_PIN, OUTPUT);`,
            `  pinMode(ACTUATOR_PIN, OUTPUT);`,
            `  Serial.println("VK Technology Project Booting: ${title.replace(/"/g, "'")}");`,
            `}`,
            ``,
            `void loop() {`,
            `  int sensorVal = analogRead(SENSOR_INPUT_PIN);`,
            `  Serial.print("Live Reading: ");`,
            `  Serial.println(sensorVal);`,
            `  digitalWrite(STATUS_LED_PIN, HIGH);`,
            `  delay(500);`,
            `  digitalWrite(STATUS_LED_PIN, LOW);`,
            `  delay(500);`,
            `}`,
        ].join('\n');
        return {
            buffer: Buffer.from(codeText, 'utf8'),
            mimeType: 'text/plain; charset=utf-8',
            fileName: download.file_name,
        };
    }
    // Default PDF technical report / presentation summary
    const pdfLines = [
        `Project Title: ${title}`,
        `Category: ${project?.category || 'Engineering & IoT'} | Time: ${project?.estimated_time || '3-4 Hours'}`,
        `Description:`,
        ...((project?.description || 'Complete engineering system documentation and architecture guide.')
            .match(/.{1,82}(\s|$)/g) || [])
            .slice(0, 6)
            .map((s) => s.trim()),
        `--------------------------------------------------------------------------`,
        `Bill of Materials (Hardware Modules):`,
        ...(compLines.length > 0 ? compLines.slice(0, 10) : ['See VK Technology kit BOM on project page.']),
        `--------------------------------------------------------------------------`,
        `Purchased Resource: ${download.resource_title}`,
        `License: Single-student educational & prototyping license (vktechnology.shop)`,
        `Technical Help: +91 8555997052 | karthik.suroju@gmail.com`,
    ];
    return {
        buffer: buildMinimalPdfBuffer(download.resource_title, pdfLines),
        mimeType: 'application/pdf',
        fileName: download.file_name.endsWith('.pdf') ? download.file_name : `${download.file_name}.pdf`,
    };
}
/**
 * Unlocks authorized DigitalDownload records for every digital variant item on a paid order.
 * Safe and idempotent across retries or duplicate webhooks.
 */
async function unlockDigitalDownloadsForOrder(orderId) {
    const sqliteOrder = database_js_1.db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId);
    let mongoOrder = null;
    if (!sqliteOrder && (0, database_js_2.isMongoConnected)()) {
        mongoOrder = await Order_js_1.Order.findOne({ id: orderId }).lean();
    }
    const order = sqliteOrder || mongoOrder;
    if (!order)
        return 0;
    const isPaid = String(order.payment_status).toLowerCase() === 'paid' ||
        String(order.payment_status).toLowerCase() === 'completed';
    if (!isPaid)
        return 0;
    const items = sqliteOrder
        ? database_js_1.db.prepare('SELECT * FROM order_items WHERE order_id = ?').all(orderId)
        : Array.isArray(mongoOrder?.items)
            ? mongoOrder.items
            : [];
    let unlockedCount = 0;
    const insertStmt = database_js_1.db.prepare(`
    INSERT OR IGNORE INTO digital_downloads (
      download_id, order_id, order_number, user_id, customer_email,
      project_slug, project_title, variant_id, variant_type,
      resource_key, resource_title, file_name, mime_type, gridfs_file_id,
      max_downloads, download_count, status
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 5, 0, 'active')
  `);
    for (const item of items) {
        if (item.item_type !== 'project_variant' || !item.variant_id)
            continue;
        const variant = await (0, projectVariantSeeder_js_1.getProjectVariantById)(String(item.variant_id));
        if (!variant || variant.fulfillment_type !== 'digital')
            continue;
        const resources = variant.resources && variant.resources.length > 0
            ? variant.resources
            : [
                {
                    resource_key: 'bundle',
                    title: variant.label,
                    format: 'PDF',
                    description: variant.description,
                    file_name: `${variant.project_slug}-${variant.variant_type}.pdf`,
                    mime_type: 'application/pdf',
                    gridfs_file_id: null,
                },
            ];
        for (const r of resources) {
            const downloadId = `DL-${order.id}-${variant.variant_type.slice(0, 3).toUpperCase()}-${crypto_1.default
                .createHash('sha1')
                .update(`${order.id}:${variant.variant_id}:${r.resource_key}`)
                .digest('hex')
                .slice(0, 8)
                .toUpperCase()}`;
            try {
                insertStmt.run(downloadId, Number(order.id), String(order.order_number), order.user_id || order.customer_id || null, String(order.customer_email).toLowerCase(), variant.project_slug, variant.project_title, variant.variant_id, variant.variant_type, r.resource_key, r.title, r.file_name, r.mime_type || 'application/pdf', r.gridfs_file_id || null);
            }
            catch { }
            if ((0, database_js_2.isMongoConnected)()) {
                try {
                    await DigitalDownload_js_1.DigitalDownload.updateOne({ order_id: Number(order.id), variant_id: variant.variant_id, resource_key: r.resource_key }, {
                        $setOnInsert: {
                            download_id: downloadId,
                            order_id: Number(order.id),
                            order_number: String(order.order_number),
                            user_id: order.user_id || order.customer_id || null,
                            customer_email: String(order.customer_email).toLowerCase(),
                            project_slug: variant.project_slug,
                            project_title: variant.project_title,
                            variant_id: variant.variant_id,
                            variant_type: variant.variant_type,
                            resource_key: r.resource_key,
                            resource_title: r.title,
                            file_name: r.file_name,
                            mime_type: r.mime_type || 'application/pdf',
                            gridfs_file_id: r.gridfs_file_id || null,
                            max_downloads: 5,
                            download_count: 0,
                            status: 'active',
                        },
                    }, { upsert: true });
                }
                catch { }
            }
            unlockedCount += 1;
        }
    }
    return unlockedCount;
}
/**
 * Revokes all digital download entitlements tied to an order (e.g., on refund or cancellation).
 */
async function revokeDigitalDownloadsForOrder(orderId) {
    try {
        database_js_1.db.prepare(`
      UPDATE digital_downloads
      SET status = 'revoked', updated_at = datetime('now')
      WHERE order_id = ?
    `).run(orderId);
    }
    catch { }
    if ((0, database_js_2.isMongoConnected)()) {
        try {
            await DigitalDownload_js_1.DigitalDownload.updateMany({ order_id: orderId }, { $set: { status: 'revoked' } });
        }
        catch { }
    }
}
/**
 * Creates a short-lived HMAC-SHA256 signed download token (valid 5 minutes).
 */
function createSignedDownloadToken(downloadId, customerEmail) {
    const expiresAt = Date.now() + 5 * 60 * 1000;
    const payload = Buffer.from(JSON.stringify({ downloadId, email: customerEmail.toLowerCase(), exp: expiresAt }), 'utf8').toString('base64url');
    const sig = crypto_1.default.createHmac('sha256', config_js_1.config.jwtSecret).update(payload).digest('base64url');
    return {
        token: `${payload}.${sig}`,
        expiresAt,
    };
}
function verifySignedDownloadToken(token, expectedDownloadId) {
    if (!token || !token.includes('.')) {
        return { valid: false, error: 'Missing or malformed download token.' };
    }
    const [payloadB64, sigB64] = token.split('.');
    const expectedSig = crypto_1.default.createHmac('sha256', config_js_1.config.jwtSecret).update(payloadB64).digest('base64url');
    const sigBuf = Buffer.from(sigB64);
    const expBuf = Buffer.from(expectedSig);
    if (sigBuf.length !== expBuf.length || !crypto_1.default.timingSafeEqual(sigBuf, expBuf)) {
        return { valid: false, error: 'Invalid download token signature.' };
    }
    try {
        const parsed = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
        if (parsed.downloadId !== expectedDownloadId) {
            return { valid: false, error: 'Download token does not match requested file.' };
        }
        if (!parsed.exp || Date.now() > Number(parsed.exp)) {
            return { valid: false, error: 'Signed download link expired. Please generate a fresh download link.' };
        }
        return { valid: true, email: String(parsed.email || '').toLowerCase() };
    }
    catch {
        return { valid: false, error: 'Corrupted download token payload.' };
    }
}
