import crypto from 'crypto';
import fs from 'fs';
import os from 'os';
import path from 'path';
import mongoose from 'mongoose';
import { Readable } from 'stream';
import { db } from '../database.js';
import { isMongoConnected } from '../config/database.js';
import { ParsedStlMesh } from './stlSlicer.js';

export interface StoredStlRecord {
  fileId: string;
  userId?: number | null;
  guestId?: string | null;
  originalFileName: string;
  sanitizedFileName: string;
  fileSize: number;
  diskPath?: string | null;
  gridfsId?: string | null;
  dimensions: ParsedStlMesh['dimensions'];
  sha256Hash: string;
}

export function getPrivateStlDir(): string {
  const isServerless = Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME);
  const dir = isServerless
    ? path.join(os.tmpdir(), 'vk_stl_private')
    : path.resolve(process.cwd(), 'storage', 'stl');
  try {
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  } catch {}
  return dir;
}

export function sanitizeStlFilename(originalName: string): string {
  const base = path.basename(originalName || 'model.stl')
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .replace(/\.+/g, '.')
    .replace(/^_+|_+$/g, '');
  const withExt = base.toLowerCase().endsWith('.stl') ? base : `${base}.stl`;
  return withExt.slice(0, 120) || 'model.stl';
}

/**
 * Stores uploaded STL binary outside public static directories and outside ordinary MongoDB documents.
 * Uses MongoDB GridFS (`stl_files` bucket) when connected + private disk cache fallback.
 */
