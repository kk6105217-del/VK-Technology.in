"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PROJECT_KITS_SETTING_KEY = void 0;
exports.resolveLocalCategoryId = resolveLocalCategoryId;
exports.ensureProjectKitProductsInSqlite = ensureProjectKitProductsInSqlite;
exports.ensureProjectKitProductsInMongo = ensureProjectKitProductsInMongo;
const database_js_1 = require("../database.js");
const database_js_2 = require("../config/database.js");
const Product_js_1 = require("../models/Product.js");
const Inventory_js_1 = require("../models/Inventory.js");
const WebsiteSetting_js_1 = require("../models/WebsiteSetting.js");
const projectKitProducts_js_1 = require("../config/projectKitProducts.js");
const events_js_1 = require("./events.js");
exports.PROJECT_KITS_SETTING_KEY = 'project_kits_seeded_v1';
const CATEGORY_FALLBACK_IDS = {
    'arduino-boards-and-kits': 1,
    'esp32-and-esp8266': 2,
    'raspberry-pi': 3,
    'iot-development-kits': 4,
    'sensors-and-modules': 5,
    'robotics-kits': 6,
    'drone-components': 7,
    'motors-and-motor-drivers': 8,
    'electronic-components': 9,
    'pcb-tools-and-accessories': 10,
    'power-supplies-and-batteries': 11,
    'communication-modules': 12,
    'ai-and-machine-learning-kits': 13,
    'student-diy-project-kits': 14,
    'cables-connectors-and-accessories': 15
};
function resolveLocalCategoryId(categorySlug) {
    try {
        const row = database_js_1.db.prepare('SELECT id FROM categories WHERE slug = ?').get(categorySlug);
        if (row?.id)
            return Number(row.id);
    }
    catch { }
    return CATEGORY_FALLBACK_IDS[categorySlug] || 14;
}
/**
 * Seeds the 12 DIY Electronics & Robotics Project Kit products into local SQLite
 * once (guarded by website_settings.project_kits_seeded_v1 so admin edits/deletes are preserved).
 */
function ensureProjectKitProductsInSqlite() {
    try {
        const flag = database_js_1.db.prepare('SELECT value FROM website_settings WHERE key = ?').get(exports.PROJECT_KITS_SETTING_KEY);
        if (flag?.value === 'true') {
            return 0;
        }
        let inserted = 0;
        const findExisting = database_js_1.db.prepare('SELECT id FROM products WHERE sku = ? OR slug = ?');
        const insertProduct = database_js_1.db.prepare(`
      INSERT INTO products (
        slug, name, sku, category_id, subcategory, short_description, description,
        regular_price, discounted_price, stock_quantity, brand, specifications_json,
        features_json, compatibility, package_contents_json, shipping_weight_grams,
        estimated_dispatch_days, is_featured, is_active, rating_avg, rating_count
      ) VALUES (
        ?, ?, ?, ?, ?, ?, ?,
        ?, ?, ?, ?, ?,
        ?, ?, ?, ?,
        ?, ?, 1, ?, ?
      )
    `);
        const insertImage = database_js_1.db.prepare(`
      INSERT INTO product_images (product_id, image_url, alt_text, sort_order, is_primary)
      VALUES (?, ?, ?, ?, ?)
    `);
        for (const kit of projectKitProducts_js_1.PROJECT_KIT_PRODUCTS) {
            const existing = findExisting.get(kit.sku, kit.slug);
            if (existing)
                continue;
            const categoryId = resolveLocalCategoryId(kit.category_slug);
            const res = insertProduct.run(kit.slug, kit.name, kit.sku, categoryId, kit.subcategory, kit.short_description, kit.description, kit.regular_price, kit.discounted_price, kit.stock_quantity, kit.brand, JSON.stringify(kit.specifications), JSON.stringify(kit.features), kit.compatibility, JSON.stringify(kit.package_contents), kit.shipping_weight_grams, kit.estimated_dispatch_days, kit.is_featured, kit.average_rating, kit.ratings_count);
            const newId = Number(res.lastInsertRowid);
            kit.images.forEach((url, idx) => {
                insertImage.run(newId, url, kit.name, idx, idx === 0 ? 1 : 0);
            });
            inserted++;
        }
        database_js_1.db.prepare('INSERT OR REPLACE INTO website_settings (key, value) VALUES (?, ?)').run(exports.PROJECT_KITS_SETTING_KEY, 'true');
        if (inserted > 0) {
            console.log(`[Catalog] Seeded ${inserted} DIY Project Kit products into SQLite.`);
            try {
                events_js_1.eventBroadcaster.broadcast('PRODUCT_CREATED', { count: inserted, source: 'project_kits_sqlite' });
            }
            catch { }
        }
        return inserted;
    }
    catch (err) {
        console.warn('[Catalog] SQLite project kit seeding warning:', err.message);
        return 0;
    }
}
/**
 * Seeds the 12 DIY Electronics & Robotics Project Kit products into MongoDB Atlas
 * once (guarded by MongoDB WebsiteSetting.project_kits_seeded_v1).
 */
