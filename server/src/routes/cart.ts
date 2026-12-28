import crypto from 'crypto';
import { Router, Response } from 'express';
import { db } from '../database.js';
import { optionalToken, authenticateToken, AuthenticatedRequest } from '../middleware/auth.js';
import { isMongoConnected } from '../config/database.js';
import { Cart as MongoCart } from '../models/Cart.js';
import { Product as MongoProduct } from '../models/Product.js';
import { setPrivateCacheControl } from '../utils/cache.js';
import {
  roundCurrency,
  getEffectiveUnitPrice,
  calculateCustomPrintPricing,
  calculateUnifiedOrderBilling
} from '../services/billing.js';
import {
  ALLOWED_INFILL_VALUES,
  ALLOWED_LAYER_HEIGHTS,
  ALLOWED_PRINT_QUALITIES,
  AllowedInfill,
  AllowedLayerHeight,
  AllowedPrintQuality,
  getPrintingEngineSettings,
  parseStlBuffer,
  sliceStlModel
} from '../services/stlSlicer.js';
import { getStlMetadata, readStlBuffer } from '../services/stlStorage.js';
import { getProjectVariantById } from '../services/projectVariantSeeder.js';

export const cartRouter = Router();

interface StoredCartProductRow {
  product_id: number;
  quantity: number;
}

interface StoredVariantCartRow {
  variant_id: string;
  project_slug: string;
  project_title: string;
  variant_type: string;
  label: string;
  sku: string;
  fulfillment_type: 'physical' | 'digital';
  price: number;
  quantity: number;
  image_url: string;
}

interface StoredCustomCartRow {
  custom_order_id: string;
  stl_file_id: string;
  stl_file_url: string;
  original_file_name: string;
  file_size: number;
  dimensions: {
    xMm: number;
    yMm: number;
    zMm: number;
    volumeCm3?: number;
    triangleCount?: number;
  };
  material: 'PLA';
  infill: AllowedInfill;
  layer_height: AllowedLayerHeight;
  print_quality: AllowedPrintQuality;
  estimated_weight: number;
  estimated_print_time_minutes: number;
  rate_per_gram: number;
  quantity: number;
  printing_subtotal: number;
}

function getIdentity(req: AuthenticatedRequest) {
  const userId = req.user?.id ? Number(req.user.id) : null;
  const rawGuestId = (req.headers['x-guest-id'] as string) || (req.query.guestId as string) || '';
  const guestId = rawGuestId && typeof rawGuestId === 'string' ? rawGuestId.trim().slice(0, 128) : null;
  return { userId, guestId };
}

function getMongoCartFilter(userId: number | null, guestId: string | null) {
  if (userId) {
    return { customer_id: userId };
  }
  return { session_id: guestId, $or: [{ customer_id: null }, { customer_id: { $exists: false } }] };
}

function getOrCreateSqliteCartId(userId: number | null, guestId: string | null): number | null {
  if (!userId && !guestId) return null;

  let cart: { id: number } | undefined;
  if (userId) {
    cart = db.prepare('SELECT id FROM carts WHERE user_id = ?').get(userId) as { id: number } | undefined;
  } else if (guestId) {
    cart = db.prepare('SELECT id FROM carts WHERE guest_id = ? AND user_id IS NULL').get(guestId) as { id: number } | undefined;
  }

  if (!cart) {
    const res = db.prepare('INSERT INTO carts (user_id, guest_id) VALUES (?, ?)').run(
      userId || null,
      userId ? null : guestId
    );
    return Number(res.lastInsertRowid);
  }
  return cart.id;
}

function readSqliteRawCart(userId: number | null, guestId: string | null): {
  items: StoredCartProductRow[];
  customItems: StoredCustomCartRow[];
  variantItems: StoredVariantCartRow[];
} {
  if (!userId && !guestId) return { items: [], customItems: [], variantItems: [] };

  let cart: { id: number } | undefined;
  if (userId) {
    cart = db.prepare('SELECT id FROM carts WHERE user_id = ?').get(userId) as { id: number } | undefined;
  } else if (guestId) {
    cart = db.prepare('SELECT id FROM carts WHERE guest_id = ? AND user_id IS NULL').get(guestId) as { id: number } | undefined;
  }
  if (!cart) return { items: [], customItems: [], variantItems: [] };

  const productRows = db
    .prepare('SELECT product_id, quantity FROM cart_items WHERE cart_id = ? ORDER BY id ASC')
    .all(cart.id) as Array<{ product_id: number; quantity: number }>;

  const customRows = db
    .prepare('SELECT * FROM custom_cart_items WHERE cart_id = ? ORDER BY id ASC')
    .all(cart.id) as any[];

  const variantRows = db
    .prepare('SELECT * FROM cart_variant_items WHERE cart_id = ? ORDER BY id ASC')
    .all(cart.id) as any[];

  const customItems: StoredCustomCartRow[] = customRows.map((r) => {
    let dims: any = { xMm: 0, yMm: 0, zMm: 0 };
    try {
      dims = JSON.parse(r.dimensions_json || '{}');
    } catch {}
    return {
      custom_order_id: r.custom_order_id,
      stl_file_id: r.stl_file_id,
      stl_file_url: r.stl_file_url,
      original_file_name: r.original_file_name,
      file_size: Number(r.file_size || 0),
      dimensions: {
        xMm: Number(dims.xMm || 0),
        yMm: Number(dims.yMm || 0),
        zMm: Number(dims.zMm || 0),
        volumeCm3: dims.volumeCm3 !== undefined ? Number(dims.volumeCm3) : undefined,
        triangleCount: dims.triangleCount !== undefined ? Number(dims.triangleCount) : undefined,
      },
      material: 'PLA',
      infill: Number(r.infill || 20) as AllowedInfill,
      layer_height: Number(r.layer_height || 0.2) as AllowedLayerHeight,
      print_quality: (r.print_quality || 'Standard') as AllowedPrintQuality,
      estimated_weight: Number(r.estimated_weight || 0),
      estimated_print_time_minutes: Number(r.estimated_print_time_minutes || 0),
      rate_per_gram: Number(r.rate_per_gram || 10),
      quantity: Math.max(1, Math.floor(Number(r.quantity || 1))),
      printing_subtotal: roundCurrency(Number(r.printing_subtotal || 0)),
    };
  });

  const variantItems: StoredVariantCartRow[] = variantRows.map((v) => ({
    variant_id: String(v.variant_id),
    project_slug: String(v.project_slug),
    project_title: String(v.project_title),
    variant_type: String(v.variant_type),
    label: String(v.label),
    sku: String(v.sku),
    fulfillment_type: v.fulfillment_type === 'digital' ? 'digital' : 'physical',
    price: roundCurrency(Number(v.price || 0)),
    quantity: v.fulfillment_type === 'digital' ? 1 : Math.max(1, Math.floor(Number(v.quantity || 1))),
    image_url: v.image_url || '',
  }));

  return {
    items: productRows.map((p) => ({
      product_id: Number(p.product_id),
      quantity: Math.max(1, Math.floor(Number(p.quantity || 1))),
    })),
    customItems,
    variantItems,
  };
}

