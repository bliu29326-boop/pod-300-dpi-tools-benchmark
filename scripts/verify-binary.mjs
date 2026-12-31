#!/usr/bin/env node
/**
 * Standalone zero-dependency binary DPI & payload integrity verifier.
 * Independently parses JPEG EXIF APP1, JPEG JFIF APP0, JPEG SOS scan bytes,
 * PNG pHYs chunk (+ CRC32), and PNG IDAT payload bytes across fixtures/inputs
 * and fixtures/outputs. Requires Node.js 18+ with zero external packages.
 */

import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const INPUT_DIR = path.join(ROOT, 'fixtures', 'inputs');
const OUTPUT_DIR = path.join(ROOT, 'fixtures', 'outputs');
const REPORT_PATH = path.join(ROOT, 'reports', 'binary-verification-report.json');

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

function readU16(buf, off, le) {
  return le ? buf[off] | (buf[off + 1] << 8) : (buf[off] << 8) | buf[off + 1];
}

function readU32(buf, off, le) {
  if (le) {
    return (buf[off] | (buf[off + 1] << 8) | (buf[off + 2] << 16) | (buf[off + 3] << 24)) >>> 0;
  }
  return ((buf[off] << 24) | (buf[off + 1] << 16) | (buf[off + 2] << 8) | buf[off + 3]) >>> 0;
}

function inspectJpeg(bytes) {
  assert.equal(bytes[0], 0xff);
  assert.equal(bytes[1], 0xd8);
  let pos = 2;
  let jfif = null;
  let exif = null;
  let dims = null;
  let scanBytes = null;

  while (pos + 4 < bytes.length && bytes[pos] === 0xff) {
    const marker = bytes[pos + 1];
    if (marker === 0xda) {
      scanBytes = bytes.subarray(pos);
      break;
    }
    const segLen = (bytes[pos + 2] << 8) | bytes[pos + 3];
    const segEnd = pos + 2 + segLen;

    if (
      marker === 0xe0 &&
      segLen >= 16 &&
      String.fromCharCode(...bytes.subarray(pos + 4, pos + 9)) === 'JFIF\0'
    ) {
      const units = bytes[pos + 11];
      const x = (bytes[pos + 12] << 8) | bytes[pos + 13];
      const y = (bytes[pos + 14] << 8) | bytes[pos + 15];
      jfif = {
        units,
        xDpi: units === 1 ? x : units === 2 ? Math.round(x * 2.54) : null,
        yDpi: units === 1 ? y : units === 2 ? Math.round(y * 2.54) : null,
      };
    }

    if (
      marker === 0xe1 &&
      segLen >= 16 &&
      String.fromCharCode(...bytes.subarray(pos + 4, pos + 10)) === 'Exif\0\0'
    ) {
      const tiff = pos + 10;
      const le = bytes[tiff] === 0x49 && bytes[tiff + 1] === 0x49;
      const endian = le ? 'II' : 'MM';
      const ifd0 = tiff + readU32(bytes, tiff + 4, le);
      const count = readU16(bytes, ifd0, le);
      let rawX = null;
      let rawY = null;
      let unit = 2;
      for (let i = 0; i < count; i++) {
        const ep = ifd0 + 2 + i * 12;
        const tag = readU16(bytes, ep, le);
        const type = readU16(bytes, ep + 2, le);
        if ((tag === 0x011a || tag === 0x011b) && type === 5) {
          const rp = tiff + readU32(bytes, ep + 8, le);
          const num = readU32(bytes, rp, le);
          const den = readU32(bytes, rp + 4, le);
          if (tag === 0x011a) rawX = den ? num / den : null;
          else rawY = den ? num / den : null;
        } else if (tag === 0x0128 && type === 3) {
          unit = readU16(bytes, ep + 8, le);
        }
      }
      const toDpi = (v) =>
        v === null ? null : unit === 3 ? Math.round(v * 2.54) : Math.round(v);
      exif = {
        endian,
        unit: unit === 2 ? 'inch' : unit === 3 ? 'cm' : `code-${unit}`,
        xDpi: toDpi(rawX),
        yDpi: toDpi(rawY),
      };
    }

    if (marker >= 0xc0 && marker <= 0xc3) {
      dims = {
        height: (bytes[pos + 5] << 8) | bytes[pos + 6],
        width: (bytes[pos + 7] << 8) | bytes[pos + 8],
      };
    }

    pos = segEnd;
  }

  assert.ok(scanBytes, 'JPEG SOS scan segment missing');
  return {
    format: 'JPEG',
    dims,
    jfif,
    exif,
    payloadSha256: sha256(scanBytes),
    fileBytes: bytes.length,
  };
}

