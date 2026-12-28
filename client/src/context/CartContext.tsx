import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useRef,
  useCallback,
  useMemo
} from 'react';
import { CartItem, Coupon, Product, CustomPrintCartItem, ProjectVariantCartItem } from '../types';
import { api, getGuestId } from '../services/api';
import { useAuth } from './AuthContext';
import { useCatalogSync } from '../hooks/useCatalogSync';

function roundCurrency(value: number): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return 0;
  return Math.round((num + Number.EPSILON) * 100) / 100;
}

export function calculateClientBilling(
  items: CartItem[],
  customItems: CustomPrintCartItem[],
  appliedCoupon: Coupon | null,
  variantItems: ProjectVariantCartItem[] = []
) {
  const productSubtotal = roundCurrency(
    items.reduce((sum, item) => sum + roundCurrency(Number(item.price || 0) * Math.max(1, Number(item.quantity || 1))), 0)
  );
  const customPrintSubtotal = roundCurrency(
    customItems.reduce(
      (sum, c) =>
        sum +
        roundCurrency(
          Number(c.estimated_weight || 0) * Number(c.rate_per_gram || 10) * Math.max(1, Number(c.quantity || 1))
        ),
      0
    )
  );
  const variantSubtotal = roundCurrency(
    variantItems.reduce(
      (sum, v) => sum + roundCurrency(Number(v.price || 0) * (v.fulfillment_type === 'digital' ? 1 : Math.max(1, Number(v.quantity || 1)))),
      0
    )
  );

  const subtotal = roundCurrency(productSubtotal + customPrintSubtotal + variantSubtotal);

  const hasPhysicalItems =
    items.length > 0 ||
    customItems.length > 0 ||
    variantItems.some((v) => v.fulfillment_type === 'physical');
  const totalLines = items.length + customItems.length + variantItems.length;
  const isDigitalOnly = totalLines > 0 && !hasPhysicalItems;

  let discountAmount = 0;
  let couponEligible = false;
  if (appliedCoupon && subtotal > 0) {
    const minOrder = Number(appliedCoupon.min_order_value || 0);
    if (subtotal >= minOrder) {
      couponEligible = true;
      if (appliedCoupon.discount_type === 'percentage') {
        discountAmount = (subtotal * Number(appliedCoupon.discount_value || 0)) / 100;
        if (appliedCoupon.max_discount_amount && discountAmount > Number(appliedCoupon.max_discount_amount)) {
          discountAmount = Number(appliedCoupon.max_discount_amount);
        }
      } else {
        discountAmount = Number(appliedCoupon.discount_value || 0);
      }
      discountAmount = roundCurrency(Math.min(subtotal, Math.max(0, discountAmount)));
    }
  }

  const shippingFee = subtotal > 0 && hasPhysicalItems ? (subtotal >= 999 ? 0 : 60) : 0;
  const totalAmount = roundCurrency(Math.max(0, subtotal - discountAmount + shippingFee));

  return {
    productSubtotal,
    customPrintSubtotal,
    variantSubtotal,
    hasPhysicalItems,
    isDigitalOnly,
    subtotal,
    discountAmount,
    couponEligible,
    shippingFee,
    totalAmount
  };
}

