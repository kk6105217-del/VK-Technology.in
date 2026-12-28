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
exports.Cart = void 0;
const mongoose_1 = __importStar(require("mongoose"));
const CartItemSchema = new mongoose_1.Schema({
    product_id: { type: Number, required: true },
    product_ref: { type: mongoose_1.Schema.Types.ObjectId, ref: 'Product' },
    quantity: { type: Number, required: true, min: 1, default: 1 },
    added_at: { type: Date, default: Date.now },
});
const CustomPrintCartItemSchema = new mongoose_1.Schema({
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
const VariantCartItemSchema = new mongoose_1.Schema({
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
const CartSchema = new mongoose_1.Schema({
    customer_id: { type: Number, index: true },
    session_id: { type: String, index: true },
    items: { type: [CartItemSchema], default: [] },
    custom_items: { type: [CustomPrintCartItemSchema], default: [] },
    variant_items: { type: [VariantCartItemSchema], default: [] },
}, {
    timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
});
CartSchema.index({ customer_id: 1, session_id: 1 });
exports.Cart = mongoose_1.default.models.Cart || mongoose_1.default.model('Cart', CartSchema);
