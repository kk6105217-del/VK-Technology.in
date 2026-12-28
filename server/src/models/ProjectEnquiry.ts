import mongoose, { Schema, Document, Model } from 'mongoose';

export type ProjectEnquiryStatus =
  | 'Submitted'
  | 'Under Review'
  | 'Quotation Sent'
  | 'Accepted'
  | 'Advance Paid'
  | 'In Development'
  | 'Testing'
  | 'Ready for Dispatch'
  | 'Completed'
  | 'Rejected';

export interface IProjectEnquiry extends Document {
  enquiry_number: string;
  user_id?: number | null;
  customer_name: string;
  customer_email: string;
  customer_phone: string;
  college_or_company?: string | null;
  project_title: string;
  category: string;
  controller_preference?: string | null;
  deliverable_type: string;
  budget_range: string;
  target_deadline?: string | null;
  requirements: string;
  attachment_name?: string | null;
  attachment_data_url?: string | null;
  status: ProjectEnquiryStatus;
  quoted_amount?: number | null;
  advance_amount?: number | null;
  estimated_days?: string | null;
  quotation_notes?: string | null;
  quotation_sent_at?: Date | null;
  customer_response_at?: Date | null;
  payment_status: 'Not Quoted' | 'Unpaid' | 'Advance Paid' | 'Paid';
  utr_number?: string | null;
  admin_notes?: string | null;
  created_at: Date;
  updated_at: Date;
}

const ProjectEnquirySchema = new Schema<IProjectEnquiry>(
  {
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
  },
  {
    timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
  }
);

export const ProjectEnquiry: Model<IProjectEnquiry> =
  mongoose.models.ProjectEnquiry ||
  mongoose.model<IProjectEnquiry>('ProjectEnquiry', ProjectEnquirySchema, 'enquiries');