export async function storeStlFileSecurely(params: {
  buffer: Buffer;
  originalFileName: string;
  userId?: number | null;
  guestId?: string | null;
  dimensions: ParsedStlMesh['dimensions'];
}): Promise<StoredStlRecord> {
  const fileId = `stl_${Date.now()}_${crypto.randomBytes(6).toString('hex')}`;
  const sanitizedFileName = sanitizeStlFilename(params.originalFileName);
  const sha256Hash = crypto.createHash('sha256').update(params.buffer).digest('hex');

  let diskPath: string | null = null;
  let gridfsId: string | null = null;

  // 1. Write to private non-public storage directory
  try {
    const dir = getPrivateStlDir();
    const targetPath = path.join(dir, `${fileId}.stl`);
    fs.writeFileSync(targetPath, params.buffer);
    diskPath = targetPath;
  } catch (err: any) {
    console.warn('[STLStorage] Disk write note:', err.message);
  }

  // 2. Store large binary safely in MongoDB GridFS bucket (never embedded inside CustomPrintingOrder docs)
  if (isMongoConnected() && mongoose.connection.db) {
    try {
      const bucket = new mongoose.mongo.GridFSBucket(mongoose.connection.db, {
        bucketName: 'stl_files'
      });

      gridfsId = await new Promise<string>((resolve, reject) => {
        const uploadStream = bucket.openUploadStream(`${fileId}_${sanitizedFileName}`, {
          contentType: 'model/stl',
          metadata: {
            fileId,
            originalFileName: sanitizedFileName,
            userId: params.userId || null,
            guestId: params.guestId || null,
            sha256Hash
          }
        });
        Readable.from(params.buffer)
          .pipe(uploadStream)
          .on('error', reject)
          .on('finish', () => resolve(String(uploadStream.id)));
      });
    } catch (gridErr: any) {
      console.warn('[STLStorage] GridFS store warning:', gridErr.message);
    }
  }

  // 3. Persist file metadata in SQLite
  db.prepare(`
    INSERT INTO stl_files (
      file_id, user_id, guest_id, original_file_name, sanitized_file_name,
      file_size, disk_path, gridfs_id, dimensions_json, sha256_hash
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    fileId,
    params.userId || null,
    params.guestId || null,
    params.originalFileName,
    sanitizedFileName,
    params.buffer.length,
    diskPath,
    gridfsId,
    JSON.stringify(params.dimensions),
    sha256Hash
  );

  return {
    fileId,
    userId: params.userId || null,
    guestId: params.guestId || null,
    originalFileName: params.originalFileName,
    sanitizedFileName,
    fileSize: params.buffer.length,
    diskPath,
    gridfsId,
    dimensions: params.dimensions,
    sha256Hash
  };
}

export async function getStlMetadata(fileId: string): Promise<StoredStlRecord | null> {
  try {
    const row = db.prepare('SELECT * FROM stl_files WHERE file_id = ?').get(fileId) as any;
    if (row) {
      let dims: any = {};
      try { dims = JSON.parse(row.dimensions_json || '{}'); } catch {}
      return {
        fileId: row.file_id,
        userId: row.user_id,
        guestId: row.guest_id,
        originalFileName: row.original_file_name,
        sanitizedFileName: row.sanitized_file_name,
        fileSize: Number(row.file_size || 0),
        diskPath: row.disk_path,
        gridfsId: row.gridfs_id,
        dimensions: dims,
        sha256Hash: row.sha256_hash
      };
    }
  } catch {}

  // Fallback lookup in GridFS files collection if serverless cold start lost SQLite /tmp metadata
  if (isMongoConnected() && mongoose.connection.db) {
    try {
      const filesCol = mongoose.connection.db.collection('stl_files.files');
      const gfile: any = await filesCol.findOne({ 'metadata.fileId': fileId });
      if (gfile) {
        return {
          fileId,
          userId: gfile.metadata?.userId || null,
          guestId: gfile.metadata?.guestId || null,
          originalFileName: gfile.metadata?.originalFileName || 'model.stl',
          sanitizedFileName: gfile.metadata?.originalFileName || 'model.stl',
          fileSize: Number(gfile.length || 0),
          gridfsId: String(gfile._id),
          dimensions: gfile.metadata?.dimensions || { xMm: 0, yMm: 0, zMm: 0 },
          sha256Hash: gfile.metadata?.sha256Hash || ''
        };
      }
    } catch {}
  }

  return null;
}

export async function readStlBuffer(fileId: string): Promise<Buffer | null> {
  const meta = await getStlMetadata(fileId);

  // 1. Try local disk path first
  const candidatePath = meta?.diskPath || path.join(getPrivateStlDir(), `${fileId}.stl`);
  try {
    if (candidatePath && fs.existsSync(candidatePath)) {
      return fs.readFileSync(candidatePath);
    }
  } catch {}

  // 2. Fallback to GridFS when running across serverless containers
  if (isMongoConnected() && mongoose.connection.db && meta?.gridfsId) {
    try {
      const bucket = new mongoose.mongo.GridFSBucket(mongoose.connection.db, {
        bucketName: 'stl_files'
      });
      const objId = new mongoose.Types.ObjectId(meta.gridfsId);
      const chunks: Buffer[] = [];
      return await new Promise<Buffer>((resolve, reject) => {
        bucket
          .openDownloadStream(objId)
          .on('data', (chunk: Buffer) => chunks.push(chunk))
          .on('error', reject)
          .on('end', () => resolve(Buffer.concat(chunks)));
      });
    } catch (err: any) {
      console.warn('[STLStorage] GridFS read warning:', err.message);
    }
  }

  return null;
}

export async function deleteStlFile(fileId: string): Promise<void> {
  const meta = await getStlMetadata(fileId);
  if (meta?.diskPath && fs.existsSync(meta.diskPath)) {
    try { fs.unlinkSync(meta.diskPath); } catch {}
  }
  if (isMongoConnected() && mongoose.connection.db && meta?.gridfsId) {
    try {
      const bucket = new mongoose.mongo.GridFSBucket(mongoose.connection.db, {
        bucketName: 'stl_files'
      });
      await bucket.delete(new mongoose.Types.ObjectId(meta.gridfsId));
    } catch {}
  }
  try {
    db.prepare('DELETE FROM stl_files WHERE file_id = ?').run(fileId);
  } catch {}
}