interface CartContextType {
  items: CartItem[];
  customItems: CustomPrintCartItem[];
  variantItems: ProjectVariantCartItem[];
  subtotal: number;
  productSubtotal: number;
  customPrintSubtotal: number;
  variantSubtotal: number;
  isDigitalOnly: boolean;
  requiresPhysicalShipping: boolean;
  count: number;
  appliedCoupon: Coupon | null;
  couponEligible: boolean;
  discountAmount: number;
  shippingFee: number;
  totalAmount: number;
  isLoading: boolean;
  pendingKeys: string[];
  addToCart: (product: Product, quantity?: number) => Promise<void>;
  updateQuantity: (productId: number, quantity: number) => Promise<void>;
  removeFromCart: (productId: number) => Promise<void>;
  addVariantToCart: (variantId: string, quantity?: number) => Promise<void>;
  updateVariantQuantity: (variantId: string, quantity: number) => Promise<void>;
  removeVariantFromCart: (variantId: string) => Promise<void>;
  addCustomPrintToCart: (payload: {
    stlFileId: string;
    material?: 'PLA';
    infill: number;
    layerHeight: number;
    printQuality: string;
    quantity: number;
  }) => Promise<void>;
  updateCustomPrintItem: (
    customOrderId: string,
    payload: {
      infill?: number;
      layerHeight?: number;
      printQuality?: string;
      quantity?: number;
    }
  ) => Promise<void>;
  removeCustomPrintItem: (customOrderId: string) => Promise<void>;
  clearCart: () => Promise<void>;
  applyCoupon: (code: string) => Promise<void>;
  removeCoupon: () => void;
  refreshCart: () => Promise<void>;
}

const CartContext = createContext<CartContextType | undefined>(undefined);
const COUPON_STORAGE_KEY = 'vk_applied_coupon';

