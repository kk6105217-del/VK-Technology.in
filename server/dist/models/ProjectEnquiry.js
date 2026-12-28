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
exports.ProjectEnquiry = void 0;
const mongoose_1 = __importStar(require("mongoose"));
const ProjectEnquirySchema = new mongoose_1.Schema({
    enquiry_number: { type: String, required: true, unique: true, uppercase: true, index: true },
    user_id: { type: Number, default: null, index: true },
    customer_name: { type: String, required: true, trim: true },
    customer_email: { type: String, required: true, lowercase: true, trim: true, index: true },
    customer_phone: { type: String, required: true, trim: true },
    college_or_company: { type: String, default: null, trim: true },
    project_title: { type: String, required: true, trim: true },
    category: { type: String, required: true, trim: true },
    controller_preference: { type: String, default: null, trim: true },
    deliverable_type: { type: String, required: true, trim: true },
    budget_range: { type: String, required: true, trim: true },
    target_deadline: { type: String, default: null },
    requirements: { type: String, required: true },
    attachment_name: { type: String, default: null },
    attachment_data_url: { type: String, default: null },
    status: {
        type: String,
        enum: [
            'Submitted',
            'Under Review',
            'Quotation Sent',
            'Accepted',
            'Advance Paid',
            'In Development',
            'Testing',
            'Ready for Dispatch',
            'Completed',
            'Rejected',
        ],
        default: 'Submitted',
        index: true,
    },
    quoted_amount: { type: Number, default: null, min: 0 },
    advance_amount: { type: Number, default: null, min: 0 },
    estimated_days: { type: String, default: null },
    quotation_notes: { type: String, default: null },
    quotation_sent_at: { type: Date, default: null },
    customer_response_at: { type: Date, default: null },
    payment_status: {
        type: String,
        enum: ['Not Quoted', 'Unpaid', 'Advance Paid', 'Paid'],
        default: 'Not Quoted',
    },
    utr_number: { type: String, default: null },
    admin_notes: { type: String, default: null },
}, {
    timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
});
exports.ProjectEnquiry = mongoose_1.default.models.ProjectEnquiry ||
    mongoose_1.default.model('ProjectEnquiry', ProjectEnquirySchema, 'enquiries');
