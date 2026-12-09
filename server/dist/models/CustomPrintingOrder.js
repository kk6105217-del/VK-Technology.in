"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.CustomPrintingOrder = void 0;
const mongoose_1 = __importStar(require("mongoose"));
const ModelDimensionsSchema = new mongoose_1.Schema({
    xMm: { type: Number, required: true },
    yMm: { type: Number, required: true },
    zMm: { type: Number, required: true },
    volumeCm3: { type: Number },
    triangleCount: { type: Number },
}, { _id: false });
const CustomPrintingOrderSchema = new mongoose_1.Schema({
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
    customerAddress: { type: mongoose_1.Schema.Types.Mixed, default: null },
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
}, {
    timestamps: { createdAt: 'createdAt', updatedAt: 'updatedAt' },
    collection: 'custom_printing_orders'
});
exports.CustomPrintingOrder = mongoose_1.default.models.CustomPrintingOrder ||
    mongoose_1.default.model('CustomPrintingOrder', CustomPrintingOrderSchema);
