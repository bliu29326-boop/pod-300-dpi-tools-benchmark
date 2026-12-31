#!/usr/bin/env node
/**
 * Standalone zero-dependency 100-file ZIP volume splitter & extraction verifier.
 * Independently reproduces:
 * 1. Etsy <=18.8 MB decimal split on a deterministic 100-file mixed PNG/JPG batch (~64 MB)
 *    with full ZIP STORE packing, ZIP central-directory parsing, full extraction,
 *    and 100/100 SHA-256 verification.
 * 2. Single ZIP mode planning & packing check (<=240 MB flat archive).
 * 3. Oversized single-file (>18.8 MB) isolation check.
 * Requires Node.js 18+ with zero external packages.
 */

import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const REPORT_PATH = path.join(ROOT, 'reports', 'etsy-100-file-zip-report.json');

const ETSY_MAX_ZIP_BYTES = 20_000_000;
const ETSY_SAFE_ZIP_BYTES = 18_800_000;
const ETSY_MAX_LISTING_FILES = 5;
const BROWSER_SAFE_ZIP_BYTES = 240_000_000;
const ZIP_ENTRY_OVERHEAD_BYTES = 256;
const ZIP_ARCHIVE_OVERHEAD_BYTES = 1024;

function sha256(bytes) {
  return createHash('sha256').update(bytes).digest('hex');
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(bytes) {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

/** Minimal spec-compliant ZIP STORE writer (compression method 0, CRC32 verified). */
function buildStoreZip(entries) {
  const localParts = [];
  const centralParts = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBytes = Buffer.from(entry.filename, 'utf8');
    const data = entry.bytes;
    const crc = crc32(data);

    const localHeader = Buffer.alloc(30 + nameBytes.length);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4);
    localHeader.writeUInt16LE(0, 6);
    localHeader.writeUInt16LE(0, 8); // STORE
    localHeader.writeUInt16LE(0, 10);
    localHeader.writeUInt16LE(0, 12);
    localHeader.writeUInt32LE(crc, 14);
    localHeader.writeUInt32LE(data.length, 18);
    localHeader.writeUInt32LE(data.length, 22);
    localHeader.writeUInt16LE(nameBytes.length, 26);
    localHeader.writeUInt16LE(0, 28);
    nameBytes.copy(localHeader, 30);

    localParts.push(localHeader, data);

    const cdHeader = Buffer.alloc(46 + nameBytes.length);
    cdHeader.writeUInt32LE(0x02014b50, 0);
    cdHeader.writeUInt16LE(20, 4);
    cdHeader.writeUInt16LE(20, 6);
    cdHeader.writeUInt16LE(0, 8);
    cdHeader.writeUInt16LE(0, 10);
    cdHeader.writeUInt16LE(0, 12);
    cdHeader.writeUInt16LE(0, 14);
    cdHeader.writeUInt32LE(crc, 16);
    cdHeader.writeUInt32LE(data.length, 20);
    cdHeader.writeUInt32LE(data.length, 24);
    cdHeader.writeUInt16LE(nameBytes.length, 28);
    cdHeader.writeUInt16LE(0, 30);
    cdHeader.writeUInt16LE(0, 32);
    cdHeader.writeUInt16LE(0, 34);
    cdHeader.writeUInt16LE(0, 36);
    cdHeader.writeUInt32LE(0, 38);
    cdHeader.writeUInt32LE(offset, 42);
    nameBytes.copy(cdHeader, 46);
    centralParts.push(cdHeader);

    offset += localHeader.length + data.length;
  }

  const cdBuf = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(cdBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, cdBuf, eocd]);
}

