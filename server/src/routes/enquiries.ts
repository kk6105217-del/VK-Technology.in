import { Router, Request, Response } from 'express';
import crypto from 'crypto';
import { db, recordAuditLog } from '../database.js';
import { authenticateToken, optionalToken, requireAdmin, AuthenticatedRequest } from '../middleware/auth.js';
import { isMongoConnected } from '../config/database.js';
import { ProjectEnquiry, ProjectEnquiryStatus } from '../models/ProjectEnquiry.js';
import { setPrivateCacheControl } from '../utils/cache.js';

export const enquiriesRouter = Router();

const ALLOWED_STATUSES: ProjectEnquiryStatus[] = [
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
];

function generateEnquiryNumber(): string {
  const suffix = crypto.randomBytes(2).toString('hex').toUpperCase();
  const stamp = Date.now().toString().slice(-4);
  return `ENQ-${new Date().getFullYear()}-${stamp}${suffix}`;
}

function mapEnquiryRow(row: any) {
  return {
    id: row.id ? Number(row.id) : undefined,
    enquiry_number: row.enquiry_number,
    user_id: row.user_id !== null && row.user_id !== undefined ? Number(row.user_id) : null,
    customer_name: row.customer_name,
    customer_email: row.customer_email,
    customer_phone: row.customer_phone,
    college_or_company: row.college_or_company || null,
    project_title: row.project_title,
    category: row.category,
    controller_preference: row.controller_preference || null,
    deliverable_type: row.deliverable_type,
    budget_range: row.budget_range,
    target_deadline: row.target_deadline || null,
    requirements: row.requirements,
    attachment_name: row.attachment_name || null,
    has_attachment: Boolean(row.attachment_name || row.attachment_data_url),
    status: row.status as ProjectEnquiryStatus,
    quoted_amount: row.quoted_amount !== null && row.quoted_amount !== undefined ? Number(row.quoted_amount) : null,
    advance_amount: row.advance_amount !== null && row.advance_amount !== undefined ? Number(row.advance_amount) : null,
    estimated_days: row.estimated_days || null,
    quotation_notes: row.quotation_notes || null,
    quotation_sent_at: row.quotation_sent_at || null,
    customer_response_at: row.customer_response_at || null,
    payment_status: row.payment_status || 'Not Quoted',
    utr_number: row.utr_number || null,
    admin_notes: row.admin_notes || null,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

// Public / Customer: Submit a custom engineering project enquiry & quotation request
enquiriesRouter.post('/', optionalToken, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const {
      customer_name,
      customer_email,
      customer_phone,
      college_or_company,
      project_title,
      category,
      controller_preference,
      deliverable_type,
      budget_range,
      target_deadline,
      requirements,
      attachment_name,
      attachment_data_url,
    } = req.body || {};

    if (
      !customer_name ||
      !customer_email ||
      !customer_phone ||
      !project_title ||
      !category ||
      !deliverable_type ||
      !budget_range ||
      !requirements
    ) {
      return res.status(400).json({ error: 'Please complete all required project requirement and contact fields.' });
    }

    if (String(requirements).trim().length < 15) {
      return res.status(400).json({ error: 'Please describe your project requirements in at least 15 characters.' });
    }

    const safeAttachmentData =
      typeof attachment_data_url === 'string' && attachment_data_url.length <= 5 * 1024 * 1024
        ? attachment_data_url
        : null;

    const enquiryNumber = generateEnquiryNumber();
    const userId = req.user?.id ? Number(req.user.id) : null;
    const cleanEmail = String(customer_email).trim().toLowerCase();

    db.prepare(`
      INSERT INTO project_enquiries (
        enquiry_number, user_id, customer_name, customer_email, customer_phone,
        college_or_company, project_title, category, controller_preference,
        deliverable_type, budget_range, target_deadline, requirements,
        attachment_name, attachment_data_url, status, payment_status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Submitted', 'Not Quoted')
    `).run(
      enquiryNumber,
      userId,
      String(customer_name).trim(),
      cleanEmail,
      String(customer_phone).trim(),
      college_or_company ? String(college_or_company).trim() : null,
      String(project_title).trim(),
      String(category).trim(),
      controller_preference ? String(controller_preference).trim() : null,
      String(deliverable_type).trim(),
      String(budget_range).trim(),
      target_deadline ? String(target_deadline).trim() : null,
      String(requirements).trim(),
      attachment_name ? String(attachment_name).trim().slice(0, 180) : null,
      safeAttachmentData
    );

    if (isMongoConnected()) {
      try {
        await ProjectEnquiry.create({
          enquiry_number: enquiryNumber,
          user_id: userId,
          customer_name: String(customer_name).trim(),
          customer_email: cleanEmail,
          customer_phone: String(customer_phone).trim(),
          college_or_company: college_or_company ? String(college_or_company).trim() : null,
          project_title: String(project_title).trim(),
          category: String(category).trim(),
          controller_preference: controller_preference ? String(controller_preference).trim() : null,
          deliverable_type: String(deliverable_type).trim(),
          budget_range: String(budget_range).trim(),
          target_deadline: target_deadline ? String(target_deadline).trim() : null,
          requirements: String(requirements).trim(),
          attachment_name: attachment_name ? String(attachment_name).trim().slice(0, 180) : null,
          attachment_data_url: safeAttachmentData,
          status: 'Submitted',
          payment_status: 'Not Quoted',
        });
      } catch (mongoErr: any) {
        console.warn('[Enquiry] MongoDB sync warning:', mongoErr.message);
      }
    }

    const saved = db.prepare('SELECT * FROM project_enquiries WHERE enquiry_number = ?').get(enquiryNumber);
    res.status(201).json({
      message: 'Custom project enquiry submitted successfully!',
      enquiry: mapEnquiryRow(saved),
    });
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to submit custom project enquiry', details: err.message });
  }
});

