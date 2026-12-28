"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ensureVariantsForProject = ensureVariantsForProject;
exports.getVariantsForProject = getVariantsForProject;
exports.getProjectVariantById = getProjectVariantById;
exports.upsertProjectVariantRecord = upsertProjectVariantRecord;
const database_js_1 = require("../database.js");
const database_js_2 = require("../config/database.js");
const ProjectVariant_js_1 = require("../models/ProjectVariant.js");
const Product_js_1 = require("../models/Product.js");
const projectKitProducts_js_1 = require("../config/projectKitProducts.js");
const billing_js_1 = require("./billing.js");
function buildDefaultResources(slug, title, variantType) {
    if (variantType === 'report_ppt') {
        return [
            {
                resource_key: 'project-report',
                title: `${title} – Technical Report & Abstract`,
                format: 'PDF',
                description: 'IEEE-formatted project abstract, block diagram, methodology, testing observations, and documentation.',
                file_name: `${slug}-project-report.pdf`,
                mime_type: 'application/pdf',
                preview_excerpt: 'Includes Chapter 1 Introduction, System Architecture, Hardware BOM, Circuit Explanation & Future Scope.',
            },
            {
                resource_key: 'project-ppt',
                title: `${title} – Seminar & Viva Presentation Outline`,
                format: 'PDF',
                description: 'Slide-by-slide technical presentation deck ready for engineering review and viva defense.',
                file_name: `${slug}-presentation-slides.pdf`,
                mime_type: 'application/pdf',
                preview_excerpt: '12-slide structured engineering defense deck covering problem statement, flowchart & results.',
            },
        ];
    }
    if (variantType === 'source_code') {
        return [
            {
                resource_key: 'firmware-source',
                title: `${title} – Verified Controller Source Code (.ino)`,
                format: 'INO',
                description: 'Well-commented Arduino / ESP32 / Embedded firmware with pin mappings and library setup.',
                file_name: `${slug}-firmware.ino`,
                mime_type: 'text/plain; charset=utf-8',
                preview_excerpt: 'Production-tested main loop, sensor calibration constants, and serial debugging output.',
            },
            {
                resource_key: 'setup-guide',
                title: `${title} – Flashing & Library Setup README`,
                format: 'TXT',
                description: 'Board manager URLs, required libraries, baud rate, and troubleshooting checklist.',
                file_name: `${slug}-readme.txt`,
                mime_type: 'text/plain; charset=utf-8',
                preview_excerpt: 'Step-by-step IDE setup and pin verification instructions.',
            },
        ];
    }
    if (variantType === 'circuit_diagram') {
        return [
            {
                resource_key: 'circuit-schematic',
                title: `${title} – Vector Circuit Schematic`,
                format: 'SVG',
                description: 'Scalable vector wiring diagram detailing power rails, signal GPIOs, and sensor connections.',
                file_name: `${slug}-circuit-diagram.svg`,
                mime_type: 'image/svg+xml',
                preview_excerpt: 'Color-coded microcontroller pin connections, VCC/GND distribution & protection notes.',
            },
        ];
    }
    return [];
}
function buildDefaultVariantSpecs(project, linkedKit) {
    const slug = String(project.slug).toLowerCase();
    const title = String(project.title);
    const kitPrice = Number(linkedKit?.discounted_price && Number(linkedKit.discounted_price) > 0
        ? linkedKit.discounted_price
        : linkedKit?.regular_price || 1499);
    const kitCompare = Number(linkedKit?.regular_price || Math.round(kitPrice * 1.25));
    const kitStock = Number(linkedKit?.stock_quantity ?? 20);
    const baseSku = String(linkedKit?.sku || `VK-${slug.slice(0, 6)}`).toUpperCase();
    const imageUrl = linkedKit?.primary_image || project.image_url || '';
    return [
        {
            variant_id: `VAR-${slug}-complete_kit`,
            project_slug: slug,
            project_title: title,
            variant_type: 'complete_kit',
            label: 'Complete DIY Project Kit',
            description: 'All bench-tested hardware components, controller board, sensors, jumper wires, plus digital setup guide.',
            fulfillment_type: 'physical',
            sku: `${baseSku}-KIT`,
            price: (0, billing_js_1.roundCurrency)(kitPrice),
            price_paise: Math.round(kitPrice * 100),
            compare_at_price: (0, billing_js_1.roundCurrency)(kitCompare),
            stock_quantity: kitStock,
            linked_product_id: linkedKit?.id ? Number(linkedKit.id) : null,
            image_url: imageUrl,
            resources: [],
        },
        {
            variant_id: `VAR-${slug}-assembled_project`,
            project_slug: slug,
            project_title: title,
            variant_type: 'assembled_project',
            label: 'Ready-Made Assembled Project',
            description: 'Pre-assembled, firmware-flashed, wired, and QC-tested ready-to-demonstrate hardware model from VK Lab.',
            fulfillment_type: 'physical',
            sku: `${baseSku}-ASM`,
            price: (0, billing_js_1.roundCurrency)(kitPrice + 700),
            price_paise: Math.round((kitPrice + 700) * 100),
            compare_at_price: (0, billing_js_1.roundCurrency)(kitCompare + 900),
            stock_quantity: Math.max(5, Math.min(15, kitStock)),
            linked_product_id: null,
            image_url: imageUrl,
            resources: [],
        },
        {
            variant_id: `VAR-${slug}-report_ppt`,
            project_slug: slug,
            project_title: title,
            variant_type: 'report_ppt',
            label: 'Project Report & PPT Bundle',
            description: 'Instant digital unlock after payment: formatted technical project report + viva presentation slides.',
            fulfillment_type: 'digital',
            sku: `${baseSku}-RPT`,
            price: 299,
            price_paise: 29900,
            compare_at_price: 499,
            stock_quantity: 9999,
            linked_product_id: null,
            image_url: imageUrl,
            resources: buildDefaultResources(slug, title, 'report_ppt'),
        },
        {
            variant_id: `VAR-${slug}-source_code`,
            project_slug: slug,
            project_title: title,
            variant_type: 'source_code',
            label: 'Source Code & Pinout Guide',
            description: 'Instant digital unlock after payment: commented Arduino/ESP32 firmware source code & setup README.',
            fulfillment_type: 'digital',
            sku: `${baseSku}-COD`,
            price: 199,
            price_paise: 19900,
            compare_at_price: 349,
            stock_quantity: 9999,
            linked_product_id: null,
            image_url: imageUrl,
            resources: buildDefaultResources(slug, title, 'source_code'),
        },
        {
            variant_id: `VAR-${slug}-circuit_diagram`,
            project_slug: slug,
            project_title: title,
            variant_type: 'circuit_diagram',
            label: 'Circuit Diagram & Schematic',
            description: 'Instant digital unlock after payment: high-resolution schematic SVG wiring layout & pinout guide.',
            fulfillment_type: 'digital',
            sku: `${baseSku}-CIR`,
            price: 149,
            price_paise: 14900,
            compare_at_price: 249,
            stock_quantity: 9999,
            linked_product_id: null,
            image_url: imageUrl,
            resources: buildDefaultResources(slug, title, 'circuit_diagram'),
        },
    ];
}
function mapSqliteVariantRow(row) {
    let resources = [];
    try {
        resources = JSON.parse(row.resources_json || '[]');
    }
    catch { }
    return {
        variant_id: row.variant_id,
        project_slug: row.project_slug,
        project_title: row.project_title,
        variant_type: row.variant_type,
        label: row.label,
        description: row.description || '',
        fulfillment_type: row.fulfillment_type === 'digital' ? 'digital' : 'physical',
        sku: row.sku,
        price: (0, billing_js_1.roundCurrency)(Number(row.price || 0)),
        price_paise: Number(row.price_paise || Math.round(Number(row.price || 0) * 100)),
        compare_at_price: row.compare_at_price !== null && row.compare_at_price !== undefined ? (0, billing_js_1.roundCurrency)(Number(row.compare_at_price)) : null,
        stock_quantity: Number(row.stock_quantity || 0),
        linked_product_id: row.linked_product_id !== null && row.linked_product_id !== undefined ? Number(row.linked_product_id) : null,
        image_url: row.image_url || '',
        resources,
        is_active: Boolean(row.is_active),
    };
}
function mapMongoVariantDoc(doc) {
    return {
        variant_id: doc.variant_id,
        project_slug: doc.project_slug,
        project_title: doc.project_title,
        variant_type: doc.variant_type,
        label: doc.label,
        description: doc.description || '',
        fulfillment_type: doc.fulfillment_type === 'digital' ? 'digital' : 'physical',
        sku: doc.sku,
        price: (0, billing_js_1.roundCurrency)(Number(doc.price || 0)),
        price_paise: Number(doc.price_paise || Math.round(Number(doc.price || 0) * 100)),
        compare_at_price: doc.compare_at_price !== null && doc.compare_at_price !== undefined ? (0, billing_js_1.roundCurrency)(Number(doc.compare_at_price)) : null,
        stock_quantity: Number(doc.stock_quantity || 0),
        linked_product_id: doc.linked_product_id !== null && doc.linked_product_id !== undefined ? Number(doc.linked_product_id) : null,
        image_url: doc.image_url || '',
        resources: Array.isArray(doc.resources) ? doc.resources : [],
        is_active: doc.is_active !== false,
    };
}
/**
 * Ensures all 5 default purchase variants exist for the given project without overwriting admin edits.
 */
