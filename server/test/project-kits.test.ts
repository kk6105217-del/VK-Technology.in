import { describe, it, expect } from 'vitest';
import request from 'supertest';
import app from '../src/index.js';
import { db } from '../src/database.js';
import { PROJECT_KIT_PRODUCTS } from '../src/config/projectKitProducts.js';
import { ensureProjectKitProductsInSqlite } from '../src/services/projectKitSeeder.js';

describe('VK Technology 12 DIY Project Kit Products & /projects Linkage Suite', () => {
  it('Should expose all 12 DIY Project Kit products in /api/products catalog', async () => {
    const res = await request(app).get('/api/products?limit=100');
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.products)).toBe(true);

    const skus = new Set(res.body.products.map((p: any) => p.sku));
    for (const expected of PROJECT_KIT_PRODUCTS) {
      expect(skus.has(expected.sku)).toBe(true);
    }
  });

  it('Should enrich GET /api/projects with purchasable kit_product pricing & stock details', async () => {
    const res = await request(app).get('/api/projects');
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.projects)).toBe(true);

    const bySlug = new Map<string, any>(res.body.projects.map((p: any) => [p.slug, p]));
    for (const expected of PROJECT_KIT_PRODUCTS) {
      const proj = bySlug.get(expected.project_slug);
      expect(proj).toBeDefined();
      expect(proj.kit_product).toBeDefined();
      expect(proj.kit_product.sku).toBe(expected.sku);
      expect(proj.kit_product.slug).toBe(expected.slug);
      expect(proj.kit_product.regular_price).toBeGreaterThan(0);
      expect(proj.kit_product.stock_quantity).toBeGreaterThan(0);
    }
  });

  it('Should return linked kit_product on single project detail and allow adding to guest cart', async () => {
    const detailRes = await request(app).get('/api/projects/smart-irrigation-system');
    expect(detailRes.status).toBe(200);
    expect(detailRes.body.project.kit_product).toBeDefined();
    expect(detailRes.body.project.kit_product.sku).toBe('VK-PRJ-001');

    const kitId = detailRes.body.project.kit_product.id;
    const guestId = `guest_prj_${Date.now()}`;

    const addCartRes = await request(app)
      .post('/api/cart/items')
      .set('x-guest-id', guestId)
      .send({ product_id: kitId, quantity: 1 });
    expect(addCartRes.status).toBe(200);

    const getCartRes = await request(app)
      .get('/api/cart')
      .set('x-guest-id', guestId);
    expect(getCartRes.status).toBe(200);
    expect(getCartRes.body.items.some((i: any) => i.product_id === kitId)).toBe(true);
  });

  it('Should preserve admin deletions without re-seeding deleted project kits on subsequent checks', () => {
    const setting = db.prepare("SELECT value FROM website_settings WHERE key = 'project_kits_seeded_v1'").get() as any;
    expect(setting?.value).toBe('true');

    // ensureProjectKitProductsInSqlite must no-op when already seeded
    const secondRunCount = ensureProjectKitProductsInSqlite();
    expect(secondRunCount).toBe(0);
  });
});