/** Independent ZIP STORE extractor & CRC32 verifier. */
function extractAndVerifyStoreZip(zipBuf) {
  let eocdPos = -1;
  for (let i = zipBuf.length - 22; i >= Math.max(0, zipBuf.length - 65557); i--) {
    if (zipBuf.readUInt32LE(i) === 0x06054b50) {
      eocdPos = i;
      break;
    }
  }
  assert.ok(eocdPos >= 0, 'EOCD signature not found');
  const totalEntries = zipBuf.readUInt16LE(eocdPos + 10);
  const cdOffset = zipBuf.readUInt32LE(eocdPos + 16);

  const extracted = [];
  let pos = cdOffset;
  for (let i = 0; i < totalEntries; i++) {
    assert.equal(zipBuf.readUInt32LE(pos), 0x02014b50, 'Invalid central directory signature');
    const method = zipBuf.readUInt16LE(pos + 10);
    assert.equal(method, 0, 'Expected STORE method (0)');
    const expectedCrc = zipBuf.readUInt32LE(pos + 16);
    const compSize = zipBuf.readUInt32LE(pos + 20);
    const nameLen = zipBuf.readUInt16LE(pos + 28);
    const extraLen = zipBuf.readUInt16LE(pos + 30);
    const commentLen = zipBuf.readUInt16LE(pos + 32);
    const localOff = zipBuf.readUInt32LE(pos + 42);
    const filename = zipBuf.subarray(pos + 46, pos + 46 + nameLen).toString('utf8');

    assert.equal(zipBuf.readUInt32LE(localOff), 0x04034b50, 'Invalid local header signature');
    const localNameLen = zipBuf.readUInt16LE(localOff + 26);
    const localExtraLen = zipBuf.readUInt16LE(localOff + 28);
    const dataStart = localOff + 30 + localNameLen + localExtraLen;
    const payload = zipBuf.subarray(dataStart, dataStart + compSize);
    assert.equal(crc32(payload), expectedCrc, `CRC32 mismatch on extracted file ${filename}`);

    extracted.push({ filename, bytes: payload });
    pos += 46 + nameLen + extraLen + commentLen;
  }
  return extracted;
}

function planZipVolumes(items, maxBytes) {
  const volumes = [];
  let current = [];
  let currentBytes = ZIP_ARCHIVE_OVERHEAD_BYTES;
  for (const item of items) {
    const est = item.bytes.length + ZIP_ENTRY_OVERHEAD_BYTES;
    if (current.length > 0 && currentBytes + est > maxBytes) {
      volumes.push(current);
      current = [];
      currentBytes = ZIP_ARCHIVE_OVERHEAD_BYTES;
    }
    current.push(item);
    currentBytes += est;
  }
  if (current.length > 0) volumes.push(current);
  return volumes;
}

// 1. Build deterministic 100-file mixed PNG/JPG batch (64,000,000 bytes payload)
const entries = [];
const expectedHashes = new Map();
for (let i = 0; i < 100; i++) {
  const isPng = i % 2 === 0;
  const buf = Buffer.allocUnsafe(640_000);
  let x = (i + 7) * 2654435761;
  for (let k = 0; k < buf.length; k++) {
    x = (Math.imul(x, 1664525) + 1013904223) >>> 0;
    buf[k] = (x >>> 24) & 0xff;
  }
  const filename = `paper-${String(i + 1).padStart(3, '0')}-300dpi.${isPng ? 'png' : 'jpg'}`;
  expectedHashes.set(filename, sha256(buf));
  entries.push({ filename, bytes: buf });
}

// 2. Run Etsy <=18.8 MB mode split + pack + independent extraction + SHA-256 verification
const t0 = performance.now();
const plannedEtsy = planZipVolumes(entries, ETSY_SAFE_ZIP_BYTES);
const etsyVolumes = plannedEtsy.map((chunk, idx) => {
  const zipBuf = buildStoreZip(chunk);
  const partNum = String(idx + 1).padStart(2, '0');
  const filename = `huetray-300dpi-etsy-part${partNum}.zip`;
  assert.ok(zipBuf.length <= ETSY_SAFE_ZIP_BYTES, `${filename} exceeded 18.8 MB`);
  assert.ok(zipBuf.length < ETSY_MAX_ZIP_BYTES, `${filename} exceeded 20 MB`);
  return { filename, files: chunk.length, bytes: zipBuf.length, zipBuf };
});
const elapsedMs = Math.round(performance.now() - t0);

const extractedHashes = new Map();
for (const vol of etsyVolumes) {
  const files = extractAndVerifyStoreZip(vol.zipBuf);
  assert.equal(files.length, vol.files);
  for (const f of files) {
    assert.equal(extractedHashes.has(f.filename), false, `Duplicate file ${f.filename}`);
    extractedHashes.set(f.filename, sha256(f.bytes));
  }
}
assert.equal(extractedHashes.size, 100);
let mismatches = 0;
for (const [name, expected] of expectedHashes.entries()) {
  if (extractedHashes.get(name) !== expected) mismatches++;
}
assert.equal(mismatches, 0, 'SHA-256 mismatch detected after extraction');

