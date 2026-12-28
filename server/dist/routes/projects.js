"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.projectsRouter = void 0;
const express_1 = require("express");
const multer_1 = __importDefault(require("multer"));
const database_js_1 = require("../database.js");
const auth_js_1 = require("../middleware/auth.js");
const database_js_2 = require("../config/database.js");
const Product_js_1 = require("../models/Product.js");
const projectKitProducts_js_1 = require("../config/projectKitProducts.js");
const cache_js_1 = require("../utils/cache.js");
const projectVariantSeeder_js_1 = require("../services/projectVariantSeeder.js");
const digitalDownloads_js_1 = require("../services/digitalDownloads.js");
const resourceUpload = (0, multer_1.default)({
    storage: multer_1.default.memoryStorage(),
    limits: { fileSize: 15 * 1024 * 1024 },
});
exports.projectsRouter = (0, express_1.Router)();
async function resolveProjectKitMap(projectSlugs) {
    const result = {};
    if (projectSlugs.length === 0)
        return result;
    const targetSkus = projectSlugs
        .map((s) => projectKitProducts_js_1.PROJECT_SLUG_TO_PRODUCT_SKU[s])
        .filter(Boolean);
    const candidateSlugs = projectSlugs.flatMap((s) => [s, `${s}-diy-kit`, `${s}-kit`]);
    if ((0, database_js_2.isMongoConnected)()) {
        try {
            const mongoProducts = await Product_js_1.Product.find({
                is_active: true,
                deleted_at: null,
                $or: [
                    { sku: { $in: targetSkus } },
                    { slug: { $in: candidateSlugs } }
                ]
            }).lean();
            const bySku = new Map();
            const bySlug = new Map();
            mongoProducts.forEach((mp) => {
                if (mp.sku)
                    bySku.set(String(mp.sku).toUpperCase(), mp);
                if (mp.slug)
                    bySlug.set(String(mp.slug).toLowerCase(), mp);
            });
            for (const pSlug of projectSlugs) {
                const sku = projectKitProducts_js_1.PROJECT_SLUG_TO_PRODUCT_SKU[pSlug];
                const matched = (sku && bySku.get(sku.toUpperCase())) ||
                    bySlug.get(`${pSlug}-diy-kit`) ||
                    bySlug.get(`${pSlug}-kit`) ||
                    bySlug.get(pSlug);
                if (matched && matched.id) {
                    const img = matched.image_url ||
                        (Array.isArray(matched.images) && matched.images[0]?.url) ||
                        'https://images.unsplash.com/photo-1518770660439-4636190af475?auto=format&fit=crop&w=800&q=80';
                    result[pSlug] = {
                        id: Number(matched.id),
                        slug: matched.slug,
                        sku: matched.sku,
                        name: matched.name,
                        regular_price: Number(matched.price || 0),
                        discounted_price: matched.discounted_price !== undefined && matched.discounted_price !== null ? Number(matched.discounted_price) : null,
                        stock_quantity: Number(matched.stock_quantity || 0),
                        primary_image: img,
                        category_slug: matched.category_slug
                    };
                }
            }
            if (Object.keys(result).length > 0)
                return result;
        }
        catch { }
    }
    // SQLite lookup fallback
    try {
        const findProd = database_js_1.db.prepare(`
      SELECT p.id, p.slug, p.sku, p.name, p.regular_price, p.discounted_price, p.stock_quantity,
        (SELECT image_url FROM product_images pi WHERE pi.product_id = p.id ORDER BY pi.is_primary DESC, pi.sort_order ASC LIMIT 1) as primary_image
      FROM products p
      WHERE (p.sku = ? OR p.slug = ? OR p.slug = ?) AND p.is_active = 1 AND p.deleted_at IS NULL
      LIMIT 1
    `);
        for (const pSlug of projectSlugs) {
            const sku = projectKitProducts_js_1.PROJECT_SLUG_TO_PRODUCT_SKU[pSlug] || '';
            const row = findProd.get(sku, `${pSlug}-diy-kit`, pSlug);
            if (row) {
                result[pSlug] = {
                    id: Number(row.id),
                    slug: row.slug,
                    sku: row.sku,
                    name: row.name,
                    regular_price: Number(row.regular_price || 0),
                    discounted_price: row.discounted_price !== undefined && row.discounted_price !== null ? Number(row.discounted_price) : null,
                    stock_quantity: Number(row.stock_quantity || 0),
                    primary_image: row.primary_image || 'https://images.unsplash.com/photo-1518770660439-4636190af475?auto=format&fit=crop&w=800&q=80'
                };
            }
        }
    }
    catch { }
    return result;
}
// GET / - Public active projects list
exports.projectsRouter.get('/', async (req, res) => {
    try {
        (0, cache_js_1.setDynamicCacheControl)(res);
        const { category, difficulty, search } = req.query;
        let sql = `SELECT * FROM projects WHERE is_active = 1`;
        const params = [];
        if (category) {
            sql += ` AND category = ?`;
            params.push(String(category));
        }
        if (difficulty) {
            sql += ` AND difficulty = ?`;
            params.push(String(difficulty));
        }
        if (search) {
            sql += ` AND (title LIKE ? OR short_description LIKE ? OR description LIKE ?)`;
            const term = `%${search}%`;
            params.push(term, term, term);
        }
        sql += ` ORDER BY is_featured DESC, id ASC`;
        const projects = database_js_1.db.prepare(sql).all(...params);
        const kitMap = await resolveProjectKitMap(projects.map((p) => p.slug));
        // Attach component count and linked store kit product to each project
        const getCount = database_js_1.db.prepare(`SELECT COUNT(*) as count FROM project_components WHERE project_id = ?`);
        const enriched = projects.map(p => ({
            ...p,
            component_count: getCount.get(p.id)?.count || 0,
            kit_product: kitMap[p.slug] || null
        }));
        res.json({ projects: enriched });
    }
    catch (err) {
        res.status(500).json({ error: 'Failed to fetch DIY projects', details: err.message });
    }
});
// GET /admin/all - Administrative projects list
exports.projectsRouter.get('/admin/all', auth_js_1.authenticateToken, (0, auth_js_1.requireRole)(['SUPER_ADMIN', 'PRODUCT_MANAGER']), (req, res) => {
    try {
        const projects = database_js_1.db.prepare(`SELECT * FROM projects ORDER BY id DESC`).all();
        const getComponents = database_js_1.db.prepare(`SELECT * FROM project_components WHERE project_id = ?`);
        const enriched = projects.map(p => ({
            ...p,
            components: getComponents.all(p.id)
        }));
        res.json({ projects: enriched });
    }
    catch (err) {
        res.status(500).json({ error: 'Failed to fetch admin projects', details: err.message });
    }
});
// Admin: Get all purchase variants for a specific project slug
exports.projectsRouter.get('/admin/:slug/variants', auth_js_1.authenticateToken, (0, auth_js_1.requireRole)(['SUPER_ADMIN', 'PRODUCT_MANAGER']), async (req, res) => {
    try {
        const project = database_js_1.db.prepare(`SELECT * FROM projects WHERE slug = ?`).get(req.params.slug);
        if (!project) {
            return res.status(404).json({ error: 'DIY Project not found' });
        }
        const kitMap = await resolveProjectKitMap([project.slug]);
        await (0, projectVariantSeeder_js_1.ensureVariantsForProject)(project, kitMap[project.slug] || null);
        const variants = await (0, projectVariantSeeder_js_1.getVariantsForProject)(project.slug, true);
        res.json({ variants });
    }
    catch (err) {
        res.status(500).json({ error: 'Failed to load project variants', details: err.message });
    }
});
// Admin: Update a purchase variant price, stock, description, or active state
exports.projectsRouter.put('/admin/variants/:variantId', auth_js_1.authenticateToken, (0, auth_js_1.requireRole)(['SUPER_ADMIN', 'PRODUCT_MANAGER']), async (req, res) => {
    try {
        const { variantId } = req.params;
        const { label, description, price, compare_at_price, stock_quantity, is_active } = req.body || {};
        if (price !== undefined && (!Number.isFinite(Number(price)) || Number(price) < 0)) {
            return res.status(400).json({ error: 'Price must be a valid non-negative number.' });
        }
        if (stock_quantity !== undefined && (!Number.isInteger(Number(stock_quantity)) || Number(stock_quantity) < 0)) {
            return res.status(400).json({ error: 'Stock quantity must be a non-negative integer.' });
        }
        const updated = await (0, projectVariantSeeder_js_1.upsertProjectVariantRecord)({
            variant_id: String(variantId),
            ...(label !== undefined ? { label: String(label).trim() } : {}),
            ...(description !== undefined ? { description: String(description).trim() } : {}),
            ...(price !== undefined ? { price: Number(price) } : {}),
            ...(compare_at_price !== undefined ? { compare_at_price: compare_at_price === null ? null : Number(compare_at_price) } : {}),
            ...(stock_quantity !== undefined ? { stock_quantity: Number(stock_quantity) } : {}),
            ...(is_active !== undefined ? { is_active: Boolean(is_active) } : {}),
        });
        if (!updated) {
            return res.status(404).json({ error: 'Project variant not found' });
        }
        (0, database_js_1.recordAuditLog)(req.user?.email || 'admin', 'update_project_variant', 'project_variant', variantId, {
            price: updated.price,
            stock_quantity: updated.stock_quantity,
            is_active: updated.is_active,
        });
        res.json({ message: 'Project variant updated', variant: updated });
    }
    catch (err) {
        res.status(500).json({ error: 'Failed to update project variant', details: err.message });
    }
});
// Admin: Upload a real PDF/PPTX/ZIP/INO/SVG digital resource file to a digital variant
exports.projectsRouter.post('/admin/variants/:variantId/upload', auth_js_1.authenticateToken, (0, auth_js_1.requireRole)(['SUPER_ADMIN', 'PRODUCT_MANAGER']), resourceUpload.single('file'), async (req, res) => {
    try {
        const { variantId } = req.params;
        const variant = await (0, projectVariantSeeder_js_1.getProjectVariantById)(String(variantId));
        if (!variant) {
            return res.status(404).json({ error: 'Project variant not found' });
        }
        if (!req.file) {
            return res.status(400).json({ error: 'Please select a resource file (PDF, PPTX, ZIP, INO, SVG, PNG).' });
        }
        const ext = (req.file.originalname.split('.').pop() || '').toLowerCase();
        const allowedExts = ['pdf', 'pptx', 'ppt', 'zip', 'ino', 'c', 'cpp', 'py', 'txt', 'svg', 'png'];
        if (!allowedExts.includes(ext)) {
            return res.status(400).json({ error: `Unsupported resource extension ".${ext}". Allowed: ${allowedExts.join(', ')}` });
        }
        const resourceKey = String(req.body?.resource_key || `${ext}-${Date.now()}`).trim();
        const title = String(req.body?.title || req.file.originalname).trim();
        const description = String(req.body?.description || 'Verified downloadable resource uploaded by VK Technology.').trim();
        const gridfsRef = await (0, digitalDownloads_js_1.storeProjectResourceFile)({
            buffer: req.file.buffer,
            fileName: req.file.originalname,
            mimeType: req.file.mimetype || 'application/octet-stream',
            variantId: variant.variant_id,
            resourceKey,
        });
        const existingResources = [...(variant.resources || [])];
        const idx = existingResources.findIndex((r) => r.resource_key === resourceKey);
        const nextItem = {
            resource_key: resourceKey,
            title,
            format: ext.toUpperCase(),
            description,
            file_name: req.file.originalname,
            mime_type: req.file.mimetype || 'application/octet-stream',
            gridfs_file_id: gridfsRef,
            preview_excerpt: `Uploaded resource (${(req.file.size / 1024).toFixed(1)} KB)`,
        };
        if (idx >= 0) {
            existingResources[idx] = nextItem;
        }
        else {
            existingResources.push(nextItem);
        }
        const updated = await (0, projectVariantSeeder_js_1.upsertProjectVariantRecord)({
            variant_id: variant.variant_id,
            resources: existingResources,
        });
        (0, database_js_1.recordAuditLog)(req.user?.email || 'admin', 'upload_project_resource', 'project_variant', variant.variant_id, {
            resourceKey,
            fileName: req.file.originalname,
            fileSize: req.file.size,
        });
        res.json({ message: 'Digital resource uploaded & attached successfully', variant: updated });
    }
    catch (err) {
        res.status(500).json({ error: 'Failed to upload project resource', details: err.message });
    }
});
// GET /:slug - Public single project with components, purchase variants & linked store kit product
exports.projectsRouter.get('/:slug', async (req, res) => {
    try {
        (0, cache_js_1.setDynamicCacheControl)(res);
        const project = database_js_1.db.prepare(`SELECT * FROM projects WHERE slug = ? OR id = ?`).get(req.params.slug, req.params.slug);
        if (!project) {
            return res.status(404).json({ error: 'DIY Project not found' });
        }
        // Increment view count
        try {
            database_js_1.db.prepare(`UPDATE projects SET view_count = view_count + 1 WHERE id = ?`).run(project.id);
        }
        catch (e) { }
        const components = database_js_1.db.prepare(`
      SELECT pc.*, p.slug as product_slug, p.discounted_price, p.regular_price, p.stock_quantity
      FROM project_components pc
      LEFT JOIN products p ON pc.product_id = p.id AND p.deleted_at IS NULL AND p.is_active = 1
      WHERE pc.project_id = ?
    `).all(project.id);
        const kitMap = await resolveProjectKitMap([project.slug]);
        const variants = await (0, projectVariantSeeder_js_1.ensureVariantsForProject)(project, kitMap[project.slug] || null);
        // Strip internal storage references before returning public resource previews
        const publicVariants = variants.map((v) => ({
            ...v,
            resources: (v.resources || []).map((r) => ({
                resource_key: r.resource_key,
                title: r.title,
                format: r.format,
                description: r.description,
                file_name: r.file_name,
                preview_excerpt: r.preview_excerpt || '',
                requires_purchase: true,
            })),
        }));
        res.json({
            project: {
                ...project,
                kit_product: kitMap[project.slug] || null,
            },
            components,
            variants: publicVariants,
        });
    }
    catch (err) {
        res.status(500).json({ error: 'Failed to fetch project details', details: err.message });
    }
});
// POST /admin - Create new project
exports.projectsRouter.post('/admin', auth_js_1.authenticateToken, (0, auth_js_1.requireRole)(['SUPER_ADMIN', 'PRODUCT_MANAGER']), (req, res) => {
    try {
        const { title, slug, short_description, description, category, difficulty = 'Beginner', estimated_time = '2-3 Hours', image_url, circuit_diagram_url, code_url, youtube_url, is_featured = 0, is_active = 1, components = [] } = req.body;
        if (!title || !description || !category || !image_url) {
            return res.status(400).json({ error: 'Title, description, category, and image URL are required.' });
        }
        const finalSlug = slug || title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
        const insert = database_js_1.db.prepare(`
      INSERT INTO projects (
        slug, title, short_description, description, category,
        difficulty, estimated_time, image_url, circuit_diagram_url,
        code_url, youtube_url, is_featured, is_active
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
        const result = insert.run(finalSlug, title, short_description || null, description, category, difficulty, estimated_time, image_url, circuit_diagram_url || null, code_url || null, youtube_url || null, is_featured ? 1 : 0, is_active ? 1 : 0);
        const projectId = Number(result.lastInsertRowid);
        if (Array.isArray(components) && components.length > 0) {
            const insertComp = database_js_1.db.prepare(`
        INSERT INTO project_components (project_id, product_id, name, quantity, notes)
        VALUES (?, ?, ?, ?, ?)
      `);
            for (const comp of components) {
                insertComp.run(projectId, comp.product_id || null, comp.name, comp.quantity || 1, comp.notes || null);
            }
        }
        (0, database_js_1.recordAuditLog)(req.user?.email || 'admin', 'create_project', 'project', projectId, { title, slug: finalSlug });
        const created = database_js_1.db.prepare(`SELECT * FROM projects WHERE id = ?`).get(projectId);
        res.status(201).json({ message: 'Project created successfully', project: created });
    }
    catch (err) {
        res.status(500).json({ error: 'Failed to create project', details: err.message });
    }
});
// PUT /admin/:id - Update project
exports.projectsRouter.put('/admin/:id', auth_js_1.authenticateToken, (0, auth_js_1.requireRole)(['SUPER_ADMIN', 'PRODUCT_MANAGER']), (req, res) => {
    try {
        const { id } = req.params;
        const existing = database_js_1.db.prepare(`SELECT * FROM projects WHERE id = ?`).get(id);
        if (!existing) {
            return res.status(404).json({ error: 'Project not found' });
        }
        const { title = existing.title, slug = existing.slug, short_description = existing.short_description, description = existing.description, category = existing.category, difficulty = existing.difficulty, estimated_time = existing.estimated_time, image_url = existing.image_url, circuit_diagram_url = existing.circuit_diagram_url, code_url = existing.code_url, youtube_url = existing.youtube_url, is_featured = existing.is_featured, is_active = existing.is_active, components } = req.body;
        database_js_1.db.prepare(`
      UPDATE projects SET
        title = ?, slug = ?, short_description = ?, description = ?,
        category = ?, difficulty = ?, estimated_time = ?, image_url = ?,
        circuit_diagram_url = ?, code_url = ?, youtube_url = ?,
        is_featured = ?, is_active = ?, updated_at = datetime('now')
      WHERE id = ?
    `).run(title, slug, short_description, description, category, difficulty, estimated_time, image_url, circuit_diagram_url, code_url, youtube_url, is_featured ? 1 : 0, is_active ? 1 : 0, id);
        if (Array.isArray(components)) {
            database_js_1.db.prepare(`DELETE FROM project_components WHERE project_id = ?`).run(id);
            const insertComp = database_js_1.db.prepare(`
        INSERT INTO project_components (project_id, product_id, name, quantity, notes)
        VALUES (?, ?, ?, ?, ?)
      `);
            for (const comp of components) {
                insertComp.run(id, comp.product_id || null, comp.name, comp.quantity || 1, comp.notes || null);
            }
        }
        (0, database_js_1.recordAuditLog)(req.user?.email || 'admin', 'update_project', 'project', id, { title });
        const updated = database_js_1.db.prepare(`SELECT * FROM projects WHERE id = ?`).get(id);
        res.json({ message: 'Project updated successfully', project: updated });
    }
    catch (err) {
        res.status(500).json({ error: 'Failed to update project', details: err.message });
    }
});
// DELETE /admin/:id - Delete project
exports.projectsRouter.delete('/admin/:id', auth_js_1.authenticateToken, (0, auth_js_1.requireRole)(['SUPER_ADMIN', 'PRODUCT_MANAGER']), (req, res) => {
    try {
        const { id } = req.params;
        const existing = database_js_1.db.prepare(`SELECT title FROM projects WHERE id = ?`).get(id);
        if (!existing) {
            return res.status(404).json({ error: 'Project not found' });
        }
        database_js_1.db.prepare(`DELETE FROM projects WHERE id = ?`).run(id);
        (0, database_js_1.recordAuditLog)(req.user?.email || 'admin', 'delete_project', 'project', id, { title: existing.title });
        res.json({ message: 'Project deleted successfully' });
    }
    catch (err) {
        res.status(500).json({ error: 'Failed to delete project', details: err.message });
    }
});