async function ensureProjectKitProductsInMongo() {
    if (!(0, database_js_2.isMongoConnected)())
        return 0;
    try {
        // Ensure all existing MongoDB products have valid numeric IDs for hybrid SQLite compatibility
        const allExisting = await Product_js_1.Product.find({}).select('_id id sku').lean();
        let maxNumericId = allExisting.reduce((max, item) => {
            const num = Number(item.id);
            return !isNaN(num) && num > max ? num : max;
        }, 0);
        for (const item of allExisting) {
            if (item.id === undefined || item.id === null || isNaN(Number(item.id))) {
                maxNumericId += 1;
                await Product_js_1.Product.updateOne({ _id: item._id }, { $set: { id: maxNumericId } });
            }
        }
        const seededSetting = await WebsiteSetting_js_1.WebsiteSetting.findOne({ key: exports.PROJECT_KITS_SETTING_KEY }).lean();
        if (seededSetting?.value === 'true') {
            return 0;
        }
        let inserted = 0;
        for (const kit of projectKitProducts_js_1.PROJECT_KIT_PRODUCTS) {
            const existing = await Product_js_1.Product.findOne({ $or: [{ sku: kit.sku }, { slug: kit.slug }] }).lean();
            if (existing)
                continue;
            maxNumericId += 1;
            const categoryId = resolveLocalCategoryId(kit.category_slug);
            const discountPct = kit.regular_price > 0 && kit.discounted_price < kit.regular_price
                ? Math.round(((kit.regular_price - kit.discounted_price) / kit.regular_price) * 100)
                : 0;
            const created = await Product_js_1.Product.create({
                id: maxNumericId,
                name: kit.name,
                slug: kit.slug,
                sku: kit.sku,
                category_id: categoryId,
                category_slug: kit.category_slug,
                subcategory: kit.subcategory,
                brand: kit.brand,
                description: kit.description,
                short_description: kit.short_description,
                image_url: kit.images[0],
                images: kit.images.map((url, idx) => ({
                    url,
                    alt_text: kit.name,
                    sort_order: idx,
                    is_primary: idx === 0
                })),
                price: kit.regular_price,
                discounted_price: kit.discounted_price,
                discount_percent: discountPct,
                gst_rate: kit.gst_rate,
                hsn_code: kit.hsn_code,
                stock_quantity: kit.stock_quantity,
                min_stock_alert: 5,
                specifications: kit.specifications,
                features: kit.features,
                compatibility: kit.compatibility,
                package_contents: kit.package_contents,
                shipping_weight_grams: kit.shipping_weight_grams,
                estimated_dispatch_days: kit.estimated_dispatch_days,
                ratings_count: kit.ratings_count,
                average_rating: kit.average_rating,
                is_featured: Boolean(kit.is_featured),
                is_active: true,
                deleted_at: null
            });
            try {
                const invExists = await Inventory_js_1.Inventory.findOne({ $or: [{ product_id: maxNumericId }, { sku: kit.sku }] });
                if (!invExists) {
                    await Inventory_js_1.Inventory.create({
                        product_id: maxNumericId,
                        product_ref: created._id,
                        sku: kit.sku,
                        available_quantity: kit.stock_quantity,
                        reserved_quantity: 0,
                        sold_quantity: 0,
                        min_stock_alert: 5,
                        movements: [
                            {
                                movement_type: 'initial',
                                quantity_changed: kit.stock_quantity,
                                previous_stock: 0,
                                new_stock: kit.stock_quantity,
                                reference_type: 'PROJECT_KIT_SEED',
                                notes: 'Added 12 DIY Electronics & Robotics Project Kit products',
                                performed_by: 'System Seeder',
                                timestamp: new Date()
                            }
                        ]
                    });
                }
            }
            catch { }
            inserted++;
        }
        await WebsiteSetting_js_1.WebsiteSetting.findOneAndUpdate({ key: exports.PROJECT_KITS_SETTING_KEY }, { $set: { value: 'true' } }, { upsert: true });
        try {
            database_js_1.db.prepare('INSERT OR REPLACE INTO website_settings (key, value) VALUES (?, ?)').run(exports.PROJECT_KITS_SETTING_KEY, 'true');
        }
        catch { }
        if (inserted > 0) {
            console.log(`[MongoDB Atlas] Seeded ${inserted} DIY Project Kit products into central MongoDB catalog.`);
            try {
                events_js_1.eventBroadcaster.broadcast('PRODUCT_CREATED', { count: inserted, source: 'project_kits_mongo' });
            }
            catch { }
        }
        return inserted;
    }
    catch (err) {
        console.warn('[MongoDB Atlas] Project kit seeding warning:', err.message);
        return 0;
    }
}
