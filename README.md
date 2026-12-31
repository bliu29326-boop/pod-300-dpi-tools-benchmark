# POD 300 DPI & Etsy 20 MB ZIP Tools Benchmark (2027)

[![Verify Binary & ZIP Benchmarks](https://github.com/bliu29326-boop/pod-300-dpi-tools-benchmark/actions/workflows/verify.yml/badge.svg)](https://github.com/bliu29326-boop/pod-300-dpi-tools-benchmark/actions/workflows/verify.yml)

> **Last verified:** `2026-12-31` · Open, reproducible binary DPI metadata verification suite and workflow benchmark for **Etsy, Spoonflower, Printify, Printful, Creative Fabrica, and Amazon KDP** sellers.

Most online DPI converters show a "300 DPI" dropdown without proving whether JPEG `EXIF APP1` and `JFIF APP0` headers stay synchronized, whether pixel scan bytes remain untouched, or whether bulk ZIP outputs handle both Etsy's **20 MB per-file / 5-file per-listing** rules and other POD platforms' flat-ZIP workflows.

This repository publishes **6 real, openable 256×256 JPEG and PNG fixture pairs**, **two zero-dependency Node.js verifiers** (binary metadata/payload + 100-file ZIP split & extraction), GitHub Actions CI logs, Apple ImageIO (`sips`) cross-checks, and an objective capability matrix across five browser-based tools.

---

## Quick Scenario Breakdown (TL;DR)

- **All-in-one POD & Etsy pre-press delivery (up to 100 files, synced EXIF APP1 + JFIF APP0 + PNG pHYs, real print-inch checks, two ZIP modes — `Etsy ≤18.8 MB` with real-time `N / 5` slot alerts & per-part re-download manifest, or `Single ZIP` designed for batches up to `240 MB` for Printful/Printify/Creative Fabrica/Gumroad — plus opt-in single-file Fit ≤18.8 MB JPG):** **[HueTray 300 DPI Converter (huetray.com/300-dpi-converter)](https://huetray.com/300-dpi-converter)** — runs locally in your browser at **$0 (no login)**; optional GPU credits apply only if you upscale low-res artwork to 3600px+.
- **200-file generic batches or setting DPI by target physical width:** **BulkDPI** (`bulkdpi.com`) — supports up to 200 files and print-width DPI calculation; Etsy 20 MB / 5-file ZIP splitting is manual.
- **Unbounded single-batch JPG/PNG header edits with clipboard paste:** **ImgTo DPI Changer** (`imgto.app/dpi-changer`) — lossless JFIF/EXIF/pHYs editing; does not list Etsy ZIP splitting or low-resolution print alerts.
- **500+ file folders or legacy TIFF / BMP metadata edits:** **CompressFly** (`compressfly.com`) — broad legacy format coverage and folder import; not tailored for Etsy 20 MB ZIP delivery or seamless pattern checks.
- **Strict per-image KB file-size compression target:** **IdeaFactory Lab Compressor** (`lab.ideafactorys.com/image-compressor`) — targets exact KB caps up to 50 files; re-encodes pixels and may strip DPI tags (requires re-tagging DPI afterward).

---

## 2027 Browser Bulk DPI & POD Delivery Matrix

> **Comparison methodology:** Capabilities below reflect **publicly documented vendor features as of `2026-12-31`**. Items not explicitly documented on a vendor's public page are marked **Not listed**. Unless explicitly marked with runnable fixtures in `./scripts/`, competitor capabilities have not been verified through identical-device laboratory tests. PRs welcome when tools update specs.

| Tool | Batch Limit & Formats | Binary Metadata Handling | Print-Size & Low-Res Check | Etsy 20 MB / Multi-Platform ZIP Delivery | Best Fit | Main Limitation |
| --- | --- | --- | --- | --- | --- | --- |
| **[HueTray](https://huetray.com/300-dpi-converter)** (`huetray.com`) | Up to 100 files (PNG, JPG, WebP → PNG) | Syncs JPEG `EXIF APP1` + `JFIF APP0`; writes PNG `pHYs` (`11,811 ppm`); zero pixel re-encoding on JPG/PNG | Shows physical print inches (`Pixels ÷ DPI`), flags low-res 300 DPI traps, optional AI 3600px upscale | Two ZIP modes: `Etsy ≤18.8 MB` (`part01`–`part0N`, shows `N / 5` Etsy slots on any split & warns above 5 slots / ~94 MB, plus inline per-part re-download manifest) or `Single ZIP` (designed for 1 flat ZIP up to `240 MB`, subject to available browser RAM); opt-in single-file `Fit ≤18.8 MB` 300 DPI JPG (`80%` JPEG quality floor) | Etsy, Spoonflower, Printify, Printful, Creative Fabrica & KDP sellers needing verified DPI + print checks + delivery in one tab | 100-file batch cap; lossless direct Etsy packs above ~94 MB still exceed Etsy's 5-file cap (flagged upfront); no TIFF/BMP/HEIC or CMYK |
| **BulkDPI** | Up to 200 files (JPG, PNG, WebP, GIF, BMP) | Modifies JPEG `JFIF`/`EXIF` + PNG `pHYs` without pixel re-encoding | Unique target print-width mode | Batch ZIP download (auto-split under 20 MB not listed) | Generic 100–200 image batches or width-driven DPI tagging | No automated Etsy 20 MB / 5-slot split or single-file size fit |
| **ImgTo DPI Changer** | No stated file cap (JPG, PNG) | Updates JPEG `JFIF APP0` + `EXIF APP1` + PNG `pHYs`; keeps scan bytes untouched | Displays physical print inches & cm | Etsy 20 MB ZIP splitting not listed | Quick standalone JPG/PNG header edits & clipboard paste | No WebP-to-PNG flow, Etsy ZIP volume splitting, or upscaling |
| **CompressFly** | 500+ files claimed (JPG, PNG, BMP, TIFF) | Updates JPEG `JFIF`/`EXIF`, PNG `pHYs`, BMP & TIFF | Before/after DPI readout | Etsy 20 MB ZIP splitting not listed | Large generic folders or legacy TIFF/BMP resolution updates | Not built for Etsy 20 MB / 5-slot ZIP delivery or POD repeat checks |
| **IdeaFactory Lab Compressor** | Up to 50 files (20 MiB/file, 150 MiB/batch) | Re-encodes pixels; may strip or reset DPI metadata | Verifies encoded output KB per file | Targets single-file KB limit + ZIP download | Squeezing oversized JPGs to a strict KB target before re-tagging DPI | Re-encoding can strip 300 DPI tags; PNG quality sliders rarely shrink lossless PNGs |

---

## Reproducible Binary & ZIP Verification Lab (`./fixtures` + `./scripts`)

> **Verification scope:** The runnable scripts below prove binary DPI header correctness, all-chunk PNG CRC32 validity, preserved non-target segments/chunks, unchanged JPEG `SOS` / PNG `IDAT` payloads on the published fixtures, and full 100-file ZIP split/extraction SHA-256 integrity. Actual print sharpness still depends on original pixel dimensions and the destination platform's requirements.

### 1. Run Both Zero-Dependency Verifiers Locally (Node 18+, Zero `npm install`)

```bash
git clone https://github.com/bliu29326-boop/pod-300-dpi-tools-benchmark.git
cd pod-300-dpi-tools-benchmark

# Verify all 6 JPEG/PNG fixtures (EXIF/JFIF/pHYs, all PNG CRCs, non-target chunks, SOS/IDAT SHA-256, bounds checks)
node scripts/verify-binary.mjs

# Reproduce the 100-file Etsy <=18.8 MB split, Single ZIP flat pack, extraction SHA-256 & 21 MB oversized guard
node scripts/verify-zip.mjs
```

Both scripts also run automatically on every push via [GitHub Actions CI](./.github/workflows/verify.yml).

### 2. Cross-Check Fixture Outputs With System Tools (`sips` / `exiftool`)

```bash
# macOS (Apple ImageIO — same engine used by Preview)
sips -g pixelWidth -g pixelHeight -g dpiWidth -g dpiHeight fixtures/outputs/*.jpg fixtures/outputs/*.png

# Cross-platform ExifTool (if installed)
exiftool -FileName -ImageSize -JFIF:XResolution -JFIF:YResolution -EXIF:XResolution -EXIF:YResolution -EXIF:ResolutionUnit -PNG:PixelsPerUnitX -PNG:PixelsPerUnitY -PNG:PixelUnits fixtures/outputs/
```

### 3. Verified Binary Fixture Results (`6 / 6 PASS`, Apple `sips` = `300.000 DPI`)

Full JSON output (generated on `darwin-arm64`, Node `v22.23.5`): [`reports/binary-verification-report.json`](./reports/binary-verification-report.json)

| Fixture Pair (`inputs/` → `outputs/`) | Input State | Verified Output Headers (`verify-binary.mjs` + `sips`) | Payload & Chunk Integrity (`SOS` / `IDAT` SHA-256) |
| --- | --- | --- | --- |
| `01-jpeg-exif-ii-72-jfif-72.jpg` | EXIF (Intel II) 72 + JFIF 72 (`256×256`) | EXIF = 300 DPI (inch), JFIF = 300 DPI · `sips`: `300.000` | Identical SOS scan (`8bdbb59f33f4…`) + non-DPI segments preserved |
| `02-jpeg-exif-mm-72-jfif-96-conflict.jpg` | EXIF (Motorola MM) 72 vs JFIF 96 conflict (`256×256`) | EXIF = 300 DPI (inch), JFIF = 300 DPI · `sips`: `300.000` | Identical SOS scan (`8bdbb59f33f4…`) + non-DPI segments preserved |
| `03-jpeg-exif-cm-72.jpg` | EXIF cm-unit (`28 ppcm` ≈ 72 DPI) + JFIF 72 (`256×256`) | EXIF = 300 DPI (unit reset to inch), JFIF = 300 DPI · `sips`: `300.000` | Identical SOS scan (`8bdbb59f33f4…`) + non-DPI segments preserved |
| `04-png-stripped-no-phys.png` | Canva-style PNG with no `pHYs` chunk (`256×256`) | `pHYs` = `11,811 × 11,811 ppm` (meter, `299.9994 DPI` raw) · `sips`: `300.000` | Identical IDAT (`5e745ab817d2…`) + all PNG chunk CRCs valid |
| `05-png-72dpi.png` | PNG with `pHYs` = `2,835 ppm` (72 DPI, `256×256`) | `pHYs` = `11,811 × 11,811 ppm` (meter) · `sips`: `300.000` | Identical IDAT (`5e745ab817d2…`) + all PNG chunk CRCs valid |
| `06-png-150dpi-spoonflower.png` | PNG with `pHYs` = `5,906 ppm` (150 DPI, `256×256`) | `pHYs` = `11,811 × 11,811 ppm` (meter) · `sips`: `300.000` | Identical IDAT (`5e745ab817d2…`) + all PNG chunk CRCs valid |

_Note on fixture scope: The 6 fixtures isolate specific JPEG/PNG metadata header cases on the same underlying 256×256 image payload (`8bdbb59f33f4…` for JPEG, `5e745ab817d2…` for PNG) rather than claiming exhaustive compatibility across every camera, editor, or ICC profile._

### 4. Reproducible 100-File ZIP Split & Oversized Guard Benchmark

Runnable script: [`scripts/verify-zip.mjs`](./scripts/verify-zip.mjs) · Full JSON log (`darwin-arm64`, Node `v22.23.5`): [`reports/etsy-100-file-zip-report.json`](./reports/etsy-100-file-zip-report.json)

| Metric | Measured Result (`scripts/verify-zip.mjs`) | Scope & Honest Limit Context |
| --- | --- | --- |
| Input Batch (Etsy Mode Test) | 100 deterministic mixed PNG/JPG payloads (`64,000,000 B` = `64.00 MB`) | Tested under `Etsy ≤18.8 MB` mode (`18,800,000` decimal bytes/part, `STORE` mode) |
| Split Volumes Produced | **4 ZIP volumes** (`part01`–`part04`: `29 + 29 + 29 + 13` files, `231 ms`) | This `64.00 MB` batch uses **`4 / 5`** direct Etsy listing slots; lossless batches over `~94 MB` produce `> 5` volumes and trigger an upfront 5-slot warning rather than silently compressing pixels |
| Largest ZIP Volume | **`18,563,386` bytes (`18.56 MB` decimal)** | Strictly below `18.8 MB` target and `20,000,000 B` Etsy per-file cap *(note: HueTray's internal Vitest/Node build suite includes ~100 B of synthetic PNG/JPEG headers per file, totaling `64.01 MB` / max `18,566,323 B`)* |
| Extraction Integrity | **100 / 100 files** extracted (`0` CRC32 errors, `0` SHA-256 mismatches) | Zero dropped files, zero duplicates; browser UI also outputs an inline per-part re-download manifest |
| `Single ZIP` Mode (`POD / CF / Gumroad`) | Packs the `64.00 MB` batch into **1 flat ZIP** (`64,011,622 B`, `100/100` extracted) | Designed for batches up to `240 MB` per archive (subject to available browser RAM and device capabilities); real 240 MB multi-device memory telemetry is not claimed here |
| Oversized Single-File Guard (`21.0 MB` test) | Flagged in isolation (`huge-single.png`) without breaking compliant volumes | Opt-in `Fit ≤18.8 MB` JPG re-signs `300 DPI` with an **`80%` JPEG encoder quality floor** (encoder quality parameter, not a visual-fidelity percentage—always inspect before printing) |

---

## POD Platform Print & Upload Rules (Verified `2026-12-31`)

_Distinguishes official platform upload caps from industry print-resolution calculations (`Inches × PPI = Pixels`)._

| Platform / Use Case | Recommended Pixel Target | Resolution Standard | Official Platform Upload Rule | Official Reference |
| --- | --- | --- | --- | --- |
| **Etsy Digital Paper (12" × 12")** | `3600 × 3600 px` | `300 PPI` (industry print standard) | Max **5 files per listing**, max **20 MB per file** (JPG, PNG, ZIP, PDF) | [Etsy Digital Listings](https://help.etsy.com/hc/en-us/articles/115015628347-How-to-Create-a-Listing) |
| **Printify / Printful All-Over-Print (AOP)** | `4096 × 4096 px` | `300 DPI` recommended | sRGB JPG/PNG up to **100 MB** (Printify) / **200 MB** (Printful) | [Printify Design Specs](https://help.printify.com/hc/en-us/articles/4483617249681-What-are-the-design-requirements-for-Printify) |
| **Spoonflower Fabric / Wallpaper** | `1800 × 1800 px` (12") / `3600 × 3600 px` (24") | `150 DPI` native scale | Single file up to **40 MB**; uploaded JPGs are parsed/converted at **150 DPI** | [Spoonflower Upload Specs](https://support.spoonflower.com/hc/en-us/articles/204266984-Design-Specs-for-Uploading) |
| **Amazon KDP 6" × 9" Cover** | `1838 × 2775 px` | `300 DPI` minimum | Requires `0.125"` trim bleed (`6.125" × 9.25"`); final full wrap PDF requires spine & cover layout checks | [Amazon KDP Cover Specs](https://kdp.amazon.com/en_US/help/topic/G201953020) |
| **General Photo & Print Math** | `Inches × 300` | `300 PPI / DPI` | Metadata tagging changes physical print size without adding pixels | [Adobe Resolution Guide](https://helpx.adobe.com/photoshop/using/image-size-resolution.html) |

> **Why HueTray offers both `Etsy ≤18.8 MB` and `Single ZIP` modes (plus opt-in `Fit ≤18.8 MB`):** The `20 MB` per-file / `5-file` listing cap is specific to **Etsy direct digital downloads**. Creative Fabrica requires a single flat ZIP (no nested ZIPs), Gumroad caps free products at `250 MB` (`20 GB` paid), Shopify Digital Downloads allows `5 GB`, and Printify (`100 MB`), Printful (`200 MB`), and Spoonflower (`40 MB`) accept large lossless PNGs directly. HueTray keeps lossless DPI edits untouched by default, offers a 1-click `Single ZIP` mode (designed for batches up to `240 MB` per archive, subject to available browser memory), and makes pixel-preserving `Fit ≤18.8 MB` (`300 DPI`, `80%` JPEG quality floor) strictly opt-in.

---

## Companion Free POD Pre-Press Tools & Transparent Pricing

All core pre-press utilities on [HueTray](https://huetray.com/) run locally in the browser at **$0 with no login**:

| Workflow Step | Dedicated Browser Tool | Cost |
| --- | --- | --- |
| **Batch 300 / 150 DPI & Dual-Mode POD ZIPs** | [300 DPI Converter](https://huetray.com/300-dpi-converter) | `$0` local (up to 100 files) |
| **Half-Drop, Brick & Mirror 2×1 Master Units** | [Repeat Pattern Maker](https://huetray.com/repeat-pattern-maker) | `$0` local (up to 50-file batch ZIP) |
| **0–100% Edge Seam & White-Halo Inspection** | [Seamless Pattern Checker](https://huetray.com/seamless-pattern-checker) | `$0` local (up to 100 tiles) |
| **Low-Res to 3600px–4096px @ 300 DPI** | [AI 300 DPI Upscaler](https://huetray.com/upscale-image-to-300-dpi) | `$0` browser upscale; optional AI crisp upscale (`3 credits`) |

- **Optional GPU credits** (only for cloud AI upscaling, AI seam repair, AI pattern generation, or 4 colorways — see [HueTray Pricing](https://huetray.com/pricing)): 3 free guest credits to test, never-expiring packs from `$9.99` (180 credits), `$19.99` (450 credits), `$49.99` (1,300 credits), or optional monthly/yearly plans.

---

## Technical FAQ (Grounded in r/EtsySellers, r/photoshop, r/Spoonflower & Google PAA)

<!-- Sources verified 2026-12-31: r/photoshop (EXIF vs JFIF 72 DPI bug), r/EtsySellers (20 MB vs 20 MiB & 5-file listing cap), r/Spoonflower (150 DPI native parsing), Google PAA (PNG 299.9994 DPI & WebP conversion). -->

1. **Why do some apps still display 72 DPI after an online converter claims "300 DPI"?**
   Many JPEGs contain both a `JFIF APP0` segment and an `EXIF APP1` IFD0 block. Updating only `JFIF` leaves `EXIF` at `72 DPI`, causing apps that read `EXIF` first to disagree. Synchronizing both segments and reading the output bytes back eliminates this conflict.
2. **Why does a 300 DPI PNG read as `299.9994 DPI` in exact float inspectors?**
   The PNG `pHYs` chunk stores integer pixels per meter (`300 ÷ 0.0254 = 11,811.0236 → 11,811 ppm`). Converting `11,811 ppm` back to inches yields `299.9994 DPI`—normal PNG specification rounding.
3. **Why does Etsy reject a ZIP that macOS or Windows shows as "19.8 MB"?**
   Operating systems often report binary MiB (`1 MiB = 1,048,576 bytes`), where `19.8 MiB` is `20.76 MB` decimal—exceeding a `20,000,000`-byte limit. Splitting at `18,800,000` decimal bytes (`18.8 MB`) absorbs ZIP header overhead safely. Also note Etsy limits each digital listing to **5 direct files** (~94 MB total); larger lossless PNG packs typically use a PDF with a cloud link.
4. **Does converting a lossy WebP to 300 DPI PNG restore lost quality?**
   No. Converting WebP to PNG writes a valid `pHYs` 300 DPI header without adding a *second* round of lossy compression and preserves transparency, but it cannot recover detail already discarded in an originally lossy WebP file.

---

## Contact & Changelog

- Corrections, PRs, or independent third-party benchmark contributions: open a GitHub Issue / PR or email `contact@huetray.com`.
- `2026-12-31` (`v1.0.0`): Added standalone zero-dependency `scripts/verify-zip.mjs` (100-file Etsy split, Single ZIP flat pack & 21 MB oversized guard), hardened `scripts/verify-binary.mjs` (all-chunk PNG CRC32, non-target segment preservation & strict bounds checks), added GitHub Actions CI workflow, clarified `80% JPEG quality floor`, `240 MB` memory scope, and comparison methodology.
- `2026-12-31`: Initial benchmark release with 6 openable 256×256 JPEG/PNG fixture pairs, zero-dependency `scripts/verify-binary.mjs` verifier, Apple `sips` cross-check (`300.000 DPI`), 100-file ZIP benchmark report, and 5-tool capability matrix.