function writeSqliteRawCart(
  userId: number | null,
  guestId: string | null,
  items: StoredCartProductRow[],
  customItems: StoredCustomCartRow[],
  variantItems: StoredVariantCartRow[] = []
) {
  const cartId = getOrCreateSqliteCartId(userId, guestId);
  if (!cartId) return;

  db.exec('BEGIN');
  try {
    db.prepare('DELETE FROM cart_items WHERE cart_id = ?').run(cartId);
    const insertProd = db.prepare(
      'INSERT INTO cart_items (cart_id, product_id, quantity) VALUES (?, ?, ?)'
    );
    for (const item of items) {
      // Ensure FK exists in SQLite before inserting or skip if missing locally (Mongo handles cross-instance)
      const exists = db.prepare('SELECT id FROM products WHERE id = ?').get(item.product_id);
      if (exists) {
        insertProd.run(cartId, item.product_id, item.quantity);
      }
    }

    db.prepare('DELETE FROM custom_cart_items WHERE cart_id = ?').run(cartId);
    const insertCustom = db.prepare(`
      INSERT INTO custom_cart_items (
        cart_id, custom_order_id, stl_file_id, stl_file_url, original_file_name, file_size,
        dimensions_json, material, infill, layer_height, print_quality,
        estimated_weight, estimated_print_time_minutes, rate_per_gram, quantity, printing_subtotal
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    for (const c of customItems) {
      insertCustom.run(
        cartId,
        c.custom_order_id,
        c.stl_file_id,
        c.stl_file_url,
        c.original_file_name,
        c.file_size,
        JSON.stringify(c.dimensions || {}),
        'PLA',
        c.infill,
        c.layer_height,
        c.print_quality,
        c.estimated_weight,
        c.estimated_print_time_minutes || 0,
        c.rate_per_gram,
        c.quantity,
        c.printing_subtotal
      );
    }

    db.prepare('DELETE FROM cart_variant_items WHERE cart_id = ?').run(cartId);
    const insertVariant = db.prepare(`
      INSERT INTO cart_variant_items (
        cart_id, variant_id, project_slug, project_title, variant_type,
        label, sku, fulfillment_type, price, quantity, image_url
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const v of variantItems) {
      insertVariant.run(
        cartId,
        v.variant_id,
        v.project_slug,
        v.project_title,
        v.variant_type,
        v.label,
        v.sku,
        v.fulfillment_type,
        v.price,
        v.fulfillment_type === 'digital' ? 1 : v.quantity,
        v.image_url || ''
      );
    }

    db.prepare('UPDATE carts SET updated_at = datetime(\'now\') WHERE id = ?').run(cartId);
    db.exec('COMMIT');
  } catch (err) {
    try { db.exec('ROLLBACK'); } catch {}
    throw err;
  }
}

async function loadRawCart(userId: number | null, guestId: string | null): Promise<{
  items: StoredCartProductRow[];
  customItems: StoredCustomCartRow[];
  variantItems: StoredVariantCartRow[];
}> {
  if (!userId && !guestId) return { items: [], customItems: [], variantItems: [] };

  if (isMongoConnected()) {
    try {
      const mongoDoc = await MongoCart.findOne(getMongoCartFilter(userId, guestId)).lean();
      if (mongoDoc) {
        const items: StoredCartProductRow[] = Array.isArray(mongoDoc.items)
          ? mongoDoc.items.map((it: any) => ({
              product_id: Number(it.product_id),
              quantity: Math.max(1, Math.floor(Number(it.quantity || 1))),
            }))
          : [];
        const customItems: StoredCustomCartRow[] = Array.isArray(mongoDoc.custom_items)
          ? mongoDoc.custom_items.map((c: any) => ({
              custom_order_id: c.custom_order_id,
              stl_file_id: c.stl_file_id,
              stl_file_url: c.stl_file_url,
              original_file_name: c.original_file_name,
              file_size: Number(c.file_size || 0),
              dimensions: c.dimensions || { xMm: 0, yMm: 0, zMm: 0 },
              material: 'PLA',
              infill: Number(c.infill || 20) as AllowedInfill,
              layer_height: Number(c.layer_height || 0.2) as AllowedLayerHeight,
              print_quality: (c.print_quality || 'Standard') as AllowedPrintQuality,
              estimated_weight: Number(c.estimated_weight || 0),
              estimated_print_time_minutes: Number(c.estimated_print_time_minutes || 0),
              rate_per_gram: Number(c.rate_per_gram || 10),
              quantity: Math.max(1, Math.floor(Number(c.quantity || 1))),
              printing_subtotal: roundCurrency(Number(c.printing_subtotal || 0)),
            }))
          : [];
        const variantItems: StoredVariantCartRow[] = Array.isArray((mongoDoc as any).variant_items)
          ? (mongoDoc as any).variant_items.map((v: any) => ({
              variant_id: String(v.variant_id),
              project_slug: String(v.project_slug),
              project_title: String(v.project_title),
              variant_type: String(v.variant_type),
              label: String(v.label),
              sku: String(v.sku),
              fulfillment_type: v.fulfillment_type === 'digital' ? 'digital' : 'physical',
              price: roundCurrency(Number(v.price || 0)),
              quantity: v.fulfillment_type === 'digital' ? 1 : Math.max(1, Math.floor(Number(v.quantity || 1))),
              image_url: v.image_url || '',
            }))
          : [];

        writeSqliteRawCart(userId, guestId, items, customItems, variantItems);
        return { items, customItems, variantItems };
      }

      // First-time migration from SQLite if Mongo cart doc does not exist yet
      const sqliteCart = readSqliteRawCart(userId, guestId);
      if (sqliteCart.items.length > 0 || sqliteCart.customItems.length > 0 || sqliteCart.variantItems.length > 0) {
        await persistRawCart(userId, guestId, sqliteCart.items, sqliteCart.customItems, sqliteCart.variantItems);
      }
      return sqliteCart;
    } catch (err: any) {
      console.warn('[Cart] Mongo read fallback to SQLite:', err.message);
    }
  }

  return readSqliteRawCart(userId, guestId);
}

async function persistRawCart(
  userId: number | null,
  guestId: string | null,
  items: StoredCartProductRow[],
  customItems: StoredCustomCartRow[],
  variantItems: StoredVariantCartRow[] = []
): Promise<void> {
  if (!userId && !guestId) return;

  // Deduplicate products deterministically by product_id
  const dedupMap = new Map<number, number>();
  for (const row of items) {
    const pid = Number(row.product_id);
    const qty = Math.floor(Number(row.quantity));
    if (Number.isInteger(pid) && pid > 0 && Number.isInteger(qty) && qty > 0) {
      dedupMap.set(pid, (dedupMap.get(pid) || 0) + qty);
    }
  }
  const cleanItems: StoredCartProductRow[] = Array.from(dedupMap.entries()).map(([product_id, quantity]) => ({
    product_id,
    quantity,
  }));

  // Deduplicate custom items by custom_order_id
  const customMap = new Map<string, StoredCustomCartRow>();
  for (const c of customItems) {
    if (c.custom_order_id && c.stl_file_id && c.quantity >= 1) {
      customMap.set(c.custom_order_id, c);
    }
  }
  const cleanCustomItems = Array.from(customMap.values());

  // Deduplicate project variants by variant_id
  const variantMap = new Map<string, StoredVariantCartRow>();
  for (const v of variantItems) {
    if (v.variant_id && v.quantity >= 1) {
      variantMap.set(v.variant_id, {
        ...v,
        quantity: v.fulfillment_type === 'digital' ? 1 : Math.max(1, Math.floor(v.quantity)),
      });
    }
  }
  const cleanVariantItems = Array.from(variantMap.values());

  writeSqliteRawCart(userId, guestId, cleanItems, cleanCustomItems, cleanVariantItems);

  if (isMongoConnected()) {
    try {
      await MongoCart.findOneAndUpdate(
        getMongoCartFilter(userId, guestId),
        {
          $set: {
            ...(userId ? { customer_id: userId, session_id: null } : { session_id: guestId, customer_id: null }),
            items: cleanItems.map((i) => ({ product_id: i.product_id, quantity: i.quantity, added_at: new Date() })),
            custom_items: cleanCustomItems.map((c) => ({ ...c, added_at: new Date() })),
            variant_items: cleanVariantItems.map((v) => ({ ...v, added_at: new Date() })),
          },
        },
        { upsert: true, new: true }
      );
    } catch (err: any) {
      console.warn('[Cart] Mongo persist warning:', err.message);
    }
  }
}

async function resolveActiveProduct(productId: number) {
  let mongoProd: any = null;
  if (isMongoConnected()) {
    try {
      mongoProd = await MongoProduct.findOne({ id: productId }).lean();
      if (mongoProd && (!mongoProd.is_active || mongoProd.deleted_at)) {
        return null;
      }
    } catch {}
  }

  const sqliteProd = db
    .prepare(`
      SELECT p.id, p.name, p.slug, p.sku, p.regular_price, p.discounted_price,
             p.stock_quantity, p.is_active, p.deleted_at,
             COALESCE(
               (SELECT image_url FROM product_images WHERE product_id = p.id ORDER BY is_primary DESC, sort_order ASC LIMIT 1),
               ''
             ) as image_url
      FROM products p
      WHERE p.id = ?
    `)
    .get(productId) as any;

  if (sqliteProd && sqliteProd.is_active && !sqliteProd.deleted_at) {
    const regPrice = mongoProd ? Number(mongoProd.price) : Number(sqliteProd.regular_price);
    const discPrice = mongoProd ? mongoProd.discounted_price : sqliteProd.discounted_price;
    const stockQty = mongoProd ? Number(mongoProd.stock_quantity ?? sqliteProd.stock_quantity) : Number(sqliteProd.stock_quantity);
    return {
      product_id: Number(sqliteProd.id),
      name: mongoProd?.name || sqliteProd.name,
      slug: mongoProd?.slug || sqliteProd.slug,
      sku: mongoProd?.sku || sqliteProd.sku,
      regular_price: roundCurrency(regPrice),
      discounted_price: discPrice !== null && discPrice !== undefined && Number(discPrice) > 0 ? roundCurrency(Number(discPrice)) : null,
      stock_quantity: Math.max(0, Math.floor(stockQty)),
      image_url: mongoProd?.image_url || sqliteProd.image_url || '',
    };
  }

  if (mongoProd && mongoProd.is_active && !mongoProd.deleted_at) {
    return {
      product_id: Number(mongoProd.id),
      name: mongoProd.name,
      slug: mongoProd.slug,
      sku: mongoProd.sku,
      regular_price: roundCurrency(Number(mongoProd.price)),
      discounted_price:
        mongoProd.discounted_price !== null && mongoProd.discounted_price !== undefined && Number(mongoProd.discounted_price) > 0
          ? roundCurrency(Number(mongoProd.discounted_price))
          : null,
      stock_quantity: Math.max(0, Math.floor(Number(mongoProd.stock_quantity || 0))),
      image_url: mongoProd.image_url || '',
    };
  }

  return null;
}

async function buildFullCartPayload(userId: number | null, guestId: string | null) {
  if (!userId && !guestId) {
    return {
      items: [],
      custom_items: [],
      variant_items: [],
      subtotal: 0,
      product_subtotal: 0,
      custom_print_subtotal: 0,
      variant_subtotal: 0,
      is_digital_only: false,
      requires_physical_shipping: false,
      item_count: 0,
      shipping_fee: 0,
      free_shipping_threshold: 999,
    };
  }

  const raw = await loadRawCart(userId, guestId);
  const resolvedItems: any[] = [];
  const validRawItems: StoredCartProductRow[] = [];
  let dirty = false;

  for (const row of raw.items) {
    const product = await resolveActiveProduct(row.product_id);
    if (!product) {
      dirty = true;
      continue;
    }

    const qty = product.stock_quantity > 0 ? Math.min(row.quantity, product.stock_quantity) : row.quantity;
    if (qty !== row.quantity) dirty = true;

    const unitPrice = getEffectiveUnitPrice(product.regular_price, product.discounted_price);
    const total = roundCurrency(unitPrice * qty);

    validRawItems.push({ product_id: product.product_id, quantity: qty });
    resolvedItems.push({
      product_id: product.product_id,
      name: product.name,
      slug: product.slug,
      sku: product.sku,
      price: unitPrice,
      regular_price: product.regular_price,
      discounted_price: product.discounted_price,
      stock_quantity: product.stock_quantity,
      quantity: qty,
      image_url: product.image_url,
      total,
    });
  }

  // Recompute custom printing items against active ₹/gram rate so pricing cannot go stale or be forged
  const settings = await getPrintingEngineSettings();
  const resolvedCustomItems: StoredCustomCartRow[] = raw.customItems.map((c) => {
    const pricing = calculateCustomPrintPricing(c.estimated_weight, c.quantity, settings.ratePerGram);
    if (c.rate_per_gram !== pricing.ratePerGram || c.printing_subtotal !== pricing.printingSubtotal) {
      dirty = true;
    }
    return {
      ...c,
      material: 'PLA',
      rate_per_gram: pricing.ratePerGram,
      quantity: pricing.quantity,
      printing_subtotal: pricing.printingSubtotal,
    };
  });

  // Resolve and verify project variants strictly against server DB prices & stock
  const resolvedVariantItems: Array<StoredVariantCartRow & { total: number; stock_quantity: number }> = [];
  const validRawVariantItems: StoredVariantCartRow[] = [];
  for (const vRow of raw.variantItems || []) {
    const v = await getProjectVariantById(vRow.variant_id);
    if (!v || !v.is_active) {
      dirty = true;
      continue;
    }
    const qty =
      v.fulfillment_type === 'digital'
        ? 1
        : v.stock_quantity > 0
          ? Math.min(Math.max(1, vRow.quantity), v.stock_quantity)
          : Math.max(1, vRow.quantity);
    if (qty !== vRow.quantity || v.price !== vRow.price) dirty = true;

    const total = roundCurrency(v.price * qty);
    const cleanRow: StoredVariantCartRow = {
      variant_id: v.variant_id,
      project_slug: v.project_slug,
      project_title: v.project_title,
      variant_type: v.variant_type,
      label: v.label,
      sku: v.sku,
      fulfillment_type: v.fulfillment_type,
      price: v.price,
      quantity: qty,
      image_url: v.image_url,
    };
    validRawVariantItems.push(cleanRow);
    resolvedVariantItems.push({
      ...cleanRow,
      stock_quantity: v.stock_quantity,
      total,
    });
  }

  if (dirty) {
    await persistRawCart(userId, guestId, validRawItems, resolvedCustomItems, validRawVariantItems);
  }

  const hasPhysicalItems =
    resolvedItems.length > 0 ||
    resolvedCustomItems.length > 0 ||
    resolvedVariantItems.some((v) => v.fulfillment_type === 'physical');
  const totalLines = resolvedItems.length + resolvedCustomItems.length + resolvedVariantItems.length;
  const isDigitalOnly = totalLines > 0 && !hasPhysicalItems;

  const billing = calculateUnifiedOrderBilling({
    productItemSubtotals: resolvedItems.map((i) => i.total),
    customPrintSubtotals: resolvedCustomItems.map((c) => c.printing_subtotal),
    variantItemSubtotals: resolvedVariantItems.map((v) => v.total),
    hasPhysicalItems,
  });

  const itemCount =
    resolvedItems.reduce((sum, i) => sum + i.quantity, 0) +
    resolvedCustomItems.reduce((sum, c) => sum + c.quantity, 0) +
    resolvedVariantItems.reduce((sum, v) => sum + v.quantity, 0);

  return {
    items: resolvedItems,
    custom_items: resolvedCustomItems,
    variant_items: resolvedVariantItems,
    subtotal: billing.subtotal,
    product_subtotal: billing.productSubtotal,
    custom_print_subtotal: billing.customPrintSubtotal,
    variant_subtotal: billing.variantSubtotal,
    is_digital_only: isDigitalOnly,
    requires_physical_shipping: hasPhysicalItems,
    item_count: itemCount,
    shipping_fee: billing.baseShipping,
    free_shipping_threshold: 999,
  };
}

function validateCustomConfigInput(body: any) {
  const material = String(body?.material || 'PLA').toUpperCase();
  if (material !== 'PLA') {
    throw new Error('Only PLA material is supported for Custom 3D Printing.');
  }

  const infill = Number(body?.infill ?? 20) as AllowedInfill;
  if (!ALLOWED_INFILL_VALUES.includes(infill)) {
    throw new Error(`Invalid infill percentage. Allowed values: ${ALLOWED_INFILL_VALUES.join(', ')}%`);
  }

  const layerHeight = Number(body?.layerHeight ?? body?.layer_height ?? 0.2) as AllowedLayerHeight;
  if (!ALLOWED_LAYER_HEIGHTS.includes(layerHeight)) {
    throw new Error(`Invalid layer height. Allowed values: ${ALLOWED_LAYER_HEIGHTS.join(', ')} mm`);
  }

  const printQuality = (body?.printQuality || body?.print_quality || 'Standard') as AllowedPrintQuality;
  if (!ALLOWED_PRINT_QUALITIES.includes(printQuality)) {
    throw new Error(`Invalid print quality. Allowed values: ${ALLOWED_PRINT_QUALITIES.join(', ')}`);
  }

  const quantity = Number(body?.quantity ?? 1);
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 1000) {
    throw new Error('Quantity must be a whole number between 1 and 1000.');
  }

  return { material: 'PLA' as const, infill, layerHeight, printQuality, quantity };
}

