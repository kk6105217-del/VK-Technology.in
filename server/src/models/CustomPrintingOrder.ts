import mongoose, { Schema, Document, Model } from 'mongoose';

export type CustomPrintOrderStatus =
  | 'Pending'
  | 'Under Review'
  | 'Quotation Approved'
  | 'Payment Pending'
  | 'Printing'
  | 'Quality Check'
  | 'Ready for Dispatch'
  | 'Shipped'
  | 'Delivered'
  | 'Rejected';

export interface IModelDimensions {
  xMm: number;
  yMm: number;
  zMm: number;
  volumeCm3?: number;
  triangleCount?: number;
}

export interface ICustomPrintingOrder extends Document {
  orderId: string;
  linkedOrderId?: number | null;
  linkedOrderNumber?: string | null;
  userId?: number | null;
  guestId?: string | null;
  customerName: string;
  customerEmail?: string | null;
  customerPhone: string;
  stlFileId: string;
  stlFileUrl: string;
  originalFileName: string;
  fileSize: number;
  dimensions: IModelDimensions;
  material: 'PLA';
  infill: 10 | 15 | 20 | 25 | 30 | 50 | 75 | 100;
  layerHeight: 0.12 | 0.16 | 0.20 | 0.28;
  printQuality: 'Draft' | 'Standard' | 'High Quality';
  estimatedWeight: number;
  estimatedPrintTimeMinutes?: number;
  slicerEngine?: string;
  ratePerGram: number;
  quantity: number;
  printingSubtotal: number;
  shippingCharge: number;
  finalTotal: number;
  paymentStatus: string;
  orderStatus: CustomPrintOrderStatus;
  adminNotes?: string;
  idempotencyKey?: string | null;
  customerAddress?: Record<string, any> | null;
  whatsappNotificationStatus: 'PENDING' | 'SENT' | 'FAILED';
  whatsappMessageId?: string | null;
  whatsappNotificationError?: string | null;
  whatsappNotificationSentAt?: Date | null;
  whatsappRetryCount: number;
  internalCostEstimate?: {
    filamentCost: number;
    electricityCost: number;
    wastageCost: number;
    machineCost: number;
    totalProductionCost: number;
    estimatedProfit: number;
  };
  createdAt: Date;
  updatedAt: Date;
}

const ModelDimensionsSchema = new Schema<IModelDimensions>(
  {
    xMm: { type: Number, required: true },
    yMm: { type: Number, required: true },
    zMm: { type: Number, required: true },
    volumeCm3: { type: Number },
    triangleCount: { type: Number },
  },
  { _id: false }
);

const CustomPrintingOrderSchema = new Schema<ICustomPrintingOrder>(
  {
    orderId: { type: String, required: true, unique: true, index: true },
    linkedOrderId: { type: Number, default: null, index: true },
    linkedOrderNumber: { type: String, default: null },
    userId: { type: Number, default: null, index: true },
    guestId: { type: String, default: null, index: true },
    customerName: { type: String, required: true, trim: true },
    customerEmail: { type: String, lowercase: true, trim: true },
    customerPhone: { type: String, required: true, trim: true },
    stlFileId: { type: String, required: true, index: true },
    stlFileUrl: { type: String, required: true },
    originalFileName: { type: String, required: true },
    fileSize: { type: Number, required: true },
    dimensions: { type: ModelDimensionsSchema, required: true },
    material: { type: String, enum: ['PLA'], default: 'PLA', required: true },
    infill: { type: Number, enum: [10, 15, 20, 25, 30, 50, 75, 100], required: true, default: 20 },
    layerHeight: { type: Number, enum: [0.12, 0.16, 0.20, 0.28], required: true, default: 0.20 },
    printQuality: { type: String, enum: ['Draft', 'Standard', 'High Quality'], required: true, default: 'Standard' },
    estimatedWeight: { type: Number, required: true, min: 0 },
    estimatedPrintTimeMinutes: { type: Number, default: 0 },
    slicerEngine: { type: String, default: 'VKLayerSlicerEngine' },
    ratePerGram: { type: Number, required: true, min: 0, default: 10 },
    quantity: { type: Number, required: true, min: 1, default: 1 },
    printingSubtotal: { type: Number, required: true, min: 0 },
    shippingCharge: { type: Number, required: true, min: 0, default: 0 },
    finalTotal: { type: Number, required: true, min: 0 },
    paymentStatus: { type: String, default: 'Pending Payment' },
    orderStatus: {
      type: String,
      enum: [
        'Pending',
        'Under Review',
        'Quotation Approved',
        'Payment Pending',
        'Printing',
        'Quality Check',
        'Ready for Dispatch',
        'Shipped',
        'Delivered',
        'Rejected'
      ],
      default: 'Pending',
      index: true
    },
    adminNotes: { type: String },
    idempotencyKey: { type: String, unique: true, sparse: true, index: true },
    customerAddress: { type: Schema.Types.Mixed, default: null },
    whatsappNotificationStatus: {
      type: String,
      enum: ['PENDING', 'SENT', 'FAILED'],
      default: 'PENDING',
      index: true
    },
    whatsappMessageId: { type: String, default: null },
    whatsappNotificationError: { type: String, default: null },
    whatsappNotificationSentAt: { type: Date, default: null },
    whatsappRetryCount: { type: Number, default: 0 },
    internalCostEstimate: {
      filamentCost: Number,
      electricityCost: Number,
      wastageCost: Number,
      machineCost: Number,
      totalProductionCost: Number,
      estimatedProfit: Number,
    }
  },
  {
    timestamps: { createdAt: 'createdAt', updatedAt: 'updatedAt' },
    collection: 'custom_printing_orders'
  }
);

export const CustomPrintingOrder: Model<ICustomPrintingOrder> =
  mongoose.models.CustomPrintingOrder ||
  mongoose.model<ICustomPrintingOrder>('CustomPrintingOrder', CustomPrintingOrderSchema);
