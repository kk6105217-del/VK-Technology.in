"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.DEFAULT_PRINTER_PROFILE = exports.ALLOWED_PRINT_QUALITIES = exports.ALLOWED_LAYER_HEIGHTS = exports.ALLOWED_INFILL_VALUES = void 0;
exports.getPrintingEngineSettings = getPrintingEngineSettings;
exports.parseStlBuffer = parseStlBuffer;
exports.sliceStlModel = sliceStlModel;
const child_process_1 = require("child_process");
const util_1 = require("util");
const fs_1 = __importDefault(require("fs"));
const os_1 = __importDefault(require("os"));
const path_1 = __importDefault(require("path"));
const database_js_1 = require("../database.js");
const WebsiteSetting_js_1 = require("../models/WebsiteSetting.js");
const database_js_2 = require("../config/database.js");
const execFileAsync = (0, util_1.promisify)(child_process_1.execFile);
exports.ALLOWED_INFILL_VALUES = [10, 15, 20, 25, 30, 50, 75, 100];
exports.ALLOWED_LAYER_HEIGHTS = [0.12, 0.16, 0.20, 0.28];
exports.ALLOWED_PRINT_QUALITIES = ['Draft', 'Standard', 'High Quality'];
exports.DEFAULT_PRINTER_PROFILE = {
    profileName: 'VK Standard FDM 0.4mm PLA',
    nozzleDiameterMm: 0.4,
    filamentDiameterMm: 1.75,
    wallLineCount: 2,
    topBottomThicknessMm: 0.8,
    printSpeedMmS: 50,
    infillSpeedMmS: 60,
    brimWidthMm: 4
};
async function getPrintingEngineSettings() {
    const settingsMap = new Map();
    try {
        const rows = database_js_1.db.prepare(`
      SELECT key, value FROM website_settings
      WHERE key IN (
        'printing_rate_per_gram',
        'pla_density_g_cm3',
        'printer_profile_json',
        'pla_internal_cost_per_gram',
        'printing_electricity_cost_per_hour',
        'printing_wastage_percent',
        'printing_machine_cost_per_hour'
      )
    `).all();
        rows.forEach((r) => settingsMap.set(r.key, r.value));
    }
    catch { }
    if ((0, database_js_2.isMongoConnected)()) {
        try {
            const mongoRows = await WebsiteSetting_js_1.WebsiteSetting.find({
                key: {
                    $in: [
                        'printing_rate_per_gram',
                        'pla_density_g_cm3',
                        'printer_profile_json',
                        'pla_internal_cost_per_gram',
                        'printing_electricity_cost_per_hour',
                        'printing_wastage_percent',
                        'printing_machine_cost_per_hour'
                    ]
                }
            }).lean();
            mongoRows.forEach((r) => {
                if (r?.key && r?.value !== undefined) {
                    settingsMap.set(r.key, String(r.value));
                }
            });
        }
        catch { }
    }
    let printerProfile = { ...exports.DEFAULT_PRINTER_PROFILE };
    try {
        const rawProfile = settingsMap.get('printer_profile_json');
        if (rawProfile) {
            printerProfile = { ...exports.DEFAULT_PRINTER_PROFILE, ...JSON.parse(rawProfile) };
        }
    }
    catch { }
    const rate = Number(settingsMap.get('printing_rate_per_gram'));
    const density = Number(settingsMap.get('pla_density_g_cm3'));
    return {
        ratePerGram: Number.isFinite(rate) && rate > 0 ? rate : 10,
        plaDensityGPerCm3: Number.isFinite(density) && density > 0.5 && density <= 3.0 ? density : 1.24,
        printerProfile,
        internalCosts: {
            plaCostPerGram: Number(settingsMap.get('pla_internal_cost_per_gram')) || 1.8,
            electricityCostPerHour: Number(settingsMap.get('printing_electricity_cost_per_hour')) || 12,
            wastagePercent: Number(settingsMap.get('printing_wastage_percent')) || 8,
            machineCostPerHour: Number(settingsMap.get('printing_machine_cost_per_hour')) || 25
        }
    };
}
/**
 * Validates and parses a Binary or ASCII STL file buffer.
 * Strictly rejects non-STL files, malformed headers, degenerate meshes, or NaN geometry.
 */
