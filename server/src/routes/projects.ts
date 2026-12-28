import { Router, Request, Response } from 'express';
import multer from 'multer';
import { db, recordAuditLog } from '../database.js';
import { authenticateToken, requireRole, AuthenticatedRequest } from '../middleware/auth.js';
import { isMongoConnected } from '../config/database.js';
import { Product as MongoProduct } from '../models/Product.js';
import { PROJECT_SLUG_TO_PRODUCT_SKU } from '../config/projectKitProducts.js';
import { setDynamicCacheControl } from '../utils/cache.js';
import {
  ensureVariantsForProject,
  getVariantsForProject,
  getProjectVariantById,
  upsertProjectVariantRecord,
} from '../services/projectVariantSeeder.js';
import { storeProjectResourceFile } from '../services/digitalDownloads.js';

const resourceUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024 },
});

export const projectsRouter = Router();

interface LinkedKitProduct {
  id: number;
  slug: string;
  sku: string;
  name: string;
  regular_price: number;
  discounted_price: number | null;
  stock_quantity: number;
  primary_image: string;
  category_slug?: string;
}

async function resolveProjectKitMap(projectSlugs: string[]): Promise<Record<string, LinkedKitProduct>> {
  const result: Record<string, LinkedKitProduct> = {};
  if (projectSlugs.length === 0) return result;

  const targetSkus = projectSlugs
    .map((s) => PROJECT_SLUG_TO_PRODUCT_SKU[s])
    .filter(Boolean);
  const candidateSlugs = projectSlugs.flatMap((s) => [s, `${s}-diy-kit`, `${s}-kit`]);

  if (isMongoConnected()) {
    try {
      const mongoProducts = await MongoProduct.find({
        is_active: true,
        deleted_at: null,
        $or: [
          { sku: { $in: targetSkus } },
          { slug: { $in: candidateSlugs } }
        ]
      }).lean();

      const bySku = new Map<string, any>();
      const bySlug = new Map<string, any>();
      mongoProducts.forEach((mp: any) => {
        if (mp.sku) bySku.set(String(mp.sku).toUpperCase(), mp);
        if (mp.slug) bySlug.set(String(mp.slug).toLowerCase(), mp);
      });

      for (const pSlug of projectSlugs) {
        const sku = PROJECT_SLUG_TO_PRODUCT_SKU[pSlug];
        const matched =
          (sku && bySku.get(sku.toUpperCase())) ||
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
      if (Object.keys(result).length > 0) return result;
    } catch {}
  }

  // SQLite lookup fallback
  try {
    const findProd = db.prepare(`
      SELECT p.id, p.slug, p.sku, p.name, p.regular_price, p.discounted_price, p.stock_quantity,
        (SELECT image_url FROM product_images pi WHERE pi.product_id = p.id ORDER BY pi.is_primary DESC, pi.sort_order ASC LIMIT 1) as primary_image
      FROM products p
      WHERE (p.sku = ? OR p.slug = ? OR p.slug = ?) AND p.is_active = 1 AND p.deleted_at IS NULL
      LIMIT 1
    `);

    for (const pSlug of projectSlugs) {
      const sku = PROJECT_SLUG_TO_PRODUCT_SKU[pSlug] || '';
      const row = findProd.get(sku, `${pSlug}-diy-kit`, pSlug) as any;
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
  } catch {}

  return result;
}

// GET / - Public active projects list
projectsRouter.get('/', async (req: Request, res: Response) => {
  try {
    setDynamicCacheControl(res);
    const { category, difficulty, search } = req.query;
    let sql = `SELECT * FROM projects WHERE is_active = 1`;
    const params: any[] = [];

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
    const projects = db.prepare(sql).all(...params) as any[];

    const kitMap = await resolveProjectKitMap(projects.map((p) => p.slug));

    // Attach component count and linked store kit product to each project
    const getCount = db.prepare(`SELECT COUNT(*) as count FROM project_components WHERE project_id = ?`);
    const enriched = projects.map(p => ({
      ...p,
      component_count: (getCount.get(p.id) as any)?.count || 0,
      kit_product: kitMap[p.slug] || null
    }));

    res.json({ projects: enriched });
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to fetch DIY projects', details: err.message });
  }
});

// GET /admin/all - Administrative projects list
projectsRouter.get('/admin/all', authenticateToken, requireRole(['SUPER_ADMIN', 'PRODUCT_MANAGER']), (req: AuthenticatedRequest, res: Response) => {
  try {
    const projects = db.prepare(`SELECT * FROM projects ORDER BY id DESC`).all() as any[];
    const getComponents = db.prepare(`SELECT * FROM project_components WHERE project_id = ?`);
    const enriched = projects.map(p => ({
      ...p,
      components: getComponents.all(p.id)
    }));
    res.json({ projects: enriched });
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to fetch admin projects', details: err.message });
  }
});

// Admin: Get all purchase variants for a specific project slug
projectsRouter.get('/admin/:slug/variants', authenticateToken, requireRole(['SUPER_ADMIN', 'PRODUCT_MANAGER']), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const project = db.prepare(`SELECT * FROM projects WHERE slug = ?`).get(req.params.slug) as any;
    if (!project) {
      return res.status(404).json({ error: 'DIY Project not found' });
    }
    const kitMap = await resolveProjectKitMap([project.slug]);
    await ensureVariantsForProject(project, kitMap[project.slug] || null);
    const variants = await getVariantsForProject(project.slug, true);
    res.json({ variants });
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to load project variants', details: err.message });
  }
});