async function ensureVariantsForProject(project, linkedKit) {
    if (!project || !project.slug)
        return [];
    const slug = String(project.slug).toLowerCase();
    // Resolve linked product if caller did not pass one
    let resolvedKit = linkedKit;
    if (!resolvedKit) {
        const sku = projectKitProducts_js_1.PROJECT_SLUG_TO_PRODUCT_SKU[slug];
        if ((0, database_js_2.isMongoConnected)()) {
            try {
                const mp = await Product_js_1.Product.findOne({
                    $or: [...(sku ? [{ sku }] : []), { slug: `${slug}-diy-kit` }, { slug }],
                    deleted_at: null,
                }).lean();
                if (mp) {
                    resolvedKit = {
                        id: Number(mp.id),
                        sku: mp.sku,
                        regular_price: mp.price,
                        discounted_price: mp.discounted_price,
                        stock_quantity: mp.stock_quantity,
                        primary_image: mp.image_url,
                    };
                }
            }
            catch { }
        }
        if (!resolvedKit) {
            resolvedKit = database_js_1.db.prepare(`
        SELECT p.id, p.sku, p.regular_price, p.discounted_price, p.stock_quantity,
               (SELECT image_url FROM product_images WHERE product_id = p.id ORDER BY is_primary DESC LIMIT 1) as primary_image
        FROM products p
        WHERE (p.sku = ? OR p.slug = ? OR p.slug = ?) AND p.deleted_at IS NULL
        LIMIT 1
      `).get(sku || '', `${slug}-diy-kit`, slug);
        }
    }
    const defaults = buildDefaultVariantSpecs(project, resolvedKit);
    const insertSqlite = database_js_1.db.prepare(`
    INSERT OR IGNORE INTO project_variants (
      variant_id, project_slug, project_title, variant_type, label, description,
      fulfillment_type, sku, price, price_paise, compare_at_price, stock_quantity,
      linked_product_id, image_url, resources_json, is_active
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
  `);
    for (const v of defaults) {
        try {
            insertSqlite.run(v.variant_id, v.project_slug, v.project_title, v.variant_type, v.label, v.description, v.fulfillment_type, v.sku, v.price, v.price_paise, v.compare_at_price, v.stock_quantity, v.linked_product_id, v.image_url, JSON.stringify(v.resources || []));
        }
        catch { }
        if ((0, database_js_2.isMongoConnected)()) {
            try {
                await ProjectVariant_js_1.ProjectVariant.updateOne({ variant_id: v.variant_id }, {
                    $setOnInsert: {
                        ...v,
                        is_active: true,
                    },
                }, { upsert: true });
            }
            catch { }
        }
    }
    return getVariantsForProject(slug);
}
async function getVariantsForProject(projectSlug, includeInactive = false) {
    const slug = String(projectSlug).toLowerCase().trim();
    const order = ['complete_kit', 'assembled_project', 'report_ppt', 'source_code', 'circuit_diagram'];
    if ((0, database_js_2.isMongoConnected)()) {
        try {
            const filter = { project_slug: slug };
            if (!includeInactive)
                filter.is_active = true;
            const docs = await ProjectVariant_js_1.ProjectVariant.find(filter).lean();
            if (docs.length > 0) {
                return docs
                    .map(mapMongoVariantDoc)
                    .sort((a, b) => order.indexOf(a.variant_type) - order.indexOf(b.variant_type));
            }
        }
        catch { }
    }
    const sql = includeInactive
        ? 'SELECT * FROM project_variants WHERE project_slug = ?'
        : 'SELECT * FROM project_variants WHERE project_slug = ? AND is_active = 1';
    const rows = database_js_1.db.prepare(sql).all(slug);
    return rows
        .map(mapSqliteVariantRow)
        .sort((a, b) => order.indexOf(a.variant_type) - order.indexOf(b.variant_type));
}
async function getProjectVariantById(variantId) {
    const id = String(variantId || '').trim();
    if (!id)
        return null;
    if ((0, database_js_2.isMongoConnected)()) {
        try {
            const doc = await ProjectVariant_js_1.ProjectVariant.findOne({ variant_id: id, is_active: true }).lean();
            if (doc)
                return mapMongoVariantDoc(doc);
        }
        catch { }
    }
    const row = database_js_1.db
        .prepare('SELECT * FROM project_variants WHERE variant_id = ? AND is_active = 1')
        .get(id);
    return row ? mapSqliteVariantRow(row) : null;
}
async function upsertProjectVariantRecord(variant) {
    const existing = database_js_1.db.prepare('SELECT * FROM project_variants WHERE variant_id = ?').get(variant.variant_id);
    const mongoExisting = (0, database_js_2.isMongoConnected)()
        ? await ProjectVariant_js_1.ProjectVariant.findOne({ variant_id: variant.variant_id }).lean()
        : null;
    const base = mongoExisting ? mapMongoVariantDoc(mongoExisting) : existing ? mapSqliteVariantRow(existing) : null;
    if (!base)
        return null;
    const nextPrice = variant.price !== undefined ? (0, billing_js_1.roundCurrency)(variant.price) : base.price;
    const next = {
        ...base,
        ...variant,
        price: nextPrice,
        price_paise: Math.round(nextPrice * 100),
    };
    database_js_1.db.prepare(`
    UPDATE project_variants SET
      label = ?,
      description = ?,
      price = ?,
      price_paise = ?,
      compare_at_price = ?,
      stock_quantity = ?,
      resources_json = ?,
      is_active = ?,
      updated_at = datetime('now')
    WHERE variant_id = ?
  `).run(next.label, next.description, next.price, next.price_paise, next.compare_at_price, next.stock_quantity, JSON.stringify(next.resources || []), next.is_active ? 1 : 0, next.variant_id);
    if ((0, database_js_2.isMongoConnected)()) {
        await ProjectVariant_js_1.ProjectVariant.findOneAndUpdate({ variant_id: next.variant_id }, {
            $set: {
                label: next.label,
                description: next.description,
                price: next.price,
                price_paise: next.price_paise,
                compare_at_price: next.compare_at_price,
                stock_quantity: next.stock_quantity,
                resources: next.resources,
                is_active: next.is_active,
            },
        }, { new: true });
    }
    return next;
}