// 3. Run Single ZIP mode check (<=240 MB flat archive)
const plannedSingle = planZipVolumes(entries, BROWSER_SAFE_ZIP_BYTES);
assert.equal(plannedSingle.length, 1, '64 MB batch should pack into 1 flat ZIP in Single ZIP mode');
const singleZipBuf = buildStoreZip(plannedSingle[0]);
const singleExtracted = extractAndVerifyStoreZip(singleZipBuf);
assert.equal(singleExtracted.length, 100);

// 4. Oversized single-file (>18.8 MB) isolation check
const mixedOversized = [
  { filename: 'small-a.jpg', bytes: Buffer.alloc(4_000_000, 1) },
  { filename: 'huge-single.png', bytes: Buffer.alloc(21_000_000, 2) },
  { filename: 'small-b.jpg', bytes: Buffer.alloc(4_000_000, 3) },
];
const mixedVolumes = planZipVolumes(mixedOversized, ETSY_SAFE_ZIP_BYTES).map((chunk) => {
  const buf = buildStoreZip(chunk);
  return {
    bytes: buf.length,
    oversizedFiles: buf.length > ETSY_SAFE_ZIP_BYTES ? chunk.map((c) => c.filename) : [],
  };
});
const flagged = mixedVolumes.flatMap((v) => v.oversizedFiles);
assert.deepEqual(flagged, ['huge-single.png']);

const report = {
  generatedAt: '2026-12-31',
  environment: {
    nodeVersion: process.version,
    platform: `${os.platform()}-${os.arch()}`,
  },
  engine: 'Zero-dependency reproducible ZIP STORE verifier (scripts/verify-zip.mjs)',
  etsySafeLimitBytes: ETSY_SAFE_ZIP_BYTES,
  etsyOfficialPerFileCapBytes: ETSY_MAX_ZIP_BYTES,
  etsyOfficialListingSlotsCap: ETSY_MAX_LISTING_FILES,
  singleZipTargetBytes: BROWSER_SAFE_ZIP_BYTES,
  inputFiles: entries.length,
  totalInputBytes: entries.reduce((s, e) => s + e.bytes.length, 0),
  etsyMode: {
    volumeCount: etsyVolumes.length,
    etsyFiveSlotStatusForThisBatch: `${etsyVolumes.length} / ${ETSY_MAX_LISTING_FILES} slots (lossless batches exceeding ~94 MB produce >5 volumes and trigger an upfront 5-slot warning)`,
    maxVolumeBytes: Math.max(...etsyVolumes.map((v) => v.bytes)),
    extractedFiles: extractedHashes.size,
    sha256Mismatches: mismatches,
    elapsedMs,
    volumes: etsyVolumes.map(({ filename, files, bytes }) => ({ filename, files, bytes })),
  },
  singleZipMode: {
    volumeCount: plannedSingle.length,
    archiveBytes: singleZipBuf.length,
    extractedFiles: singleExtracted.length,
    scopeNote:
      'Designed for batches up to 240 MB per archive (subject to available browser RAM and device capabilities). This reproducible script verifies 64.00 MB flat packing; real 240 MB multi-device memory telemetry is not claimed.',
  },
  oversizedSingleFileGuard: {
    testSingleFileBytes: 21_000_000,
    flaggedOversizedFiles: flagged,
    compliantVolumesUnderLimit: mixedVolumes
      .filter((v) => v.oversizedFiles.length === 0)
      .every((v) => v.bytes <= ETSY_SAFE_ZIP_BYTES),
  },
};

if (process.argv.includes('--write-report')) {
  fs.writeFileSync(REPORT_PATH, JSON.stringify(report, null, 2) + '\n');
}

console.log(
  `[PASS] Etsy <=18.8 MB mode: 100 files (${(report.totalInputBytes / 1e6).toFixed(2)} MB) -> ${report.etsyMode.volumeCount} ZIPs (max ${report.etsyMode.maxVolumeBytes} B = ${(report.etsyMode.maxVolumeBytes / 1e6).toFixed(2)} MB) | 100/100 extracted, 0 SHA-256 mismatches (${elapsedMs} ms)`
);
console.log(
  `[PASS] Single ZIP mode: 100 files -> 1 flat ZIP (${report.singleZipMode.archiveBytes} B = ${(report.singleZipMode.archiveBytes / 1e6).toFixed(2)} MB) | 100/100 extracted`
);
console.log(
  `[PASS] Oversized single-file guard: flagged [${flagged.join(', ')}] without breaking compliant volumes.`
);