// Authenticated customer: List my enquiries & live quotations
enquiriesRouter.get('/my', authenticateToken, async (req: AuthenticatedRequest, res: Response) => {
  try {
    setPrivateCacheControl(res);
    const userId = Number(req.user!.id);
    const email = String(req.user!.email || '').toLowerCase();

    const byNumber = new Map<string, any>();

    if (isMongoConnected()) {
      try {
        const docs = await ProjectEnquiry.find({
          $or: [{ user_id: userId }, { customer_email: email }],
        })
          .sort({ created_at: -1 })
          .lean();
        for (const d of docs) byNumber.set(d.enquiry_number, mapEnquiryRow(d));
      } catch {}
    }

    const rows = db
      .prepare('SELECT * FROM project_enquiries WHERE user_id = ? OR LOWER(customer_email) = ? ORDER BY id DESC')
      .all(userId, email) as any[];
    for (const r of rows) {
      if (!byNumber.has(r.enquiry_number)) byNumber.set(r.enquiry_number, mapEnquiryRow(r));
    }

    res.json({ enquiries: Array.from(byNumber.values()) });
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to load custom project enquiries', details: err.message });
  }
});

// Public / Customer: Track specific enquiry & quotation by enquiry number + email
enquiriesRouter.get('/track/:enquiryNumber', async (req: Request, res: Response) => {
  try {
    setPrivateCacheControl(res);
    const enquiryNumber = String(req.params.enquiryNumber || '').trim().toUpperCase();
    const email = String(req.query.email || '').trim().toLowerCase();

    let found: any = null;
    if (isMongoConnected()) {
      try {
        const filter: any = { enquiry_number: enquiryNumber };
        if (email) filter.customer_email = email;
        const doc = await ProjectEnquiry.findOne(filter).lean();
        if (doc) found = mapEnquiryRow(doc);
      } catch {}
    }

    if (!found) {
      const sql = email
        ? 'SELECT * FROM project_enquiries WHERE UPPER(enquiry_number) = ? AND LOWER(customer_email) = ?'
        : 'SELECT * FROM project_enquiries WHERE UPPER(enquiry_number) = ?';
      const row = email
        ? (db.prepare(sql).get(enquiryNumber, email) as any)
        : (db.prepare(sql).get(enquiryNumber) as any);
      if (row) found = mapEnquiryRow(row);
    }

    if (!found) {
      return res.status(404).json({ error: 'Enquiry not found. Verify your Enquiry ID and email address.' });
    }

    // Never leak internal admin notes to public tracker
    const { admin_notes, ...publicEnquiry } = found;
    res.json({ enquiry: publicEnquiry });
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to track custom project enquiry', details: err.message });
  }
});

