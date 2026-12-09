"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.getPrivateStlDir = getPrivateStlDir;
exports.sanitizeStlFilename = sanitizeStlFilename;
exports.storeStlFileSecurely = storeStlFileSecurely;
exports.storeStlUploadChunk = storeStlUploadChunk;
exports.assembleStlUploadChunks = assembleStlUploadChunks;
exports.getStlMetadata = getStlMetadata;
exports.readStlBuffer = readStlBuffer;
exports.deleteStlFile = deleteStlFile;
const crypto_1 = __importDefault(require("crypto"));
const fs_1 = __importDefault(require("fs"));
const os_1 = __importDefault(require("os"));
const path_1 = __importDefault(require("path"));
const mongoose_1 = __importDefault(require("mongoose"));
const stream_1 = require("stream");
const database_js_1 = require("../database.js");
const database_js_2 = require("../config/database.js");
function getPrivateStlDir() {
    const isServerless = Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME);
    const dir = isServerless
        ? path_1.default.join(os_1.default.tmpdir(), 'vk_stl_private')
        : path_1.default.resolve(process.cwd(), 'storage', 'stl');
    try {
        if (!fs_1.default.existsSync(dir)) {
            fs_1.default.mkdirSync(dir, { recursive: true });
        }
    }
    catch { }
    return dir;
}
function sanitizeStlFilename(originalName) {
    const base = path_1.default.basename(originalName || 'model.stl')
        .replace(/[^a-zA-Z0-9._-]/g, '_')
        .replace(/\.+/g, '.')
        .replace(/^_+|_+$/g, '');
    const withExt = base.toLowerCase().endsWith('.stl') ? base : `${base}.stl`;
    return withExt.slice(0, 120) || 'model.stl';
}
/**
 * Stores uploaded STL binary outside public static directories and outside ordinary MongoDB documents.
 * Uses persistent MongoDB GridFS (`stl_files` bucket) when connected + private disk cache fallback.
 */