function loadStoredCoupon(): Coupon | null {
  try {
    const raw = localStorage.getItem(COUPON_STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export const CartProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user } = useAuth();
  const [items, setItems] = useState<CartItem[]>([]);
  const [customItems, setCustomItems] = useState<CustomPrintCartItem[]>([]);
  const [variantItems, setVariantItems] = useState<ProjectVariantCartItem[]>([]);
  const [appliedCoupon, setAppliedCoupon] = useState<Coupon | null>(() => loadStoredCoupon());
  const [isLoading, setIsLoading] = useState(true);
  const [pendingKeys, setPendingKeys] = useState<string[]>([]);

  const fetchSeqRef = useRef(0);
  const prevUserIdRef = useRef<number | null>(user?.id ?? null);
  const itemsRef = useRef<CartItem[]>([]);
  itemsRef.current = items;

  const applyServerCartPayload = useCallback((data: any, seq?: number) => {
    if (seq !== undefined && seq < fetchSeqRef.current) {
      return; // Ignore stale out-of-order response
    }
    const nextItems: CartItem[] = Array.isArray(data?.items)
      ? data.items.map((it: any) => ({
          ...it,
          price: roundCurrency(Number(it.price || 0)),
          quantity: Math.max(1, Math.floor(Number(it.quantity || 1))),
          total: roundCurrency(Number(it.total ?? Number(it.price || 0) * Number(it.quantity || 1)))
        }))
      : [];
    const nextCustom: CustomPrintCartItem[] = Array.isArray(data?.custom_items)
      ? data.custom_items.map((c: any) => ({
          ...c,
          estimated_weight: Number(c.estimated_weight || 0),
          rate_per_gram: Number(c.rate_per_gram || 10),
          quantity: Math.max(1, Math.floor(Number(c.quantity || 1))),
          printing_subtotal: roundCurrency(
            Number(c.printing_subtotal ?? Number(c.estimated_weight || 0) * Number(c.rate_per_gram || 10) * Number(c.quantity || 1))
          )
        }))
      : [];
    const nextVariants: ProjectVariantCartItem[] = Array.isArray(data?.variant_items)
      ? data.variant_items.map((v: any) => ({
          ...v,
          price: roundCurrency(Number(v.price || 0)),
          quantity: v.fulfillment_type === 'digital' ? 1 : Math.max(1, Math.floor(Number(v.quantity || 1))),
          total: roundCurrency(Number(v.total ?? Number(v.price || 0) * Number(v.quantity || 1)))
        }))
      : [];

    setItems(nextItems);
    setCustomItems(nextCustom);
    setVariantItems(nextVariants);

    if (nextItems.length === 0 && nextCustom.length === 0 && nextVariants.length === 0) {
      setAppliedCoupon(null);
      try {
        localStorage.removeItem(COUPON_STORAGE_KEY);
      } catch {}
    }
  }, []);

  const refreshCart = useCallback(async () => {
    const seq = ++fetchSeqRef.current;
    try {
      const data = await api.cart.get();
      applyServerCartPayload(data, seq);
    } catch (err) {
      console.error('Failed to fetch cart:', err);
    } finally {
      if (seq === fetchSeqRef.current) {
        setIsLoading(false);
      }
    }
  }, [applyServerCartPayload]);

  // Initial load + guest-to-authenticated login synchronization
  useEffect(() => {
    const prevUserId = prevUserIdRef.current;
    const nextUserId = user?.id ?? null;
    prevUserIdRef.current = nextUserId;

    if (!prevUserId && nextUserId) {
      // Transitioned from guest -> logged in user: merge guest cart + current local items on server
      const seq = ++fetchSeqRef.current;
      const fallbackItems = itemsRef.current.map((i) => ({ product_id: i.product_id, quantity: i.quantity }));
      api.cart
        .sync(getGuestId(), fallbackItems)
        .then((res) => {
          if (res && Array.isArray(res.items)) {
            applyServerCartPayload(res, seq);
          } else {
            return refreshCart();
          }
        })
        .catch(() => refreshCart());
      return;
    }

    refreshCart();
  }, [user?.id, applyServerCartPayload, refreshCart]);

  // Keep cart accurate when admin edits product prices or archives/deletes products
  useCatalogSync((event) => {
    if (
      event?.type === 'PRODUCT_UPDATED' ||
      event?.type === 'PRODUCT_DELETED' ||
      event?.type === 'PRODUCT_PERMANENTLY_DELETED' ||
      event?.type === 'PRODUCT_STOCK_UPDATED'
    ) {
      refreshCart();
    }
  }, [refreshCart]);

  const runMutationWithKey = useCallback(async (key: string, action: () => Promise<any>) => {
    setPendingKeys((prev) => (prev.includes(key) ? prev : [...prev, key]));
    const seq = ++fetchSeqRef.current;
    try {
      const res = await action();
      if (res && Array.isArray(res.items)) {
        applyServerCartPayload(res, seq);
      } else {
        const fresh = await api.cart.get();
        applyServerCartPayload(fresh, seq);
      }
    } finally {
      setPendingKeys((prev) => prev.filter((k) => k !== key));
    }
  }, [applyServerCartPayload]);

  const addToCart = async (product: Product, quantity: number = 1) => {
    const safeQty = Math.max(1, Math.floor(Number(quantity) || 1));
    await runMutationWithKey(`prod:${product.id}`, () => api.cart.addItem(product.id, safeQty));
  };

  const updateQuantity = async (productId: number, quantity: number) => {
    const safeQty = Math.floor(Number(quantity));
    if (safeQty <= 0) {
      await removeFromCart(productId);
      return;
    }
    await runMutationWithKey(`prod:${productId}`, () => api.cart.updateQuantity(productId, safeQty));
  };

  const removeFromCart = async (productId: number) => {
    await runMutationWithKey(`prod:${productId}`, () => api.cart.removeItem(productId));
  };

  const addCustomPrintToCart = async (payload: {
    stlFileId: string;
    material?: 'PLA';
    infill: number;
    layerHeight: number;
    printQuality: string;
    quantity: number;
  }) => {
    await runMutationWithKey(`custom:add:${payload.stlFileId}`, () =>
      api.cart.addCustomItem({ ...payload, material: 'PLA' })
    );
  };

  const updateCustomPrintItem = async (
    customOrderId: string,
    payload: {
      infill?: number;
      layerHeight?: number;
      printQuality?: string;
      quantity?: number;
    }
  ) => {
    await runMutationWithKey(`custom:${customOrderId}`, () =>
      api.cart.updateCustomItem(customOrderId, payload)
    );
  };

  const removeCustomPrintItem = async (customOrderId: string) => {
    await runMutationWithKey(`custom:${customOrderId}`, () =>
      api.cart.removeCustomItem(customOrderId)
    );
  };

  const addVariantToCart = async (variantId: string, quantity: number = 1) => {
    const safeQty = Math.max(1, Math.floor(Number(quantity) || 1));
    await runMutationWithKey(`var:${variantId}`, () => api.cart.addVariant(variantId, safeQty));
  };

  const updateVariantQuantity = async (variantId: string, quantity: number) => {
    const safeQty = Math.floor(Number(quantity));
    if (safeQty <= 0) {
      await removeVariantFromCart(variantId);
      return;
    }
    await runMutationWithKey(`var:${variantId}`, () => api.cart.updateVariant(variantId, safeQty));
  };

  const removeVariantFromCart = async (variantId: string) => {
    await runMutationWithKey(`var:${variantId}`, () => api.cart.removeVariant(variantId));
  };

  const clearCart = async () => {
    const seq = ++fetchSeqRef.current;
    await api.cart.clear();
    if (seq >= fetchSeqRef.current) {
      setItems([]);
      setCustomItems([]);
      setVariantItems([]);
      setAppliedCoupon(null);
      try {
        localStorage.removeItem(COUPON_STORAGE_KEY);
      } catch {}
    }
  };

  const billing = useMemo(
    () => calculateClientBilling(items, customItems, appliedCoupon, variantItems),
    [items, customItems, appliedCoupon, variantItems]
  );

  const count = useMemo(
    () =>
      items.reduce((sum, item) => sum + item.quantity, 0) +
      customItems.reduce((sum, c) => sum + c.quantity, 0) +
      variantItems.reduce((sum, v) => sum + v.quantity, 0),
    [items, customItems, variantItems]
  );

  const applyCoupon = async (code: string) => {
    const res = await api.coupons.validate(code, billing.subtotal);
    const c = res.coupon;
    const couponObj: Coupon = {
      id: c.id,
      code: c.code,
      description: c.description,
      discount_type: c.discount_type as 'percentage' | 'fixed',
      discount_value: Number(c.discount_value || 0),
      min_order_value: Number(c.min_order_value || 0),
      max_discount_amount: c.max_discount_amount !== null && c.max_discount_amount !== undefined ? Number(c.max_discount_amount) : null,
      discount_amount: Number(c.discount_amount || 0)
    };
    setAppliedCoupon(couponObj);
    try {
      localStorage.setItem(COUPON_STORAGE_KEY, JSON.stringify(couponObj));
    } catch {}
  };

  const removeCoupon = () => {
    setAppliedCoupon(null);
    try {
      localStorage.removeItem(COUPON_STORAGE_KEY);
    } catch {}
  };

  return (
    <CartContext.Provider
      value={{
        items,
        customItems,
        variantItems,
        subtotal: billing.subtotal,
        productSubtotal: billing.productSubtotal,
        customPrintSubtotal: billing.customPrintSubtotal,
        variantSubtotal: billing.variantSubtotal,
        isDigitalOnly: billing.isDigitalOnly,
        requiresPhysicalShipping: billing.hasPhysicalItems,
        count,
        appliedCoupon,
        couponEligible: billing.couponEligible,
        discountAmount: billing.discountAmount,
        shippingFee: billing.shippingFee,
        totalAmount: billing.totalAmount,
        isLoading,
        pendingKeys,
        addToCart,
        updateQuantity,
        removeFromCart,
        addVariantToCart,
        updateVariantQuantity,
        removeVariantFromCart,
        addCustomPrintToCart,
        updateCustomPrintItem,
        removeCustomPrintItem,
        clearCart,
        applyCoupon,
        removeCoupon,
        refreshCart
      }}
    >
      {children}
    </CartContext.Provider>
  );
};

export function useCart() {
  const context = useContext(CartContext);
  if (!context) {
    throw new Error('useCart must be used within a CartProvider');
  }
  return context;
}
