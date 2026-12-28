import mongoose, { Schema, Document, Model } from 'mongoose';

export type ProjectVariantType =
  | 'complete_kit'
  | 'assembled_project'
  | 'report_ppt'
  | 'source_code'
  | 'circuit_diagram';

export interface IProjectResourceItem {
  resource_key: string;
  title: string;
  format: string;
  description: string;
  file_name: string;
  mime_type: string;
  gridfs_file_id?: string | null;
  preview_excerpt?: string;
}

export interface IProjectVariant extends Document {
  variant_id: string;
  project_slug: string;
  project_title: string;
  variant_type: ProjectVariantType;
  label: string;
  description: string;
  fulfillment_type: 'physical' | 'digital';
  sku: string;
  price: number;
  price_paise: number;
  compare_at_price?: number | null;
  stock_quantity: number;
  linked_product_id?: number | null;
  image_url?: string;
  resources: IProjectResourceItem[];
  is_active: boolean;
  created_at: Date;
  updated_at: Date;
}

const ProjectResourceItemSchema = new Schema<IProjectResourceItem>(
  {
    resource_key: { type: String, required: true },
    title: { type: String, required: true },
    format: { type: String, required: true },
    description: { type: String, default: '' },
    file_name: { type: String, required: true },
    mime_type: { type: String, default: 'application/octet-stream' },
    gridfs_file_id: { type: String, default: null },
    preview_excerpt: { type: String, default: '' },
  },
  { _id: false }
);

const ProjectVariantSchema = new Schema<IProjectVariant>(
  {
    variant_id: { type: String, required: true, unique: true, index: true },
    project_slug: { type: String, required: true, lowercase: true, trim: true, index: true },
    project_title: { type: String, required: true, trim: true },
    variant_type: {
      type: String,
      enum: ['complete_kit', 'assembled_project', 'report_ppt', 'source_code', 'circuit_diagram'],
      required: true,
      index: true,
    },
    label: { type: String, required: true, trim: true },
    description: { type: String, default: '' },
    fulfillment_type: { type: String, enum: ['physical', 'digital'], required: true, index: true },
    sku: { type: String, required: true, unique: true, uppercase: true, trim: true },
    price: { type: Number, required: true, min: 0 },
    price_paise: { type: Number, required: true, min: 0 },
    compare_at_price: { type: Number, default: null },
    stock_quantity: { type: Number, default: 25, min: 0 },
    linked_product_id: { type: Number, default: null },
    image_url: { type: String, default: '' },
    resources: { type: [ProjectResourceItemSchema], default: [] },
    is_active: { type: Boolean, default: true, index: true },
  },
  {
    timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
  }
);

ProjectVariantSchema.index({ project_slug: 1, variant_type: 1 }, { unique: true });

export const ProjectVariant: Model<IProjectVariant> =
  mongoose.models.ProjectVariant ||
  mongoose.model<IProjectVariant>('ProjectVariant', ProjectVariantSchema, 'project_variants');