// Get current cart (regular products + custom 3D printing items)
cartRouter.get('/', optionalToken, async (req: AuthenticatedRequest, res: Response) => {
  try {
    setPrivateCacheControl(res);
    const { userId, guestId } = getIdentity(req);
    const payload = await buildFullCartPayload(userId, guestId);
    res.json(payload);
  } catch (error: any) {
    res.status(500).json({ error: 'Failed to retrieve cart.' });
  }
});

// Add standard product to cart (prevents duplicate product rows, enforces server pricing & stock)
cartRouter.post('/items', optionalToken, async (req: AuthenticatedRequest, res: Response) => {
  try {
    setPrivateCacheControl(res);
    const { userId, guestId } = getIdentity(req);
    if (!userId && !guestId) {
      res.status(400).json({ error: 'Missing user authentication or guest ID header.' });
      return;
    }

    const productId = Number(req.body?.product_id);
    const addQty = Number(req.body?.quantity ?? 1);

    if (!Number.isInteger(productId) || productId <= 0) {
      res.status(400).json({ error: 'Valid positive integer product_id is required.' });
      return;
    }
    if (!Number.isInteger(addQty) || addQty < 1 || addQty > 500) {
      res.status(400).json({ error: 'Quantity must be a positive integer.' });
      return;
    }

    const product = await resolveActiveProduct(productId);
    if (!product) {
      res.status(404).json({ error: 'Product not found or currently unavailable.' });
      return;
    }
    if (product.stock_quantity < 1) {
      res.status(400).json({ error: `${product.name} is currently out of stock.` });
      return;
    }

    const raw = await loadRawCart(userId, guestId);
    const existingIdx = raw.items.findIndex((i) => i.product_id === productId);
    const currentQty = existingIdx >= 0 ? raw.items[existingIdx].quantity : 0;
    const nextQty = currentQty + addQty;

    if (nextQty > product.stock_quantity) {
      res.status(400).json({
        error: `Only ${product.stock_quantity} unit(s) of ${product.name} available in stock.`
      });
      return;
    }

    if (existingIdx >= 0) {
      raw.items[existingIdx].quantity = nextQty;
    } else {
      raw.items.push({ product_id: productId, quantity: nextQty });
    }

    await persistRawCart(userId, guestId, raw.items, raw.customItems, raw.variantItems);
    const payload = await buildFullCartPayload(userId, guestId);
    res.json({ message: 'Item added to cart', ...payload });
  } catch (error: any) {
    res.status(500).json({ error: 'Failed to add item to cart.' });
  }
});