// Customer: Accept admin quotation (optionally attaching advance UPI UTR)
enquiriesRouter.post('/:enquiryNumber/accept-quotation', optionalToken, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const enquiryNumber = String(req.params.enquiryNumber || '').trim().toUpperCase();
    const { email, utr_number } = req.body || {};

    let existing: any = db.prepare('SELECT * FROM project_enquiries WHERE UPPER(enquiry_number) = ?').get(enquiryNumber);
    if (!existing && isMongoConnected()) {
      existing = await ProjectEnquiry.findOne({ enquiry_number: enquiryNumber }).lean();
    }
    if (!existing) {
      return res.status(404).json({ error: 'Enquiry not found.' });
    }

    const reqEmail = String(req.user?.email || email || '').trim().toLowerCase();
    const isOwner =
      (req.user?.id && existing.user_id && Number(existing.user_id) === Number(req.user.id)) ||
      (reqEmail && reqEmail === String(existing.customer_email).toLowerCase());

    if (!isOwner) {
      return res.status(403).json({ error: 'Please verify the email address associated with this enquiry to accept the quotation.' });
    }

    if (!existing.quoted_amount || existing.status === 'Rejected') {
      return res.status(400).json({ error: 'No active quotation is currently attached to this enquiry.' });
    }

    const hasUtr = typeof utr_number === 'string' && utr_number.trim().length >= 6;
    const nextStatus: ProjectEnquiryStatus = hasUtr ? 'Advance Paid' : 'Accepted';
    const nextPayStatus = hasUtr ? 'Advance Paid' : 'Unpaid';
    const nowIso = new Date().toISOString();

    db.prepare(`
      UPDATE project_enquiries
      SET status = ?, payment_status = ?, utr_number = COALESCE(?, utr_number),
          customer_response_at = ?, updated_at = datetime('now')
      WHERE UPPER(enquiry_number) = ?
    `).run(nextStatus, nextPayStatus, hasUtr ? utr_number.trim() : null, nowIso, enquiryNumber);

    if (isMongoConnected()) {
      await ProjectEnquiry.updateOne(
        { enquiry_number: enquiryNumber },
        {
          $set: {
            status: nextStatus,
            payment_status: nextPayStatus,
            ...(hasUtr ? { utr_number: utr_number.trim() } : {}),
            customer_response_at: new Date(),
          },
        }
      );
    }

    const updated = db.prepare('SELECT * FROM project_enquiries WHERE UPPER(enquiry_number) = ?').get(enquiryNumber);
    res.json({
      message: hasUtr ? 'Quotation accepted and advance UTR recorded for verification!' : 'Quotation accepted! VK Technology will contact you shortly to begin.',
      enquiry: mapEnquiryRow(updated),
    });
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to accept quotation', details: err.message });
  }
});

// Admin: List all custom project enquiries + KPI summary
const handleAdminList = async (req: AuthenticatedRequest, res: Response) => {
  try {
    setPrivateCacheControl(res);
    const { status, search } = req.query;
    const byNum = new Map<string, any>();

    if (isMongoConnected()) {
      try {
        const docs = await ProjectEnquiry.find({}).sort({ created_at: -1 }).lean();
        for (const d of docs) byNum.set(d.enquiry_number, mapEnquiryRow(d));
      } catch {}
    }

    const rows = db.prepare('SELECT * FROM project_enquiries ORDER BY id DESC').all() as any[];
    for (const r of rows) {
      if (!byNum.has(r.enquiry_number)) byNum.set(r.enquiry_number, mapEnquiryRow(r));
    }

    let list = Array.from(byNum.values());
    const stats = {
      total: list.length,
      submitted: list.filter((e) => e.status === 'Submitted' || e.status === 'Under Review').length,
      quoted: list.filter((e) => e.status === 'Quotation Sent').length,
      active_builds: list.filter((e) => ['Accepted', 'Advance Paid', 'In Development', 'Testing', 'Ready for Dispatch'].includes(e.status)).length,
      completed: list.filter((e) => e.status === 'Completed').length,
    };

    if (status && status !== 'all') {
      list = list.filter((e) => e.status === status);
    }
    if (search && typeof search === 'string' && search.trim()) {
      const q = search.trim().toLowerCase();
      list = list.filter(
        (e) =>
          e.enquiry_number.toLowerCase().includes(q) ||
          e.project_title.toLowerCase().includes(q) ||
          e.customer_name.toLowerCase().includes(q) ||
          e.customer_email.toLowerCase().includes(q)
      );
    }

    res.json({ enquiries: list, stats });
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to load custom project enquiries', details: err.message });
  }
};

