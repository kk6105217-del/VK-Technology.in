import mongoose, { Schema, Document, Model } from 'mongoose';

export interface ICartItem {
  product_id: number;
  product_ref?: mongoose.Types.ObjectId;
  quantity: number;
  added_at: Date;
}

export interface ICustomPrintCartItem {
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
  infill: number;
  layer_height: number;
  print_quality: string;
  estimated_weight: number;
  estimated_print_time_minutes?: number;
  rate_per_gram: number;
  quantity: number;
  printing_subtotal: number;
  added_at: Date;
}

export interface IVariantCartItem {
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
  added_at: Date;
}

export interface ICart extends Document {
  customer_id?: number;
  session_id?: string;
  items: ICartItem[];
  custom_items: ICustomPrintCartItem[];
  variant_items: IVariantCartItem[];
  created_at: Date;
  updated_at: Date;
}

const CartItemSchema = new Schema<ICartItem>({
  product_id: { type: Number, required: true },
  product_ref: { type: Schema.Types.ObjectId, ref: 'Product' },
  quantity: { type: Number, required: true, min: 1, default: 1 },
  added_at: { type: Date, default: Date.now },
});

const CustomPrintCartItemSchema = new Schema<ICustomPrintCartItem>({
  custom_order_id: { type: String, required: true },
  stl_file_id: { type: String, required: true },
  stl_file_url: { type: String, required: true },
  original_file_name: { type: String, required: true },
  file_size: { type: Number, required: true },
  dimensions: {
    xMm: Number,
    yMm: Number,
    zMm: Number,
    volumeCm3: Number,
    triangleCount: Number,
  },
  material: { type: String, default: 'PLA' },
  infill: { type: Number, required: true },
  layer_height: { type: Number, required: true },
  print_quality: { type: String, required: true },
  estimated_weight: { type: Number, required: true },
  estimated_print_time_minutes: { type: Number, default: 0 },
  rate_per_gram: { type: Number, required: true },
  quantity: { type: Number, required: true, min: 1 },
  printing_subtotal: { type: Number, required: true },
  added_at: { type: Date, default: Date.now },
});

const VariantCartItemSchema = new Schema<IVariantCartItem>({
  variant_id: { type: String, required: true },
  project_slug: { type: String, required: true },
  project_title: { type: String, required: true },
  variant_type: { type: String, required: true },
  label: { type: String, required: true },
  sku: { type: String, required: true },
  fulfillment_type: { type: String, enum: ['physical', 'digital'], required: true },
  price: { type: Number, required: true },
  quantity: { type: Number, required: true, min: 1, default: 1 },
  image_url: { type: String, default: '' },
  added_at: { type: Date, default: Date.now },
});

const CartSchema = new Schema<ICart>(
  {
    customer_id: { type: Number, index: true },
    session_id: { type: String, index: true },
    items: { type: [CartItemSchema], default: [] },
    custom_items: { type: [CustomPrintCartItemSchema], default: [] },
    variant_items: { type: [VariantCartItemSchema], default: [] },
  },
  {
    timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
  }
);

CartSchema.index({ customer_id: 1, session_id: 1 });

export const Cart: Model<ICart> = mongoose.models.Cart || mongoose.model<ICart>('Cart', CartSchema);