// Update item quantity
async function handleUpdateCartItem(req: AuthenticatedRequest, res: Response) {
  try {
    setPrivateCacheControl(res);
    const { userId, guestId } = getIdentity(req);
    if (!userId && !guestId) {
      res.status(400).json({ error: 'Session identifier required.' });
      return;
    }

    const productId = Number(req.params.productId ?? req.body?.product_id);
    const quantity = Number(req.body?.quantity);

    if (!Number.isInteger(productId) || productId <= 0) {
      res.status(400).json({ error: 'Valid product_id is required.' });
      return;
    }
    if (!Number.isInteger(quantity) || quantity < 0 || quantity > 500) {
      res.status(400).json({ error: 'Valid integer quantity >= 0 is required.' });
      return;
    }

    const raw = await loadRawCart(userId, guestId);

    if (quantity === 0) {
      raw.items = raw.items.filter((i) => i.product_id !== productId);
    } else {
      const product = await resolveActiveProduct(productId);
      if (!product) {
        res.status(404).json({ error: 'Product not found.' });
        return;
      }
      if (quantity > product.stock_quantity) {
        res.status(400).json({
          error: `Only ${product.stock_quantity} unit(s) available in stock.`
        });
        return;
      }
      const existingIdx = raw.items.findIndex((i) => i.product_id === productId);
      if (existingIdx >= 0) {
        raw.items[existingIdx].quantity = quantity;
      } else {
        raw.items.push({ product_id: productId, quantity });
      }
    }

    await persistRawCart(userId, guestId, raw.items, raw.customItems, raw.variantItems);
    const payload = await buildFullCartPayload(userId, guestId);
    res.json({ message: 'Cart updated', ...payload });
  } catch (error: any) {
    res.status(500).json({ error: 'Failed to update cart.' });
  }
}

