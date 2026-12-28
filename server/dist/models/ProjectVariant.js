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
exports.ProjectVariant = void 0;
const mongoose_1 = __importStar(require("mongoose"));
const ProjectResourceItemSchema = new mongoose_1.Schema({
    resource_key: { type: String, required: true },
    title: { type: String, required: true },
    format: { type: String, required: true },
    description: { type: String, default: '' },
    file_name: { type: String, required: true },
    mime_type: { type: String, default: 'application/octet-stream' },
    gridfs_file_id: { type: String, default: null },
    preview_excerpt: { type: String, default: '' },
}, { _id: false });
const ProjectVariantSchema = new mongoose_1.Schema({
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
}, {
    timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
});
ProjectVariantSchema.index({ project_slug: 1, variant_type: 1 }, { unique: true });
exports.ProjectVariant = mongoose_1.default.models.ProjectVariant ||
    mongoose_1.default.model('ProjectVariant', ProjectVariantSchema, 'project_variants');