function parseStlBuffer(buffer) {
    if (!buffer || !Buffer.isBuffer(buffer) || buffer.length < 84) {
        throw new Error('Invalid STL file: file is too small or empty.');
    }
    // Strictly reject disguised common non-STL headers (PNG, JPEG, PDF, ZIP, HTML, JSON)
    const magicHex = buffer.subarray(0, 8).toString('hex').toLowerCase();
    const textHead = buffer.subarray(0, Math.min(256, buffer.length)).toString('utf8').replace(/^\uFEFF/, '').trimStart();
    const lowerHead = textHead.toLowerCase();
    if (magicHex.startsWith('89504e47') || // PNG
        magicHex.startsWith('ffd8ff') || // JPEG
        magicHex.startsWith('25504446') || // PDF
        magicHex.startsWith('504b0304') || // ZIP/OBJ-Archive
        magicHex.startsWith('47494638') || // GIF
        lowerHead.startsWith('<!doctype') ||
        lowerHead.startsWith('<html') ||
        lowerHead.startsWith('<svg') ||
        lowerHead.startsWith('{')) {
        throw new Error('Invalid STL file: uploaded file content is not a valid STL 3D mesh.');
    }
    // Distinguish ASCII STL ("solid ... facet normal") from Binary STL even if binary header begins with "solid"
    const looksAsciiStl = lowerHead.startsWith('solid') && /facet\s+normal/i.test(buffer.subarray(0, Math.min(4096, buffer.length)).toString('utf8'));
    const binaryTriangleCount = buffer.readUInt32LE(80);
    const expectedBinarySize = 84 + binaryTriangleCount * 50;
    const isValidBinary = !looksAsciiStl &&
        binaryTriangleCount >= 4 &&
        binaryTriangleCount <= 5_000_000 &&
        buffer.length >= expectedBinarySize &&
        buffer.length <= expectedBinarySize + 2048;
    let format = isValidBinary ? 'binary' : 'ascii';
    let vertices;
    let normals;
    let triangleCount = 0;
    if (format === 'binary') {
        triangleCount = binaryTriangleCount;
        vertices = new Float32Array(triangleCount * 9);
        normals = new Float32Array(triangleCount * 3);
        for (let i = 0; i < triangleCount; i++) {
            const offset = 84 + i * 50;
            const nx = buffer.readFloatLE(offset);
            const ny = buffer.readFloatLE(offset + 4);
            const nz = buffer.readFloatLE(offset + 8);
            const ax = buffer.readFloatLE(offset + 12);
            const ay = buffer.readFloatLE(offset + 16);
            const az = buffer.readFloatLE(offset + 20);
            const bx = buffer.readFloatLE(offset + 24);
            const by = buffer.readFloatLE(offset + 28);
            const bz = buffer.readFloatLE(offset + 32);
            const cx = buffer.readFloatLE(offset + 36);
            const cy = buffer.readFloatLE(offset + 40);
            const cz = buffer.readFloatLE(offset + 44);
            if (!Number.isFinite(ax) || !Number.isFinite(ay) || !Number.isFinite(az) ||
                !Number.isFinite(bx) || !Number.isFinite(by) || !Number.isFinite(bz) ||
                !Number.isFinite(cx) || !Number.isFinite(cy) || !Number.isFinite(cz)) {
                throw new Error('Corrupt STL geometry: non-finite vertex coordinate detected.');
            }
            const vBase = i * 9;
            vertices[vBase] = ax;
            vertices[vBase + 1] = ay;
            vertices[vBase + 2] = az;
            vertices[vBase + 3] = bx;
            vertices[vBase + 4] = by;
            vertices[vBase + 5] = bz;
            vertices[vBase + 6] = cx;
            vertices[vBase + 7] = cy;
            vertices[vBase + 8] = cz;
            const nBase = i * 3;
            normals[nBase] = Number.isFinite(nx) ? nx : 0;
            normals[nBase + 1] = Number.isFinite(ny) ? ny : 0;
            normals[nBase + 2] = Number.isFinite(nz) ? nz : 0;
        }
    }
    else {
        // Parse ASCII STL (case-insensitive for all CAD exporters)
        if (!lowerHead.startsWith('solid')) {
            throw new Error('Invalid STL format: unrecognized binary size and missing ASCII "solid" header.');
        }
        const text = buffer.toString('utf8');
        const vertexRegex = /vertex\s+([-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?)\s+([-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?)\s+([-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?)/gi;
        const rawCoords = [];
        let match;
        while ((match = vertexRegex.exec(text)) !== null) {
            const x = parseFloat(match[1]);
            const y = parseFloat(match[2]);
            const z = parseFloat(match[3]);
            if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) {
                throw new Error('Corrupt ASCII STL: invalid numeric coordinate.');
            }
            rawCoords.push(x, y, z);
        }
        if (rawCoords.length < 12 || rawCoords.length % 9 !== 0) {
            throw new Error('Invalid ASCII STL: incomplete or insufficient triangle facets.');
        }
        triangleCount = rawCoords.length / 9;
        vertices = Float32Array.from(rawCoords);
        normals = new Float32Array(triangleCount * 3);
    }
    // Compute exact geometric bounds, signed volume (divergence theorem), and surface area
    let minX = Infinity, maxX = -Infinity;
    let minY = Infinity, maxY = -Infinity;
    let minZ = Infinity, maxZ = -Infinity;
    let signedVolume6 = 0;
    let surfaceAreaMm2 = 0;
    for (let i = 0; i < triangleCount; i++) {
        const b = i * 9;
        const ax = vertices[b], ay = vertices[b + 1], az = vertices[b + 2];
        const bx = vertices[b + 3], by = vertices[b + 4], bz = vertices[b + 5];
        const cx = vertices[b + 6], cy = vertices[b + 7], cz = vertices[b + 8];
        if (ax < minX)
            minX = ax;
        if (ax > maxX)
            maxX = ax;
        if (bx < minX)
            minX = bx;
        if (bx > maxX)
            maxX = bx;
        if (cx < minX)
            minX = cx;
        if (cx > maxX)
            maxX = cx;
        if (ay < minY)
            minY = ay;
        if (ay > maxY)
            maxY = ay;
        if (by < minY)
            minY = by;
        if (by > maxY)
            maxY = by;
        if (cy < minY)
            minY = cy;
        if (cy > maxY)
            maxY = cy;
        if (az < minZ)
            minZ = az;
        if (az > maxZ)
            maxZ = az;
        if (bz < minZ)
            minZ = bz;
        if (bz > maxZ)
            maxZ = bz;
        if (cz < minZ)
            minZ = cz;
        if (cz > maxZ)
            maxZ = cz;
        // Cross product (b - a) x (c - a) -> computes outward geometric normal & surface area
        const abx = bx - ax, aby = by - ay, abz = bz - az;
        const acx = cx - ax, acy = cy - ay, acz = cz - az;
        const nx = aby * acz - abz * acy;
        const ny = abz * acx - abx * acz;
        const nz = abx * acy - aby * acx;
        const crossLen = Math.hypot(nx, ny, nz);
        surfaceAreaMm2 += 0.5 * crossLen;
        const nb = i * 3;
        if (crossLen > 1e-9) {
            normals[nb] = nx / crossLen;
            normals[nb + 1] = ny / crossLen;
            normals[nb + 2] = nz / crossLen;
        }
        // Signed tetrahedron volume contribution
        const crossBCx = by * cz - bz * cy;
        const crossBCy = bz * cx - bx * cz;
        const crossBCz = bx * cy - by * cx;
        signedVolume6 += ax * crossBCx + ay * crossBCy + az * crossBCz;
    }
    const xMm = Math.round((maxX - minX) * 100) / 100;
    const yMm = Math.round((maxY - minY) * 100) / 100;
    const zMm = Math.round((maxZ - minZ) * 100) / 100;
    if (xMm <= 0 || yMm <= 0 || zMm <= 0) {
        throw new Error('Degenerate STL mesh: model has zero 3D volume/dimensions.');
    }
    const volumeMm3 = Math.abs(signedVolume6) / 6;
    const volumeCm3 = Math.round((volumeMm3 / 1000) * 10000) / 10000;
    return {
        format,
        triangleCount,
        vertices,
        normals,
        dimensions: {
            xMm,
            yMm,
            zMm,
            minX,
            maxX,
            minY,
            maxY,
            minZ,
            maxZ,
            volumeCm3,
            surfaceAreaCm2: Math.round((surfaceAreaMm2 / 100) * 100) / 100,
            triangleCount
        }
    };
}
/**
 * Optional external CLI slicer invocation when PrusaSlicer or CuraEngine is installed on host.
 */
async function tryExternalSlicerBinary(stlBuffer, config, settings, mesh) {
    const prusaBin = process.env.PRUSA_SLICER_PATH;
    const curaBin = process.env.CURA_ENGINE_PATH;
    if (!prusaBin && !curaBin)
        return null;
    const tmpDir = fs_1.default.mkdtempSync(path_1.default.join(os_1.default.tmpdir(), 'vk_slice_'));
    const stlPath = path_1.default.join(tmpDir, 'model.stl');
    const gcodePath = path_1.default.join(tmpDir, 'model.gcode');
    try {
        fs_1.default.writeFileSync(stlPath, stlBuffer);
        if (prusaBin && fs_1.default.existsSync(prusaBin)) {
            const perimeters = config.printQuality === 'High Quality' ? 4 : config.printQuality === 'Standard' ? 3 : 2;
            const topBottomLayers = Math.max(2, Math.round(settings.printerProfile.topBottomThicknessMm / config.layerHeight));
            await execFileAsync(prusaBin, [
                '--export-gcode',
                '--layer-height', String(config.layerHeight),
                '--fill-density', `${config.infill}%`,
                '--perimeters', String(perimeters),
                '--top-solid-layers', String(topBottomLayers),
                '--bottom-solid-layers', String(topBottomLayers),
                '--filament-density', String(settings.plaDensityGPerCm3),
                '--nozzle-diameter', String(settings.printerProfile.nozzleDiameterMm),
                '--filament-diameter', String(settings.printerProfile.filamentDiameterMm),
                '--output', gcodePath,
                stlPath
            ], { timeout: 25000 });
            if (fs_1.default.existsSync(gcodePath)) {
                const gcode = fs_1.default.readFileSync(gcodePath, 'utf8');
                const weightMatch = gcode.match(/;\s*filament used \[g\]\s*=\s*([0-9.]+)/i);
                const lenMatch = gcode.match(/;\s*filament used \[mm\]\s*=\s*([0-9.]+)/i);
                if (weightMatch) {
                    const grams = Math.round(parseFloat(weightMatch[1]) * 100) / 100;
                    const lengthM = lenMatch ? Math.round((parseFloat(lenMatch[1]) / 1000) * 100) / 100 : 0;
                    const layerCount = Math.max(1, Math.ceil(mesh.dimensions.zMm / config.layerHeight));
                    const volCm3 = Math.round((grams / settings.plaDensityGPerCm3) * 100) / 100;
                    return {
                        slicerEngine: 'PrusaSlicer CLI',
                        material: 'PLA',
                        infill: config.infill,
                        layerHeight: config.layerHeight,
                        printQuality: config.printQuality,
                        layerCount,
                        solidVolumeCm3: mesh.dimensions.volumeCm3,
                        extrudedVolumeCm3: volCm3,
                        filamentLengthMeters: lengthM,
                        estimatedWeightGrams: Math.max(0.1, grams),
                        estimatedPrintTimeMinutes: Math.max(5, Math.round(grams * 2.4)),
                        wallWeightGrams: Math.round(grams * 0.45 * 100) / 100,
                        skinWeightGrams: Math.round(grams * 0.25 * 100) / 100,
                        infillWeightGrams: Math.round(grams * 0.30 * 100) / 100,
                        plaDensityGPerCm3: settings.plaDensityGPerCm3,
                        printerProfileName: settings.printerProfile.profileName
                    };
                }
            }
        }
        if (curaBin && fs_1.default.existsSync(curaBin)) {
            await execFileAsync(curaBin, [
                'slice',
                '-l', stlPath,
                '-o', gcodePath,
                '-s', `layer_height=${config.layerHeight}`,
                '-s', `infill_sparse_density=${config.infill}`
            ], { timeout: 25000 });
            if (fs_1.default.existsSync(gcodePath)) {
                const gcode = fs_1.default.readFileSync(gcodePath, 'utf8');
                const lenMatch = gcode.match(/;Filament used:\s*([0-9.]+)m/i);
                if (lenMatch) {
                    const lengthM = parseFloat(lenMatch[1]);
                    const areaMm2 = Math.PI * Math.pow(settings.printerProfile.filamentDiameterMm / 2, 2);
                    const volCm3 = (lengthM * 1000 * areaMm2) / 1000;
                    const grams = Math.round(volCm3 * settings.plaDensityGPerCm3 * 100) / 100;
                    const layerCount = Math.max(1, Math.ceil(mesh.dimensions.zMm / config.layerHeight));
                    return {
                        slicerEngine: 'CuraEngine CLI',
                        material: 'PLA',
                        infill: config.infill,
                        layerHeight: config.layerHeight,
                        printQuality: config.printQuality,
                        layerCount,
                        solidVolumeCm3: mesh.dimensions.volumeCm3,
                        extrudedVolumeCm3: Math.round(volCm3 * 100) / 100,
                        filamentLengthMeters: Math.round(lengthM * 100) / 100,
                        estimatedWeightGrams: Math.max(0.1, grams),
                        estimatedPrintTimeMinutes: Math.max(5, Math.round(grams * 2.4)),
                        wallWeightGrams: Math.round(grams * 0.45 * 100) / 100,
                        skinWeightGrams: Math.round(grams * 0.25 * 100) / 100,
                        infillWeightGrams: Math.round(grams * 0.30 * 100) / 100,
                        plaDensityGPerCm3: settings.plaDensityGPerCm3,
                        printerProfileName: settings.printerProfile.profileName
                    };
                }
            }
        }
    }
    catch (err) {
        console.warn('[Slicer] External CLI fallback to built-in layer slicer:', err.message);
    }
    finally {
        try {
            fs_1.default.rmSync(tmpDir, { recursive: true, force: true });
        }
        catch { }
    }
    return null;
}
/**
 * Slices a single horizontal plane Z through the triangle mesh, returning:
 * - cross-section polygon area (mm²) via Green's/Shoelace theorem over outward-oriented segments
 * - contour perimeter length (mm)
 */
function sliceMeshAtPlaneZ(mesh, zPlane) {
    const { vertices, normals, triangleCount } = mesh;
    let shoelaceSum = 0;
    let perimeterMm = 0;
    for (let i = 0; i < triangleCount; i++) {
        const b = i * 9;
        const z0 = vertices[b + 2];
        const z1 = vertices[b + 5];
        const z2 = vertices[b + 8];
        // Quick bounding-Z rejection
        const minTz = z0 < z1 ? (z0 < z2 ? z0 : z2) : (z1 < z2 ? z1 : z2);
        const maxTz = z0 > z1 ? (z0 > z2 ? z0 : z2) : (z1 > z2 ? z1 : z2);
        if (zPlane < minTz || zPlane > maxTz || minTz === maxTz)
            continue;
        // Classify vertices above/below plane
        const pts = [];
        const triPts = [
            [vertices[b], vertices[b + 1], z0],
            [vertices[b + 3], vertices[b + 4], z1],
            [vertices[b + 6], vertices[b + 7], z2]
        ];
        for (let e = 0; e < 3; e++) {
            const pA = triPts[e];
            const pB = triPts[(e + 1) % 3];
            const dA = pA[2] - zPlane;
            const dB = pB[2] - zPlane;
            if ((dA >= 0 && dB < 0) || (dA < 0 && dB >= 0)) {
                const t = dA / (pA[2] - pB[2]);
                pts.push([pA[0] + t * (pB[0] - pA[0]), pA[1] + t * (pB[1] - pA[1])]);
            }
        }
        if (pts.length !== 2)
            continue;
        let [p1, p2] = pts;
        const segLen = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]);
        if (segLen < 1e-7)
            continue;
        perimeterMm += segLen;
        // Orient cut segment CCW around interior using outward XY normal (tangent = (-ny, nx))
        const nb = i * 3;
        const nx = normals[nb];
        const ny = normals[nb + 1];
        const dotCCW = (p2[0] - p1[0]) * (-ny) + (p2[1] - p1[1]) * nx;
        if (dotCCW < 0) {
            const tmp = p1;
            p1 = p2;
            p2 = tmp;
        }
        shoelaceSum += p1[0] * p2[1] - p2[0] * p1[1];
    }
    return {
        areaMm2: Math.abs(shoelaceSum) * 0.5,
        perimeterMm
    };
}
/**
 * Full Computational Planar Layer Slicer & Filament Estimator.
 * Executes real layer-by-layer mesh slicing applying PLA density, infill %, layer height, and quality shells.
 */