cartRouter.put('/items/:productId', optionalToken, handleUpdateCartItem);
cartRouter.put('/items', optionalToken, handleUpdateCartItem);

// Remove ONLY the selected standard product from cart
cartRouter.delete('/items/:productId', optionalToken, async (req: AuthenticatedRequest, res: Response) => {
  try {
    setPrivateCacheControl(res);
    const { userId, guestId } = getIdentity(req);
    if (!userId && !guestId) {
      res.status(400).json({ error: 'Session identifier required.' });
      return;
    }

    const productId = Number(req.params.productId);
    if (!Number.isInteger(productId) || productId <= 0) {
      res.status(400).json({ error: 'Valid product_id is required.' });
      return;
    }

    const raw = await loadRawCart(userId, guestId);
    raw.items = raw.items.filter((i) => i.product_id !== productId);
    await persistRawCart(userId, guestId, raw.items, raw.customItems, raw.variantItems);

    const payload = await buildFullCartPayload(userId, guestId);
    res.json({ message: 'Item removed from cart', ...payload });
  } catch (error: any) {
    res.status(500).json({ error: 'Failed to remove item.' });
  }
});

// Add custom 3D printing item to cart (strictly computes weight & ₹10/g price on server)
cartRouter.post('/custom-items', optionalToken, async (req: AuthenticatedRequest, res: Response) => {
  try {
    setPrivateCacheControl(res);
    const { userId, guestId } = getIdentity(req);
    if (!userId && !guestId) {
      res.status(400).json({ error: 'Session identifier required.' });
      return;
    }

    const stlFileId = String(req.body?.stlFileId || '').trim();
    if (!stlFileId) {
      res.status(400).json({ error: 'stlFileId is required to add a custom 3D print.' });
      return;
    }

    let cfg;
    try {
      cfg = validateCustomConfigInput(req.body);
    } catch (valErr: any) {
      res.status(400).json({ error: valErr.message });
      return;
    }

    const meta = await getStlMetadata(stlFileId);
    if (!meta) {
      res.status(404).json({ error: 'Uploaded STL model not found or expired. Please upload again.' });
      return;
    }

    // Verify ownership if STL was bound to a user or guest
    if (meta.userId && userId && meta.userId !== userId && req.user?.role !== 'SUPER_ADMIN' && req.user?.role !== 'admin') {
      res.status(403).json({ error: 'Access denied to this STL file.' });
      return;
    }
    if (!userId && meta.guestId && guestId && meta.guestId !== guestId) {
      res.status(403).json({ error: 'Access denied to this STL file.' });
      return;
    }

    const stlBuffer = await readStlBuffer(stlFileId);
    if (!stlBuffer) {
      res.status(404).json({ error: 'STL binary data could not be loaded. Please upload the STL file again.' });
      return;
    }

    const parsedMesh = parseStlBuffer(stlBuffer);
    const settings = await getPrintingEngineSettings();
    const sliceRes = await sliceStlModel(stlBuffer, {
      material: 'PLA',
      infill: cfg.infill,
      layerHeight: cfg.layerHeight,
      printQuality: cfg.printQuality,
    }, parsedMesh);

    const pricing = calculateCustomPrintPricing(
      sliceRes.estimatedWeightGrams,
      cfg.quantity,
      settings.ratePerGram
    );

    const customOrderId = `3DP-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    const addedItem: StoredCustomCartRow = {
      custom_order_id: customOrderId,
      stl_file_id: stlFileId,
      stl_file_url: `/api/custom-3d-printing/files/${stlFileId}`,
      original_file_name: meta.originalFileName,
      file_size: meta.fileSize,
      dimensions: {
        xMm: parsedMesh.dimensions.xMm,
        yMm: parsedMesh.dimensions.yMm,
        zMm: parsedMesh.dimensions.zMm,
        volumeCm3: parsedMesh.dimensions.volumeCm3,
        triangleCount: parsedMesh.dimensions.triangleCount,
      },
      material: 'PLA',
      infill: cfg.infill,
      layer_height: cfg.layerHeight,
      print_quality: cfg.printQuality,
      estimated_weight: pricing.estimatedWeightPerPieceGrams,
      estimated_print_time_minutes: sliceRes.estimatedPrintTimeMinutes,
      rate_per_gram: pricing.ratePerGram,
      quantity: pricing.quantity,
      printing_subtotal: pricing.printingSubtotal,
    };

    const raw = await loadRawCart(userId, guestId);
    raw.customItems.push(addedItem);
    await persistRawCart(userId, guestId, raw.items, raw.customItems, raw.variantItems);

    const payload = await buildFullCartPayload(userId, guestId);
    res.status(201).json({
      message: 'Custom 3D print added to cart',
      added_custom_item: addedItem,
      ...payload,
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to add custom 3D print to cart.' });
  }
});

// Edit custom 3D printing item configuration or quantity in cart
cartRouter.put('/custom-items/:customOrderId', optionalToken, async (req: AuthenticatedRequest, res: Response) => {
  try {
    setPrivateCacheControl(res);
    const { userId, guestId } = getIdentity(req);
    if (!userId && !guestId) {
      res.status(400).json({ error: 'Session identifier required.' });
      return;
    }

    const customOrderId = String(req.params.customOrderId || '').trim();
    const raw = await loadRawCart(userId, guestId);
    const idx = raw.customItems.findIndex((c) => c.custom_order_id === customOrderId);
    if (idx < 0) {
      res.status(404).json({ error: 'Custom 3D print item not found in cart.' });
      return;
    }

    if (req.body?.quantity !== undefined && Number(req.body.quantity) <= 0) {
      raw.customItems.splice(idx, 1);
      await persistRawCart(userId, guestId, raw.items, raw.customItems, raw.variantItems);
      const payload = await buildFullCartPayload(userId, guestId);
      res.json({ message: 'Custom 3D print removed from cart', ...payload });
      return;
    }

    const existing = raw.customItems[idx];
    let cfg;
    try {
      cfg = validateCustomConfigInput({
        material: req.body?.material ?? existing.material,
        infill: req.body?.infill ?? existing.infill,
        layerHeight: req.body?.layerHeight ?? req.body?.layer_height ?? existing.layer_height,
        printQuality: req.body?.printQuality ?? req.body?.print_quality ?? existing.print_quality,
        quantity: req.body?.quantity ?? existing.quantity,
      });
    } catch (valErr: any) {
      res.status(400).json({ error: valErr.message });
      return;
    }

    const settingsChanged =
      cfg.infill !== existing.infill ||
      cfg.layerHeight !== existing.layer_height ||
      cfg.printQuality !== existing.print_quality;

    let estimatedWeight = existing.estimated_weight;
    let estimatedTime = existing.estimated_print_time_minutes;

    if (settingsChanged) {
      const stlBuffer = await readStlBuffer(existing.stl_file_id);
      if (!stlBuffer) {
        res.status(404).json({ error: 'STL binary unavailable for re-slicing.' });
        return;
      }
      const sliceRes = await sliceStlModel(stlBuffer, {
        material: 'PLA',
        infill: cfg.infill,
        layerHeight: cfg.layerHeight,
        printQuality: cfg.printQuality,
      });
      estimatedWeight = sliceRes.estimatedWeightGrams;
      estimatedTime = sliceRes.estimatedPrintTimeMinutes;
    }

    const settings = await getPrintingEngineSettings();
    const pricing = calculateCustomPrintPricing(estimatedWeight, cfg.quantity, settings.ratePerGram);

    raw.customItems[idx] = {
      ...existing,
      material: 'PLA',
      infill: cfg.infill,
      layer_height: cfg.layerHeight,
      print_quality: cfg.printQuality,
      estimated_weight: pricing.estimatedWeightPerPieceGrams,
      estimated_print_time_minutes: estimatedTime,
      rate_per_gram: pricing.ratePerGram,
      quantity: pricing.quantity,
      printing_subtotal: pricing.printingSubtotal,
    };

    await persistRawCart(userId, guestId, raw.items, raw.customItems, raw.variantItems);
    const payload = await buildFullCartPayload(userId, guestId);
    res.json({ message: 'Custom 3D print updated', ...payload });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to update custom 3D print.' });
  }
});

// Remove ONLY selected custom 3D print from cart
cartRouter.delete('/custom-items/:customOrderId', optionalToken, async (req: AuthenticatedRequest, res: Response) => {
  try {
    setPrivateCacheControl(res);
    const { userId, guestId } = getIdentity(req);
    if (!userId && !guestId) {
      res.status(400).json({ error: 'Session identifier required.' });
      return;
    }

    const customOrderId = String(req.params.customOrderId || '').trim();
    const raw = await loadRawCart(userId, guestId);
    raw.customItems = raw.customItems.filter((c) => c.custom_order_id !== customOrderId);
    await persistRawCart(userId, guestId, raw.items, raw.customItems, raw.variantItems);

    const payload = await buildFullCartPayload(userId, guestId);
    res.json({ message: 'Custom 3D print removed from cart', ...payload });
  } catch (error: any) {
    res.status(500).json({ error: 'Failed to remove custom 3D print.' });
  }
});

// Add project purchase variant (kit, assembled model, report/PPT, source code, circuit diagram)
cartRouter.post('/variants', optionalToken, async (req: AuthenticatedRequest, res: Response) => {
  try {
    setPrivateCacheControl(res);
    const { userId, guestId } = getIdentity(req);
    if (!userId && !guestId) {
      res.status(400).json({ error: 'Session identifier required.' });
      return;
    }

    const variantId = String(req.body?.variant_id || '').trim();
    const addQty = Math.floor(Number(req.body?.quantity ?? 1));
    if (!variantId) {
      res.status(400).json({ error: 'variant_id is required.' });
      return;
    }
    if (!Number.isInteger(addQty) || addQty < 1 || addQty > 100) {
      res.status(400).json({ error: 'Quantity must be a positive integer.' });
      return;
    }

    const variant = await getProjectVariantById(variantId);
    if (!variant || !variant.is_active) {
      res.status(404).json({ error: 'Project option not found or currently unavailable.' });
      return;
    }

    if (variant.fulfillment_type === 'physical' && variant.stock_quantity < 1) {
      res.status(400).json({ error: `${variant.label} is currently out of stock.` });
      return;
    }

    const raw = await loadRawCart(userId, guestId);
    const existingIdx = (raw.variantItems || []).findIndex((v) => v.variant_id === variant.variant_id);
    const currentQty = existingIdx >= 0 ? raw.variantItems[existingIdx].quantity : 0;
    const nextQty = variant.fulfillment_type === 'digital' ? 1 : currentQty + addQty;

    if (variant.fulfillment_type === 'physical' && nextQty > variant.stock_quantity) {
      res.status(400).json({
        error: `Only ${variant.stock_quantity} unit(s) available in stock for ${variant.label}.`,
      });
      return;
    }

    const row: StoredVariantCartRow = {
      variant_id: variant.variant_id,
      project_slug: variant.project_slug,
      project_title: variant.project_title,
      variant_type: variant.variant_type,
      label: variant.label,
      sku: variant.sku,
      fulfillment_type: variant.fulfillment_type,
      price: variant.price,
      quantity: nextQty,
      image_url: variant.image_url,
    };

    if (existingIdx >= 0) {
      raw.variantItems[existingIdx] = row;
    } else {
      raw.variantItems.push(row);
    }

    await persistRawCart(userId, guestId, raw.items, raw.customItems, raw.variantItems);
    const payload = await buildFullCartPayload(userId, guestId);
    res.json({ message: `${variant.label} added to cart`, ...payload });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to add project option to cart.' });
  }
});

// Update quantity of a project variant in cart
cartRouter.put('/variants/:variantId', optionalToken, async (req: AuthenticatedRequest, res: Response) => {
  try {
    setPrivateCacheControl(res);
    const { userId, guestId } = getIdentity(req);
    if (!userId && !guestId) {
      res.status(400).json({ error: 'Session identifier required.' });
      return;
    }

    const variantId = String(req.params.variantId || '').trim();
    const quantity = Math.floor(Number(req.body?.quantity));
    if (!Number.isInteger(quantity) || quantity < 0 || quantity > 100) {
      res.status(400).json({ error: 'Valid integer quantity >= 0 is required.' });
      return;
    }

    const raw = await loadRawCart(userId, guestId);
    if (quantity === 0) {
      raw.variantItems = (raw.variantItems || []).filter((v) => v.variant_id !== variantId);
    } else {
      const variant = await getProjectVariantById(variantId);
      if (!variant) {
        res.status(404).json({ error: 'Project option not found.' });
        return;
      }
      const clampedQty = variant.fulfillment_type === 'digital' ? 1 : quantity;
      if (variant.fulfillment_type === 'physical' && clampedQty > variant.stock_quantity) {
        res.status(400).json({ error: `Only ${variant.stock_quantity} unit(s) available.` });
        return;
      }
      const idx = (raw.variantItems || []).findIndex((v) => v.variant_id === variantId);
      const nextRow: StoredVariantCartRow = {
        variant_id: variant.variant_id,
        project_slug: variant.project_slug,
        project_title: variant.project_title,
        variant_type: variant.variant_type,
        label: variant.label,
        sku: variant.sku,
        fulfillment_type: variant.fulfillment_type,
        price: variant.price,
        quantity: clampedQty,
        image_url: variant.image_url,
      };
      if (idx >= 0) raw.variantItems[idx] = nextRow;
      else raw.variantItems.push(nextRow);
    }

    await persistRawCart(userId, guestId, raw.items, raw.customItems, raw.variantItems);
    const payload = await buildFullCartPayload(userId, guestId);
    res.json({ message: 'Project variant updated', ...payload });
  } catch (error: any) {
    res.status(500).json({ error: 'Failed to update project variant.' });
  }
});

// Remove ONLY selected project variant from cart
cartRouter.delete('/variants/:variantId', optionalToken, async (req: AuthenticatedRequest, res: Response) => {
  try {
    setPrivateCacheControl(res);
    const { userId, guestId } = getIdentity(req);
    if (!userId && !guestId) {
      res.status(400).json({ error: 'Session identifier required.' });
      return;
    }

    const variantId = String(req.params.variantId || '').trim();
    const raw = await loadRawCart(userId, guestId);
    raw.variantItems = (raw.variantItems || []).filter((v) => v.variant_id !== variantId);
    await persistRawCart(userId, guestId, raw.items, raw.customItems, raw.variantItems);

    const payload = await buildFullCartPayload(userId, guestId);
    res.json({ message: 'Project variant removed from cart', ...payload });
  } catch (error: any) {
    res.status(500).json({ error: 'Failed to remove project variant.' });
  }
});

// Clear entire cart (both SQLite & MongoDB across all serverless instances)
cartRouter.delete('/clear', optionalToken, async (req: AuthenticatedRequest, res: Response) => {
  try {
    setPrivateCacheControl(res);
    const { userId, guestId } = getIdentity(req);
    if (userId || guestId) {
      await persistRawCart(userId, guestId, [], [], []);
    }
    res.json({
      message: 'Cart cleared',
      items: [],
      custom_items: [],
      variant_items: [],
      subtotal: 0,
      product_subtotal: 0,
      custom_print_subtotal: 0,
      variant_subtotal: 0,
      is_digital_only: false,
      requires_physical_shipping: false,
      item_count: 0,
      shipping_fee: 0,
      free_shipping_threshold: 999,
    });
  } catch (error: any) {
    res.status(500).json({ error: 'Failed to clear cart.' });
  }
});

// Merge guest cart into authenticated user cart upon login (NEVER trusts client prices)
cartRouter.post('/sync', authenticateToken, async (req: AuthenticatedRequest, res: Response) => {
  try {
    setPrivateCacheControl(res);
    const userId = Number(req.user!.id);
    const guestId = ((req.body?.guestId as string) || (req.headers['x-guest-id'] as string) || '').trim() || null;

    const userRaw = await loadRawCart(userId, null);
    const prodMap = new Map<number, number>();
    for (const item of userRaw.items) {
      prodMap.set(item.product_id, (prodMap.get(item.product_id) || 0) + item.quantity);
    }

    const customMap = new Map<string, StoredCustomCartRow>();
    for (const c of userRaw.customItems) {
      customMap.set(c.custom_order_id, c);
    }

    const variantMap = new Map<string, StoredVariantCartRow>();
    for (const v of userRaw.variantItems || []) {
      variantMap.set(v.variant_id, v);
    }

    // 1. Merge existing DB guest cart if guestId present
    if (guestId) {
      const guestRaw = await loadRawCart(null, guestId);
      for (const gItem of guestRaw.items) {
        const product = await resolveActiveProduct(gItem.product_id);
        if (!product || product.stock_quantity < 1) continue;
        const merged = Math.min((prodMap.get(gItem.product_id) || 0) + gItem.quantity, product.stock_quantity);
        if (merged > 0) prodMap.set(gItem.product_id, merged);
      }
      for (const gc of guestRaw.customItems) {
        customMap.set(gc.custom_order_id, gc);
      }
      for (const gv of guestRaw.variantItems || []) {
        variantMap.set(gv.variant_id, gv);
      }
      // Clear guest cart so next login does not double-count
      await persistRawCart(null, guestId, [], [], []);
    }

    // 2. Merge optional client-provided product_id + quantity pairs (validated against DB stock/active status)
    const clientItems = Array.isArray(req.body?.items) ? req.body.items : [];
    for (const ci of clientItems) {
      const pid = Number(ci?.product_id);
      const qty = Math.floor(Number(ci?.quantity));
      if (!Number.isInteger(pid) || pid <= 0 || !Number.isInteger(qty) || qty <= 0) continue;
      const product = await resolveActiveProduct(pid);
      if (!product || product.stock_quantity < 1) continue;
      const merged = Math.min((prodMap.get(pid) || 0) + qty, product.stock_quantity);
      if (merged > 0) prodMap.set(pid, merged);
    }

    const mergedItems: StoredCartProductRow[] = Array.from(prodMap.entries()).map(([product_id, quantity]) => ({
      product_id,
      quantity,
    }));

    await persistRawCart(userId, null, mergedItems, Array.from(customMap.values()), Array.from(variantMap.values()));
    const payload = await buildFullCartPayload(userId, null);
    res.json({ message: 'Cart synchronized', ...payload });
  } catch (error: any) {
    res.status(500).json({ error: 'Cart synchronization failed.' });
  }
});

// Export helper for orders.ts to clear cart cleanly after order placement
export async function clearCartForIdentity(userId: number | null, guestId: string | null): Promise<void> {
  if (!userId && !guestId) return;
  await persistRawCart(userId, guestId, [], [], []);
}