function inspectPng(bytes) {
  const sig = [137, 80, 78, 71, 13, 10, 26, 10];
  for (let i = 0; i < 8; i++) assert.equal(bytes[i], sig[i]);

  let pos = 8;
  let dims = null;
  let phys = null;
  const idats = [];

  while (pos + 12 <= bytes.length) {
    const len = readU32(bytes, pos, false);
    const type = String.fromCharCode(...bytes.subarray(pos + 4, pos + 8));
    const data = bytes.subarray(pos + 8, pos + 8 + len);

    if (type === 'IHDR') {
      dims = {
        width: readU32(data, 0, false),
        height: readU32(data, 4, false),
      };
    } else if (type === 'pHYs' && len === 9) {
      const ppmX = readU32(data, 0, false);
      const ppmY = readU32(data, 4, false);
      const unit = data[8];
      const storedCrc = readU32(bytes, pos + 8 + len, false);
      const computedCrc = crc32(bytes.subarray(pos + 4, pos + 8 + len));
      phys = {
        ppmX,
        ppmY,
        unit: unit === 1 ? 'meter' : `code-${unit}`,
        rawDpiX: Number((ppmX * 0.0254).toFixed(4)),
        roundedDpiX: Math.round(ppmX * 0.0254),
        crcValid: storedCrc === computedCrc,
      };
    } else if (type === 'IDAT') {
      idats.push(data);
    }

    pos += 12 + len;
    if (type === 'IEND') break;
  }

  const total = idats.reduce((s, c) => s + c.length, 0);
  const idatConcat = new Uint8Array(total);
  let cur = 0;
  for (const c of idats) {
    idatConcat.set(c, cur);
    cur += c.length;
  }

  return {
    format: 'PNG',
    dims,
    phys,
    payloadSha256: sha256(idatConcat),
    fileBytes: bytes.length,
  };
}

const pairs = [
  ['01-jpeg-exif-ii-72-jfif-72.jpg', '01-jpeg-exif-ii-72-jfif-72-300dpi.jpg'],
  ['02-jpeg-exif-mm-72-jfif-96-conflict.jpg', '02-jpeg-exif-mm-72-jfif-96-conflict-300dpi.jpg'],
  ['03-jpeg-exif-cm-72.jpg', '03-jpeg-exif-cm-72-300dpi.jpg'],
  ['04-png-stripped-no-phys.png', '04-png-stripped-no-phys-300dpi.png'],
  ['05-png-72dpi.png', '05-png-72dpi-300dpi.png'],
  ['06-png-150dpi-spoonflower.png', '06-png-150dpi-spoonflower-300dpi.png'],
];

const results = [];

for (const [inFile, outFile] of pairs) {
  const inBytes = new Uint8Array(fs.readFileSync(path.join(INPUT_DIR, inFile)));
  const outBytes = new Uint8Array(fs.readFileSync(path.join(OUTPUT_DIR, outFile)));
  const isJpeg = inFile.endsWith('.jpg');
  const before = isJpeg ? inspectJpeg(inBytes) : inspectPng(inBytes);
  const after = isJpeg ? inspectJpeg(outBytes) : inspectPng(outBytes);

  assert.deepEqual(after.dims, before.dims, `${inFile}: pixel dimensions changed`);
  assert.equal(
    after.payloadSha256,
    before.payloadSha256,
    `${inFile}: image payload bytes (SOS/IDAT) were modified!`
  );

  if (isJpeg) {
    assert.equal(after.jfif?.xDpi, 300, `${outFile}: JFIF X DPI != 300`);
    assert.equal(after.jfif?.yDpi, 300, `${outFile}: JFIF Y DPI != 300`);
    assert.equal(after.exif?.xDpi, 300, `${outFile}: EXIF X DPI != 300`);
    assert.equal(after.exif?.yDpi, 300, `${outFile}: EXIF Y DPI != 300`);
    assert.equal(after.exif?.unit, 'inch', `${outFile}: EXIF unit != inch`);
  } else {
    assert.ok(after.phys, `${outFile}: pHYs chunk missing`);
    assert.equal(after.phys.ppmX, 11811, `${outFile}: ppmX != 11811`);
    assert.equal(after.phys.ppmY, 11811, `${outFile}: ppmY != 11811`);
    assert.equal(after.phys.unit, 'meter', `${outFile}: unit != meter`);
    assert.equal(after.phys.crcValid, true, `${outFile}: CRC32 invalid`);
  }

  results.push({
    inputFile: `fixtures/inputs/${inFile}`,
    outputFile: `fixtures/outputs/${outFile}`,
    format: after.format,
    pixels: `${after.dims.width}x${after.dims.height}`,
    before: isJpeg ? { exif: before.exif, jfif: before.jfif } : { phys: before.phys },
    after: isJpeg ? { exif: after.exif, jfif: after.jfif } : { phys: after.phys },
    payloadKind: isJpeg ? 'JPEG SOS scan bytes' : 'PNG IDAT chunks',
    payloadSha256Before: before.payloadSha256,
    payloadSha256After: after.payloadSha256,
    payloadIdentical: before.payloadSha256 === after.payloadSha256,
    status: 'PASS',
  });
}

const report = {
  verifiedAt: '2026-12-31',
  nodeVersion: process.version,
  fixturesChecked: results.length,
  passed: results.filter((r) => r.status === 'PASS').length,
  failed: 0,
  results,
};

if (process.argv.includes('--write-report')) {
  fs.writeFileSync(REPORT_PATH, JSON.stringify(report, null, 2) + '\n');
}

for (const r of results) {
  console.log(
    `[PASS] ${path.basename(r.inputFile)} -> ${path.basename(r.outputFile)} | ${r.pixels} | ${r.payloadKind} SHA-256 identical (${r.payloadSha256After.slice(0, 12)}...)`
  );
}
console.log(`\nSummary: ${report.passed}/${report.fixturesChecked} fixtures verified with 0% pixel re-encoding.`);
