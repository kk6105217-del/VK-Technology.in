"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.downloadsRouter = void 0;
const express_1 = require("express");
const database_js_1 = require("../database.js");
const auth_js_1 = require("../middleware/auth.js");
const database_js_2 = require("../config/database.js");
const DigitalDownload_js_1 = require("../models/DigitalDownload.js");
const Order_js_1 = require("../models/Order.js");
const cache_js_1 = require("../utils/cache.js");
const digitalDownloads_js_1 = require("../services/digitalDownloads.js");
exports.downloadsRouter = (0, express_1.Router)();
function mapSqliteDownload(row) {
    return {
        download_id: row.download_id,
        order_id: Number(row.order_id),
        order_number: row.order_number,
        user_id: row.user_id ? Number(row.user_id) : null,
        customer_email: row.customer_email,
        project_slug: row.project_slug,
        project_title: row.project_title,
        variant_id: row.variant_id,
        variant_type: row.variant_type,
        resource_key: row.resource_key,
        resource_title: row.resource_title,
        file_name: row.file_name,
        mime_type: row.mime_type,
        gridfs_file_id: row.gridfs_file_id || null,
        max_downloads: Number(row.max_downloads || 5),
        download_count: Number(row.download_count || 0),
        status: row.status || 'active',
        last_downloaded_at: row.last_downloaded_at || null,
        created_at: row.created_at,
    };
}
async function resolveDownloadRecord(downloadId) {
    if ((0, database_js_2.isMongoConnected)()) {
        try {
            const doc = await DigitalDownload_js_1.DigitalDownload.findOne({ download_id: downloadId }).lean();
            if (doc) {
                return {
                    download_id: doc.download_id,
                    order_id: Number(doc.order_id),
                    order_number: doc.order_number,
                    user_id: doc.user_id ? Number(doc.user_id) : null,
                    customer_email: doc.customer_email,
                    project_slug: doc.project_slug,
                    project_title: doc.project_title,
                    variant_id: doc.variant_id,
                    variant_type: doc.variant_type,
                    resource_key: doc.resource_key,
                    resource_title: doc.resource_title,
                    file_name: doc.file_name,
                    mime_type: doc.mime_type,
                    gridfs_file_id: doc.gridfs_file_id || null,
                    max_downloads: Number(doc.max_downloads || 5),
                    download_count: Number(doc.download_count || 0),
                    status: doc.status || 'active',
                    last_downloaded_at: doc.last_downloaded_at || null,
                    created_at: doc.created_at,
                };
            }
        }
        catch { }
    }
    const row = database_js_1.db
        .prepare('SELECT * FROM digital_downloads WHERE download_id = ?')
        .get(downloadId);
    return row ? mapSqliteDownload(row) : null;
}
async function verifyParentOrderIsPaidAndActive(orderId) {
    const sqliteOrder = database_js_1.db
        .prepare('SELECT payment_status, order_status FROM orders WHERE id = ?')
        .get(orderId);
    if (sqliteOrder) {
        const paid = String(sqliteOrder.payment_status).toLowerCase() === 'paid';
        const cancelledOrRefunded = sqliteOrder.order_status === 'Cancelled' ||
            sqliteOrder.order_status === 'Refunded' ||
            String(sqliteOrder.payment_status).toLowerCase() === 'refunded';
        return paid && !cancelledOrRefunded;
    }
    if ((0, database_js_2.isMongoConnected)()) {
        const mongoOrder = await Order_js_1.Order.findOne({ id: orderId }).lean();
        if (mongoOrder) {
            const paid = mongoOrder.payment_status === 'completed';
            const revoked = mongoOrder.payment_status === 'refunded' || mongoOrder.order_status === 'cancelled';
            return paid && !revoked;
        }
    }
    return false;
}
// Customer: List all authorized digital downloads for signed-in user
exports.downloadsRouter.get('/my', auth_js_1.authenticateToken, async (req, res) => {
    try {
        (0, cache_js_1.setPrivateCacheControl)(res);
        const userId = Number(req.user.id);
        const email = String(req.user.email || '').toLowerCase();
        const byId = new Map();
        if ((0, database_js_2.isMongoConnected)()) {
            try {
                const docs = await DigitalDownload_js_1.DigitalDownload.find({
                    $or: [{ user_id: userId }, { customer_email: email }],
                })
                    .sort({ created_at: -1 })
                    .lean();
                for (const doc of docs) {
                    byId.set(doc.download_id, {
                        download_id: doc.download_id,
                        order_id: doc.order_id,
                        order_number: doc.order_number,
                        project_slug: doc.project_slug,
                        project_title: doc.project_title,
                        variant_id: doc.variant_id,
                        variant_type: doc.variant_type,
                        resource_key: doc.resource_key,
                        resource_title: doc.resource_title,
                        file_name: doc.file_name,
                        max_downloads: doc.max_downloads,
                        download_count: doc.download_count,
                        status: doc.status,
                        last_downloaded_at: doc.last_downloaded_at,
                        created_at: doc.created_at,
                    });
                }
            }
            catch { }
        }
        const rows = database_js_1.db
            .prepare(`SELECT * FROM digital_downloads
         WHERE user_id = ? OR LOWER(customer_email) = ?
         ORDER BY id DESC`)
            .all(userId, email);
        for (const r of rows) {
            if (!byId.has(r.download_id)) {
                byId.set(r.download_id, {
                    download_id: r.download_id,
                    order_id: Number(r.order_id),
                    order_number: r.order_number,
                    project_slug: r.project_slug,
                    project_title: r.project_title,
                    variant_id: r.variant_id,
                    variant_type: r.variant_type,
                    resource_key: r.resource_key,
                    resource_title: r.resource_title,
                    file_name: r.file_name,
                    max_downloads: Number(r.max_downloads || 5),
                    download_count: Number(r.download_count || 0),
                    status: r.status || 'active',
                    last_downloaded_at: r.last_downloaded_at,
                    created_at: r.created_at,
                });
            }
        }
        res.json({ downloads: Array.from(byId.values()) });
    }
    catch (err) {
        res.status(500).json({ error: 'Failed to load purchased downloads', details: err.message });
    }
});
// Customer: Request a short-lived signed download URL (enforces ownership, payment, non-revoked, limit)
exports.downloadsRouter.post('/:downloadId/token', auth_js_1.authenticateToken, async (req, res) => {
    try {
        (0, cache_js_1.setPrivateCacheControl)(res);
        const { downloadId } = req.params;
        const record = await resolveDownloadRecord(String(downloadId));
        if (!record) {
            return res.status(404).json({ error: 'Digital download record not found.' });
        }
        const requesterEmail = String(req.user.email || '').toLowerCase();
        const isAdmin = req.user?.role && ['admin', 'SUPER_ADMIN', 'ORDER_MANAGER', 'PRODUCT_MANAGER'].includes(req.user.role);
        const isOwner = (record.user_id && Number(record.user_id) === Number(req.user.id)) ||
            record.customer_email === requesterEmail;
        if (!isAdmin && !isOwner) {
            return res.status(403).json({ error: 'You are not authorized to download this paid resource.' });
        }
        if (record.status === 'revoked') {
            return res.status(403).json({ error: 'Download access has been revoked for this order.' });
        }
        const paidOk = await verifyParentOrderIsPaidAndActive(record.order_id);
        if (!paidOk) {
            return res.status(403).json({ error: 'Order payment must be completed and not refunded before downloading.' });
        }
        if (record.download_count >= record.max_downloads) {
            return res.status(429).json({
                error: `Download limit reached (${record.max_downloads} downloads maximum). Contact VK Technology support to reset your limit.`,
            });
        }
        const signed = (0, digitalDownloads_js_1.createSignedDownloadToken)(record.download_id, record.customer_email);
        res.json({
            download_url: `/api/downloads/file/${encodeURIComponent(record.download_id)}?token=${encodeURIComponent(signed.token)}`,
            expires_at: signed.expiresAt,
            remaining_downloads: Math.max(0, record.max_downloads - record.download_count),
        });
    }
    catch (err) {
        res.status(500).json({ error: 'Failed to issue download URL', details: err.message });
    }
});
// Stream file via short-lived HMAC signed token (never exposes permanent public URLs)
exports.downloadsRouter.get('/file/:downloadId', async (req, res) => {
    try {
        (0, cache_js_1.setPrivateCacheControl)(res);
        const downloadId = String(req.params.downloadId || '');
        const token = String(req.query.token || '');
        const check = (0, digitalDownloads_js_1.verifySignedDownloadToken)(token, downloadId);
        if (!check.valid) {
            return res.status(403).json({ error: check.error || 'Unauthorized download token.' });
        }
        const record = await resolveDownloadRecord(downloadId);
        if (!record || record.customer_email !== check.email) {
            return res.status(404).json({ error: 'Download resource not found.' });
        }
        if (record.status === 'revoked') {
            return res.status(403).json({ error: 'Download access has been revoked.' });
        }
        const paidOk = await verifyParentOrderIsPaidAndActive(record.order_id);
        if (!paidOk) {
            return res.status(403).json({ error: 'Parent order payment is not settled.' });
        }
        if (record.download_count >= record.max_downloads) {
            return res.status(429).json({ error: 'Maximum download limit exceeded.' });
        }
        // Increment count atomically in SQLite + Mongo
        try {
            database_js_1.db.prepare(`
        UPDATE digital_downloads
        SET download_count = download_count + 1,
            last_downloaded_at = datetime('now'),
            updated_at = datetime('now')
        WHERE download_id = ?
      `).run(downloadId);
        }
        catch { }
        if ((0, database_js_2.isMongoConnected)()) {
            try {
                await DigitalDownload_js_1.DigitalDownload.updateOne({ download_id: downloadId }, {
                    $inc: { download_count: 1 },
                    $set: { last_downloaded_at: new Date() },
                });
            }
            catch { }
        }
        const deliverable = await (0, digitalDownloads_js_1.generateDeliverableBuffer)(record);
        res.setHeader('Content-Type', deliverable.mimeType);
        res.setHeader('Content-Disposition', `attachment; filename="${deliverable.fileName.replace(/"/g, '')}"`);
        res.send(deliverable.buffer);
    }
    catch (err) {
        res.status(500).json({ error: 'Failed to serve digital download', details: err.message });
    }
});
// Admin: View all customer digital download entitlements
exports.downloadsRouter.get('/admin/all', auth_js_1.authenticateToken, auth_js_1.requireAdmin, async (_req, res) => {
    try {
        (0, cache_js_1.setPrivateCacheControl)(res);
        const byId = new Map();
        if ((0, database_js_2.isMongoConnected)()) {
            try {
                const docs = await DigitalDownload_js_1.DigitalDownload.find({}).sort({ created_at: -1 }).limit(300).lean();
                for (const d of docs)
                    byId.set(d.download_id, d);
            }
            catch { }
        }
        const rows = database_js_1.db.prepare('SELECT * FROM digital_downloads ORDER BY id DESC LIMIT 300').all();
        for (const r of rows) {
            if (!byId.has(r.download_id))
                byId.set(r.download_id, mapSqliteDownload(r));
        }
        res.json({ downloads: Array.from(byId.values()) });
    }
    catch (err) {
        res.status(500).json({ error: 'Failed to list digital downloads', details: err.message });
    }
});
// Admin: Revoke / restore access or reset download limits
exports.downloadsRouter.patch('/admin/:downloadId', auth_js_1.authenticateToken, auth_js_1.requireAdmin, async (req, res) => {
    try {
        const downloadId = String(req.params.downloadId);
        const { status, max_downloads, reset_count } = req.body || {};
        const record = await resolveDownloadRecord(downloadId);
        if (!record) {
            return res.status(404).json({ error: 'Download record not found.' });
        }
        const nextStatus = status === 'revoked' || status === 'active' ? status : record.status;
        const nextMax = max_downloads !== undefined && Number.isInteger(Number(max_downloads)) && Number(max_downloads) >= 1
            ? Number(max_downloads)
            : record.max_downloads;
        const nextCount = reset_count ? 0 : record.download_count;
        database_js_1.db.prepare(`
      UPDATE digital_downloads
      SET status = ?, max_downloads = ?, download_count = ?, updated_at = datetime('now')
      WHERE download_id = ?
    `).run(nextStatus, nextMax, nextCount, downloadId);
        if ((0, database_js_2.isMongoConnected)()) {
            await DigitalDownload_js_1.DigitalDownload.updateOne({ download_id: downloadId }, { $set: { status: nextStatus, max_downloads: nextMax, download_count: nextCount } });
        }
        (0, database_js_1.recordAuditLog)(req.user?.email || 'admin', 'update_digital_download', 'download', downloadId, {
            status: nextStatus,
            max_downloads: nextMax,
            download_count: nextCount,
        });
        const updated = await resolveDownloadRecord(downloadId);
        res.json({ message: 'Download entitlement updated', download: updated });
    }
    catch (err) {
        res.status(500).json({ error: 'Failed to update digital download entitlement', details: err.message });
    }
});