enquiriesRouter.get('/admin/all', authenticateToken, requireAdmin, handleAdminList);
enquiriesRouter.get('/admin', authenticateToken, requireAdmin, handleAdminList);

// Admin: Attach quotation / update enquiry lifecycle status
const handleAdminUpdate = async (req: AuthenticatedRequest, res: Response) => {
  try {
    const enquiryKey = String(req.params.id || '').trim();
    const {
      status,
      quoted_amount,
      advance_amount,
      estimated_days,
      quotation_notes,
      payment_status,
      admin_notes,
    } = req.body || {};

    let existing: any = db
      .prepare('SELECT * FROM project_enquiries WHERE UPPER(enquiry_number) = ? OR CAST(id AS TEXT) = ?')
      .get(enquiryKey.toUpperCase(), enquiryKey);
    if (!existing && isMongoConnected()) {
      existing = await ProjectEnquiry.findOne({ enquiry_number: enquiryKey.toUpperCase() }).lean();
    }
    if (!existing) {
      return res.status(404).json({ error: 'Custom project enquiry not found.' });
    }

    if (status !== undefined && !ALLOWED_STATUSES.includes(status)) {
      return res.status(400).json({ error: `Invalid enquiry status "${status}".` });
    }

    if (quoted_amount !== undefined && quoted_amount !== null && (!Number.isFinite(Number(quoted_amount)) || Number(quoted_amount) < 0)) {
      return res.status(400).json({ error: 'Quoted amount must be a valid non-negative number.' });
    }

    const nextQuoted = quoted_amount !== undefined ? (quoted_amount === null ? null : Number(quoted_amount)) : existing.quoted_amount;
    const nextAdvance = advance_amount !== undefined ? (advance_amount === null ? null : Number(advance_amount)) : existing.advance_amount;
    const nextStatus = status || existing.status;
    const nextPaymentStatus =
      payment_status ||
      (nextStatus === 'Quotation Sent' && existing.payment_status === 'Not Quoted' ? 'Unpaid' : existing.payment_status);
    const quoteTimestamp = nextStatus === 'Quotation Sent' && !existing.quotation_sent_at ? new Date().toISOString() : existing.quotation_sent_at;

    db.prepare(`
      UPDATE project_enquiries
      SET status = ?,
          quoted_amount = ?,
          advance_amount = ?,
          estimated_days = ?,
          quotation_notes = ?,
          quotation_sent_at = ?,
          payment_status = ?,
          admin_notes = ?,
          updated_at = datetime('now')
      WHERE enquiry_number = ?
    `).run(
      nextStatus,
      nextQuoted,
      nextAdvance,
      estimated_days !== undefined ? estimated_days : existing.estimated_days,
      quotation_notes !== undefined ? quotation_notes : existing.quotation_notes,
      quoteTimestamp,
      nextPaymentStatus,
      admin_notes !== undefined ? admin_notes : existing.admin_notes,
      existing.enquiry_number
    );

    if (isMongoConnected()) {
      await ProjectEnquiry.updateOne(
        { enquiry_number: existing.enquiry_number },
        {
          $set: {
            status: nextStatus,
            quoted_amount: nextQuoted,
            advance_amount: nextAdvance,
            estimated_days: estimated_days !== undefined ? estimated_days : existing.estimated_days,
            quotation_notes: quotation_notes !== undefined ? quotation_notes : existing.quotation_notes,
            quotation_sent_at: quoteTimestamp ? new Date(quoteTimestamp) : null,
            payment_status: nextPaymentStatus,
            admin_notes: admin_notes !== undefined ? admin_notes : existing.admin_notes,
          },
        }
      );
    }

    recordAuditLog(req.user?.email || 'admin', 'update_project_enquiry', 'enquiry', existing.enquiry_number, {
      status: nextStatus,
      quoted_amount: nextQuoted,
      payment_status: nextPaymentStatus,
    });

    const updated = db.prepare('SELECT * FROM project_enquiries WHERE enquiry_number = ?').get(existing.enquiry_number);
    res.json({ message: 'Custom project enquiry updated', enquiry: mapEnquiryRow(updated) });
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to update enquiry', details: err.message });
  }
};

enquiriesRouter.patch('/admin/:id', authenticateToken, requireAdmin, handleAdminUpdate);
enquiriesRouter.put('/admin/:id', authenticateToken, requireAdmin, handleAdminUpdate);
