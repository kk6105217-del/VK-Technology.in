import mongoose, { Schema, Document, Model } from 'mongoose';

export interface IDigitalDownload extends Document {
  download_id: string;
  order_id: number;
  order_number: string;
  user_id?: number | null;
  customer_email: string;
  project_slug: string;
  project_title: string;
  variant_id: string;
  variant_type: string;
  resource_key: string;
  resource_title: string;
  file_name: string;
  mime_type: string;
  gridfs_file_id?: string | null;
  max_downloads: number;
  download_count: number;
  status: 'active' | 'revoked';
  last_downloaded_at?: Date | null;
  created_at: Date;
  updated_at: Date;
}

const DigitalDownloadSchema = new Schema<IDigitalDownload>(
  {
    download_id: { type: String, required: true, unique: true, index: true },
    order_id: { type: Number, required: true, index: true },
    order_number: { type: String, required: true, index: true },
    user_id: { type: Number, default: null, index: true },
    customer_email: { type: String, required: true, lowercase: true, trim: true, index: true },
    project_slug: { type: String, required: true, index: true },
    project_title: { type: String, required: true },
    variant_id: { type: String, required: true },
    variant_type: { type: String, required: true },
    resource_key: { type: String, required: true },
    resource_title: { type: String, required: true },
    file_name: { type: String, required: true },
    mime_type: { type: String, default: 'application/octet-stream' },
    gridfs_file_id: { type: String, default: null },
    max_downloads: { type: Number, default: 5, min: 1 },
    download_count: { type: Number, default: 0, min: 0 },
    status: { type: String, enum: ['active', 'revoked'], default: 'active', index: true },
    last_downloaded_at: { type: Date, default: null },
  },
  {
    timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
  }
);

DigitalDownloadSchema.index({ order_id: 1, variant_id: 1, resource_key: 1 }, { unique: true });

export const DigitalDownload: Model<IDigitalDownload> =
  mongoose.models.DigitalDownload ||
  mongoose.model<IDigitalDownload>('DigitalDownload', DigitalDownloadSchema, 'downloads');