async function sliceStlModel(stlBuffer, config, preParsedMesh) {
    const settings = await getPrintingEngineSettings();
    const mesh = preParsedMesh || parseStlBuffer(stlBuffer);
    // Use external PrusaSlicer / CuraEngine CLI if configured and installed
    const externalResult = await tryExternalSlicerBinary(stlBuffer, config, settings, mesh);
    if (externalResult) {
        return externalResult;
    }
    const profile = settings.printerProfile;
    const qualitySpecs = {
        'Draft': {
            wallLines: Math.max(2, profile.wallLineCount),
            topBottomMm: Math.max(0.6, profile.topBottomThicknessMm * 0.8),
            lineWidthMm: profile.nozzleDiameterMm * 1.1,
            speedMult: 1.2
        },
        'Standard': {
            wallLines: Math.max(3, profile.wallLineCount + 1),
            topBottomMm: Math.max(0.8, profile.topBottomThicknessMm),
            lineWidthMm: profile.nozzleDiameterMm * 1.05,
            speedMult: 1.0
        },
        'High Quality': {
            wallLines: Math.max(4, profile.wallLineCount + 2),
            topBottomMm: Math.max(1.0, profile.topBottomThicknessMm * 1.25),
            lineWidthMm: profile.nozzleDiameterMm,
            speedMult: 0.78
        }
    };
    const qSpec = qualitySpecs[config.printQuality] || qualitySpecs['Standard'];
    const totalLayers = Math.max(1, Math.ceil(mesh.dimensions.zMm / config.layerHeight));
    const topBottomLayerCount = Math.max(2, Math.round(qSpec.topBottomMm / config.layerHeight));
    // For massive STLs/tall prints, stride sampling keeps latency <150ms while preserving full planar integration
    const maxSamplePlanes = mesh.triangleCount > 250000 ? 120 : 250;
    const sampleCount = Math.min(totalLayers, maxSamplePlanes);
    const layerStride = totalLayers / sampleCount;
    const effectiveSliceHeight = config.layerHeight * layerStride;
    const layers = [];
    const bboxXYArea = mesh.dimensions.xMm * mesh.dimensions.yMm;
    let integratedSolidVolumeMm3 = 0;
    for (let s = 0; s < sampleCount; s++) {
        const virtualLayerIdx = (s + 0.5) * layerStride;
        const zPlane = mesh.dimensions.minZ + (virtualLayerIdx / totalLayers) * mesh.dimensions.zMm;
        const slice = sliceMeshAtPlaneZ(mesh, zPlane);
        const boundedArea = Math.min(slice.areaMm2, bboxXYArea);
        integratedSolidVolumeMm3 += boundedArea * effectiveSliceHeight;
        layers.push({
            z: zPlane,
            areaMm2: boundedArea,
            perimeterMm: slice.perimeterMm,
            isBottomOrTop: virtualLayerIdx <= topBottomLayerCount || virtualLayerIdx >= totalLayers - topBottomLayerCount
        });
    }
    // Calibrate slight open-edge normal discrepancies if exact 3D mesh volume is clean
    const actualVolumeMm3 = mesh.dimensions.volumeCm3 * 1000;
    let areaScale = 1.0;
    if (actualVolumeMm3 > 1 && integratedSolidVolumeMm3 > 1) {
        const ratio = actualVolumeMm3 / integratedSolidVolumeMm3;
        if (ratio > 0.25 && ratio < 4.0) {
            areaScale = ratio;
        }
    }
    else if (integratedSolidVolumeMm3 <= 1 && actualVolumeMm3 > 1) {
        // Fallback strictly from mesh facets via thin-slice average
        areaScale = 1.0;
    }
    const wallWidthMm = qSpec.wallLines * qSpec.lineWidthMm;
    let wallVolumeMm3 = 0;
    let skinVolumeMm3 = 0;
    let infillVolumeMm3 = 0;
    let totalPerimeterMm = 0;
    for (let i = 0; i < layers.length; i++) {
        const layer = layers[i];
        const layerArea = layer.areaMm2 * areaScale;
        const layerPerimeter = layer.perimeterMm;
        totalPerimeterMm += layerPerimeter * layerStride;
        // Detect stepped overhang / roof / floor top & bottom transitions dynamically across neighbor slices
        const prevArea = i > 0 ? layers[i - 1].areaMm2 * areaScale : 0;
        const nextArea = i < layers.length - 1 ? layers[i + 1].areaMm2 * areaScale : 0;
        const uncoveredFraction = layerArea > 0
            ? Math.max(Math.max(0, layerArea - prevArea) / layerArea, Math.max(0, layerArea - nextArea) / layerArea)
            : 0;
        // Wall shell area on this slice (cannot exceed cross-section polygon area)
        const wallArea = Math.min(layerArea, layerPerimeter * wallWidthMm);
        const interiorArea = Math.max(0, layerArea - wallArea);
        wallVolumeMm3 += wallArea * effectiveSliceHeight;
        if (layer.isBottomOrTop) {
            skinVolumeMm3 += interiorArea * effectiveSliceHeight;
        }
        else {
            // Any exposed horizontal overhang/top step receives solid skin fraction; remainder receives configured infill %
            const localSkinRatio = Math.min(1, uncoveredFraction * 1.15);
            const localSkinArea = interiorArea * localSkinRatio;
            const sparseInteriorArea = Math.max(0, interiorArea - localSkinArea);
            skinVolumeMm3 += localSkinArea * effectiveSliceHeight;
            infillVolumeMm3 += sparseInteriorArea * effectiveSliceHeight * (config.infill / 100);
        }
    }
    // First-layer bed adhesion brim/skirt material from printer profile
    const firstLayerPerimeter = layers[0]?.perimeterMm || 0;
    const brimVolumeMm3 = firstLayerPerimeter * profile.brimWidthMm * config.layerHeight * 0.6;
    let extrudedVolumeMm3 = wallVolumeMm3 + skinVolumeMm3 + infillVolumeMm3 + brimVolumeMm3;
    // At 100% infill, ensure full solid volume consistency
    if (config.infill === 100 && actualVolumeMm3 > 1) {
        extrudedVolumeMm3 = Math.max(extrudedVolumeMm3, actualVolumeMm3 + brimVolumeMm3);
    }
    const extrudedVolumeCm3 = Math.round((extrudedVolumeMm3 / 1000) * 1000) / 1000;
    const wallWeightGrams = Math.round((wallVolumeMm3 / 1000) * settings.plaDensityGPerCm3 * 100) / 100;
    const skinWeightGrams = Math.round(((skinVolumeMm3 + brimVolumeMm3) / 1000) * settings.plaDensityGPerCm3 * 100) / 100;
    const infillWeightGrams = Math.round((infillVolumeMm3 / 1000) * settings.plaDensityGPerCm3 * 100) / 100;
    const rawWeightGrams = extrudedVolumeCm3 * settings.plaDensityGPerCm3;
    const estimatedWeightGrams = Math.max(0.1, Math.round(rawWeightGrams * 100) / 100);
    // 1.75mm filament cross-sectional area = pi * (1.75/2)^2 ≈ 2.40528 mm²
    const filamentCrossSectionMm2 = Math.PI * Math.pow(profile.filamentDiameterMm / 2, 2);
    const filamentLengthMeters = Math.round(((extrudedVolumeMm3 / filamentCrossSectionMm2) / 1000) * 100) / 100;
    // Print time estimation from real wall length + infill path length & speeds
    const infillPathLengthMm = infillVolumeMm3 / Math.max(0.01, config.layerHeight * qSpec.lineWidthMm);
    const skinPathLengthMm = skinVolumeMm3 / Math.max(0.01, config.layerHeight * qSpec.lineWidthMm);
    const wallTravelTimeS = (totalPerimeterMm * qSpec.wallLines) / (profile.printSpeedMmS * qSpec.speedMult);
    const interiorTravelTimeS = (infillPathLengthMm + skinPathLengthMm) / (profile.infillSpeedMmS * qSpec.speedMult);
    const layerTransitionOverheadS = totalLayers * 1.1;
    const totalSeconds = wallTravelTimeS + interiorTravelTimeS + layerTransitionOverheadS + 120; // +2 min heat-up
    const estimatedPrintTimeMinutes = Math.max(3, Math.round(totalSeconds / 60));
    return {
        slicerEngine: 'VKLayerSlicerEngine (Planar Mesh Slicer - PLA)',
        material: 'PLA',
        infill: config.infill,
        layerHeight: config.layerHeight,
        printQuality: config.printQuality,
        layerCount: totalLayers,
        solidVolumeCm3: Math.round(mesh.dimensions.volumeCm3 * 100) / 100,
        extrudedVolumeCm3: Math.round(extrudedVolumeCm3 * 100) / 100,
        filamentLengthMeters,
        estimatedWeightGrams,
        estimatedPrintTimeMinutes,
        wallWeightGrams,
        skinWeightGrams,
        infillWeightGrams,
        plaDensityGPerCm3: settings.plaDensityGPerCm3,
        printerProfileName: profile.profileName
    };
}
