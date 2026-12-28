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
exports.DigitalDownload = void 0;
const mongoose_1 = __importStar(require("mongoose"));
const DigitalDownloadSchema = new mongoose_1.Schema({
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
}, {
    timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
});
DigitalDownloadSchema.index({ order_id: 1, variant_id: 1, resource_key: 1 }, { unique: true });
exports.DigitalDownload = mongoose_1.default.models.DigitalDownload ||
    mongoose_1.default.model('DigitalDownload', DigitalDownloadSchema, 'downloads');