// Admin: Update a purchase variant price, stock, description, or active state
projectsRouter.put('/admin/variants/:variantId', authenticateToken, requireRole(['SUPER_ADMIN', 'PRODUCT_MANAGER']), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { variantId } = req.params;
    const { label, description, price, compare_at_price, stock_quantity, is_active } = req.body || {};

    if (price !== undefined && (!Number.isFinite(Number(price)) || Number(price) < 0)) {
      return res.status(400).json({ error: 'Price must be a valid non-negative number.' });
    }
    if (stock_quantity !== undefined && (!Number.isInteger(Number(stock_quantity)) || Number(stock_quantity) < 0)) {
      return res.status(400).json({ error: 'Stock quantity must be a non-negative integer.' });
    }

    const updated = await upsertProjectVariantRecord({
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

    recordAuditLog(req.user?.email || 'admin', 'update_project_variant', 'project_variant', variantId, {
      price: updated.price,
      stock_quantity: updated.stock_quantity,
      is_active: updated.is_active,
    });
    res.json({ message: 'Project variant updated', variant: updated });
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to update project variant', details: err.message });
  }
});

// Admin: Upload a real PDF/PPTX/ZIP/INO/SVG digital resource file to a digital variant
projectsRouter.post('/admin/variants/:variantId/upload', authenticateToken, requireRole(['SUPER_ADMIN', 'PRODUCT_MANAGER']), resourceUpload.single('file'), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { variantId } = req.params;
    const variant = await getProjectVariantById(String(variantId));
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

    const gridfsRef = await storeProjectResourceFile({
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
    } else {
      existingResources.push(nextItem);
    }

    const updated = await upsertProjectVariantRecord({
      variant_id: variant.variant_id,
      resources: existingResources,
    });

    recordAuditLog(req.user?.email || 'admin', 'upload_project_resource', 'project_variant', variant.variant_id, {
      resourceKey,
      fileName: req.file.originalname,
      fileSize: req.file.size,
    });
    res.json({ message: 'Digital resource uploaded & attached successfully', variant: updated });
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to upload project resource', details: err.message });
  }
});

// GET /:slug - Public single project with components, purchase variants & linked store kit product
projectsRouter.get('/:slug', async (req: Request, res: Response) => {
  try {
    setDynamicCacheControl(res);
    const project = db.prepare(`SELECT * FROM projects WHERE slug = ? OR id = ?`).get(req.params.slug, req.params.slug) as any;
    if (!project) {
      return res.status(404).json({ error: 'DIY Project not found' });
    }

    // Increment view count
    try {
      db.prepare(`UPDATE projects SET view_count = view_count + 1 WHERE id = ?`).run(project.id);
    } catch (e) {}

    const components = db.prepare(`
      SELECT pc.*, p.slug as product_slug, p.discounted_price, p.regular_price, p.stock_quantity
      FROM project_components pc
      LEFT JOIN products p ON pc.product_id = p.id AND p.deleted_at IS NULL AND p.is_active = 1
      WHERE pc.project_id = ?
    `).all(project.id);

    const kitMap = await resolveProjectKitMap([project.slug]);
    const variants = await ensureVariantsForProject(project, kitMap[project.slug] || null);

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
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to fetch project details', details: err.message });
  }
});