async function storeStlFileSecurely(params) {
    const fileId = `stl_${Date.now()}_${crypto_1.default.randomBytes(6).toString('hex')}`;
    const sanitizedFileName = sanitizeStlFilename(params.originalFileName);
    const sha256Hash = crypto_1.default.createHash('sha256').update(params.buffer).digest('hex');
    let diskPath = null;
    let gridfsId = null;
    // 1. Write to private local disk cache (fast reads on dedicated Node hosts)
    try {
        const dir = getPrivateStlDir();
        const targetPath = path_1.default.join(dir, `${fileId}.stl`);
        fs_1.default.writeFileSync(targetPath, params.buffer);
        diskPath = targetPath;
    }
    catch (err) {
        console.warn('[STLStorage] Disk write note:', err.message);
    }
    // 2. Persist STL binary in MongoDB GridFS bucket (`stl_files`), preserving complete dimensions metadata
    if ((0, database_js_2.isMongoConnected)() && mongoose_1.default.connection.db) {
        try {
            const filesCol = mongoose_1.default.connection.db.collection('stl_files.files');
            await filesCol.createIndex({ 'metadata.fileId': 1 }).catch(() => { });
            const bucket = new mongoose_1.default.mongo.GridFSBucket(mongoose_1.default.connection.db, {
                bucketName: 'stl_files'
            });
            gridfsId = await new Promise((resolve, reject) => {
                const uploadStream = bucket.openUploadStream(`${fileId}_${sanitizedFileName}`, {
                    contentType: 'model/stl',
                    metadata: {
                        fileId,
                        originalFileName: sanitizedFileName,
                        userId: params.userId || null,
                        guestId: params.guestId || null,
                        dimensions: params.dimensions,
                        sha256Hash
                    }
                });
                stream_1.Readable.from(params.buffer)
                    .pipe(uploadStream)
                    .on('error', reject)
                    .on('finish', () => resolve(String(uploadStream.id)));
            });
        }
        catch (gridErr) {
            console.warn('[STLStorage] GridFS store warning:', gridErr.message);
        }
    }
    // 3. Persist file metadata in SQLite
    database_js_1.db.prepare(`
    INSERT INTO stl_files (
      file_id, user_id, guest_id, original_file_name, sanitized_file_name,
      file_size, disk_path, gridfs_id, dimensions_json, sha256_hash
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(fileId, params.userId || null, params.guestId || null, params.originalFileName, sanitizedFileName, params.buffer.length, diskPath, gridfsId, JSON.stringify(params.dimensions), sha256Hash);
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
// Persistent Chunk Upload Staging (supports up to 50 MB across Vercel 4.5 MB serverless limit)
async function storeStlUploadChunk(params) {
    const safeId = params.uploadId.replace(/[^a-zA-Z0-9_-]/g, '');
    if (!safeId)
        throw new Error('Invalid uploadId');
    // Local chunk staging directory
    try {
        const chunkDir = path_1.default.join(getPrivateStlDir(), 'chunks', safeId);
        if (!fs_1.default.existsSync(chunkDir))
            fs_1.default.mkdirSync(chunkDir, { recursive: true });
        fs_1.default.writeFileSync(path_1.default.join(chunkDir, `${params.chunkIndex}.part`), params.chunkBuffer);
    }
    catch { }
    // MongoDB persistent chunk staging (cross-container safe on Vercel)
    if ((0, database_js_2.isMongoConnected)() && mongoose_1.default.connection.db) {
        const chunksCol = mongoose_1.default.connection.db.collection('stl_upload_chunks');
        await chunksCol.createIndex({ uploadId: 1, chunkIndex: 1 }, { unique: true }).catch(() => { });
        await chunksCol.createIndex({ createdAt: 1 }, { expireAfterSeconds: 3600 }).catch(() => { });
        await chunksCol.updateOne({ uploadId: safeId, chunkIndex: params.chunkIndex }, {
            $set: {
                uploadId: safeId,
                chunkIndex: params.chunkIndex,
                totalChunks: params.totalChunks,
                data: params.chunkBuffer,
                createdAt: new Date()
            }
        }, { upsert: true });
    }
}
async function assembleStlUploadChunks(uploadId, totalChunks) {
    const safeId = uploadId.replace(/[^a-zA-Z0-9_-]/g, '');
    if (!safeId)
        throw new Error('Invalid uploadId');
    // Prefer MongoDB chunks if connected (handles Vercel multi-container requests)
    if ((0, database_js_2.isMongoConnected)() && mongoose_1.default.connection.db) {
        const chunksCol = mongoose_1.default.connection.db.collection('stl_upload_chunks');
        const docs = await chunksCol
            .find({ uploadId: safeId })
            .sort({ chunkIndex: 1 })
            .toArray();
        if (docs.length === totalChunks) {
            const buffers = docs.map((d) => Buffer.isBuffer(d.data) ? d.data : Buffer.from(d.data.buffer || d.data));
            await chunksCol.deleteMany({ uploadId: safeId }).catch(() => { });
            try {
                const chunkDir = path_1.default.join(getPrivateStlDir(), 'chunks', safeId);
                if (fs_1.default.existsSync(chunkDir))
                    fs_1.default.rmSync(chunkDir, { recursive: true, force: true });
            }
            catch { }
            return Buffer.concat(buffers);
        }
    }
    // Fallback to local disk chunks
    const chunkDir = path_1.default.join(getPrivateStlDir(), 'chunks', safeId);
    const parts = [];
    for (let i = 0; i < totalChunks; i++) {
        const p = path_1.default.join(chunkDir, `${i}.part`);
        if (!fs_1.default.existsSync(p)) {
            throw new Error(`Missing upload chunk ${i + 1} of ${totalChunks}. Please retry upload.`);
        }
        parts.push(fs_1.default.readFileSync(p));
    }
    try {
        fs_1.default.rmSync(chunkDir, { recursive: true, force: true });
    }
    catch { }
    return Buffer.concat(parts);
}
async function getStlMetadata(fileId) {
    try {
        const row = database_js_1.db.prepare('SELECT * FROM stl_files WHERE file_id = ?').get(fileId);
        if (row) {
            let dims = {};
            try {
                dims = JSON.parse(row.dimensions_json || '{}');
            }
            catch { }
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
    }
    catch { }
    // Persistent GridFS lookup across Vercel serverless restarts / cold starts
    if ((0, database_js_2.isMongoConnected)() && mongoose_1.default.connection.db) {
        try {
            const filesCol = mongoose_1.default.connection.db.collection('stl_files.files');
            const gfile = await filesCol.findOne({ 'metadata.fileId': fileId });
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
        }
        catch { }
    }
    return null;
}
async function readStlBuffer(fileId) {
    const meta = await getStlMetadata(fileId);
    // 1. Try local disk path first
    const candidatePath = meta?.diskPath || path_1.default.join(getPrivateStlDir(), `${fileId}.stl`);
    try {
        if (candidatePath && fs_1.default.existsSync(candidatePath)) {
            return fs_1.default.readFileSync(candidatePath);
        }
    }
    catch { }
    // 2. Fallback to persistent GridFS across serverless containers
    if ((0, database_js_2.isMongoConnected)() && mongoose_1.default.connection.db && meta?.gridfsId) {
        try {
            const bucket = new mongoose_1.default.mongo.GridFSBucket(mongoose_1.default.connection.db, {
                bucketName: 'stl_files'
            });
            const objId = new mongoose_1.default.Types.ObjectId(meta.gridfsId);
            const chunks = [];
            return await new Promise((resolve, reject) => {
                bucket
                    .openDownloadStream(objId)
                    .on('data', (chunk) => chunks.push(chunk))
                    .on('error', reject)
                    .on('end', () => resolve(Buffer.concat(chunks)));
            });
        }
        catch (err) {
            console.warn('[STLStorage] GridFS read warning:', err.message);
        }
    }
    return null;
}
async function deleteStlFile(fileId) {
    const meta = await getStlMetadata(fileId);
    if (meta?.diskPath && fs_1.default.existsSync(meta.diskPath)) {
        try {
            fs_1.default.unlinkSync(meta.diskPath);
        }
        catch { }
    }
    if ((0, database_js_2.isMongoConnected)() && mongoose_1.default.connection.db && meta?.gridfsId) {
        try {
            const bucket = new mongoose_1.default.mongo.GridFSBucket(mongoose_1.default.connection.db, {
                bucketName: 'stl_files'
            });
            await bucket.delete(new mongoose_1.default.Types.ObjectId(meta.gridfsId));
        }
        catch { }
    }
    try {
        database_js_1.db.prepare('DELETE FROM stl_files WHERE file_id = ?').run(fileId);
    }
    catch { }
}