// POST /admin - Create new project
projectsRouter.post('/admin', authenticateToken, requireRole(['SUPER_ADMIN', 'PRODUCT_MANAGER']), (req: AuthenticatedRequest, res: Response) => {
  try {
    const {
      title, slug, short_description, description, category,
      difficulty = 'Beginner', estimated_time = '2-3 Hours',
      image_url, circuit_diagram_url, code_url, youtube_url,
      is_featured = 0, is_active = 1, components = []
    } = req.body;

    if (!title || !description || !category || !image_url) {
      return res.status(400).json({ error: 'Title, description, category, and image URL are required.' });
    }

    const finalSlug = slug || title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');

    const insert = db.prepare(`
      INSERT INTO projects (
        slug, title, short_description, description, category,
        difficulty, estimated_time, image_url, circuit_diagram_url,
        code_url, youtube_url, is_featured, is_active
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const result = insert.run(
      finalSlug, title, short_description || null, description, category,
      difficulty, estimated_time, image_url, circuit_diagram_url || null,
      code_url || null, youtube_url || null, is_featured ? 1 : 0, is_active ? 1 : 0
    );

    const projectId = Number(result.lastInsertRowid);

    if (Array.isArray(components) && components.length > 0) {
      const insertComp = db.prepare(`
        INSERT INTO project_components (project_id, product_id, name, quantity, notes)
        VALUES (?, ?, ?, ?, ?)
      `);
      for (const comp of components) {
        insertComp.run(projectId, comp.product_id || null, comp.name, comp.quantity || 1, comp.notes || null);
      }
    }

    recordAuditLog(req.user?.email || 'admin', 'create_project', 'project', projectId, { title, slug: finalSlug });
    const created = db.prepare(`SELECT * FROM projects WHERE id = ?`).get(projectId);
    res.status(201).json({ message: 'Project created successfully', project: created });
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to create project', details: err.message });
  }
});

// PUT /admin/:id - Update project
projectsRouter.put('/admin/:id', authenticateToken, requireRole(['SUPER_ADMIN', 'PRODUCT_MANAGER']), (req: AuthenticatedRequest, res: Response) => {
  try {
    const { id } = req.params;
    const existing = db.prepare(`SELECT * FROM projects WHERE id = ?`).get(id) as any;
    if (!existing) {
      return res.status(404).json({ error: 'Project not found' });
    }

    const {
      title = existing.title,
      slug = existing.slug,
      short_description = existing.short_description,
      description = existing.description,
      category = existing.category,
      difficulty = existing.difficulty,
      estimated_time = existing.estimated_time,
      image_url = existing.image_url,
      circuit_diagram_url = existing.circuit_diagram_url,
      code_url = existing.code_url,
      youtube_url = existing.youtube_url,
      is_featured = existing.is_featured,
      is_active = existing.is_active,
      components
    } = req.body;

    db.prepare(`
      UPDATE projects SET
        title = ?, slug = ?, short_description = ?, description = ?,
        category = ?, difficulty = ?, estimated_time = ?, image_url = ?,
        circuit_diagram_url = ?, code_url = ?, youtube_url = ?,
        is_featured = ?, is_active = ?, updated_at = datetime('now')
      WHERE id = ?
    `).run(
      title, slug, short_description, description, category,
      difficulty, estimated_time, image_url, circuit_diagram_url,
      code_url, youtube_url, is_featured ? 1 : 0, is_active ? 1 : 0, id
    );

    if (Array.isArray(components)) {
      db.prepare(`DELETE FROM project_components WHERE project_id = ?`).run(id);
      const insertComp = db.prepare(`
        INSERT INTO project_components (project_id, product_id, name, quantity, notes)
        VALUES (?, ?, ?, ?, ?)
      `);
      for (const comp of components) {
        insertComp.run(id, comp.product_id || null, comp.name, comp.quantity || 1, comp.notes || null);
      }
    }

    recordAuditLog(req.user?.email || 'admin', 'update_project', 'project', id, { title });
    const updated = db.prepare(`SELECT * FROM projects WHERE id = ?`).get(id);
    res.json({ message: 'Project updated successfully', project: updated });
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to update project', details: err.message });
  }
});

// DELETE /admin/:id - Delete project
projectsRouter.delete('/admin/:id', authenticateToken, requireRole(['SUPER_ADMIN', 'PRODUCT_MANAGER']), (req: AuthenticatedRequest, res: Response) => {
  try {
    const { id } = req.params;
    const existing = db.prepare(`SELECT title FROM projects WHERE id = ?`).get(id) as any;
    if (!existing) {
      return res.status(404).json({ error: 'Project not found' });
    }

    db.prepare(`DELETE FROM projects WHERE id = ?`).run(id);
    recordAuditLog(req.user?.email || 'admin', 'delete_project', 'project', id, { title: existing.title });
    res.json({ message: 'Project deleted successfully' });
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to delete project', details: err.message });
  }
});
