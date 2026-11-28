/*
 * ACode codec: reads codes from images and regenerates them, on top of zxing-wasm (ZXing C++ reader
 * + zint writer). Loaded as a classic script in the browser (window.ACodeCodec) and via require() in
 * the Node tests.
 *
 *   const codec = ACodeCodec(ZXingWASM);
 *   const scans = await codec.scan(imageData);   // [{format, text, bytes, ecLevel, version, ...}]
 *   const recipe = await codec.recipeFor(scan);  // how to write the same code: {input, options, match}
 *   const pic = await codec.render(code);        // {svg, linear, error}
 *
 * "Exactly the same code": recipeFor() tries writer settings (input as text or raw bytes, GS1, ECI,
 * error correction level, version/size, mask pattern, PDF417 columns), reads every candidate back and
 * keeps the best. match = "identical" means the regenerated 2D symbol has the very same module
 * matrix as the scanned one; "content" means same format and same content (always the case for
 * linear barcodes, whose bars follow from the content); "none" means no candidate read back the same.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory;
  else root.ACodeCodec = factory;
})(typeof self !== 'undefined' ? self : this, function createCodec(Z) {
  'use strict';

  // Formats offered for manual entry, with an example of valid content. All of them can be written.
  const FORMATS = [
    ['QRCode', 'QR Code', 'https://example.com'],
    ['MicroQRCode', 'Micro QR', '12345'],
    ['RMQRCode', 'rMQR', 'ABC123'],
    ['DataMatrix', 'Data Matrix', 'ABC123'],
    ['Aztec', 'Aztec', 'ABC123'],
    ['PDF417', 'PDF417', 'ABC123'],
    ['MicroPDF417', 'MicroPDF417', 'ABC123'],
    ['MaxiCode', 'MaxiCode', 'ABC123'],
    ['EAN13', 'EAN-13', '5901234123457'],
    ['EAN8', 'EAN-8', '96385074'],
    ['UPCA', 'UPC-A', '036000291452'],
    ['UPCE', 'UPC-E', '01234565'],
    ['ISBN', 'ISBN', '9780306406157'],
    ['Code128', 'Code 128', 'ABC-123'],
    ['Code39', 'Code 39', 'ABC-123'],
    ['Code39Ext', 'Code 39 Extended', 'abc-123'],
    ['Code93', 'Code 93', 'ABC-123'],
    ['Codabar', 'Codabar', 'A123456B'],
    ['ITF', 'ITF (Interleaved 2 of 5)', '12345678'],
    ['ITF14', 'ITF-14', '15400141288763'],
    ['DataBarOmni', 'GS1 DataBar', '(01)09521234543213'],
    ['DataBarLtd', 'GS1 DataBar Limited', '(01)09521234543213'],
    ['DataBarExp', 'GS1 DataBar Expanded', '(01)09521234543213(10)ABC'],
    ['Code32', 'Code 32 (Italian pharma)', '12345678'],
    ['PZN', 'PZN', '1234562'],
    ['Telepen', 'Telepen', 'ABC123'],
  ];
  const LABELS = {};
  FORMATS.forEach(f => { LABELS[f[0]] = f[1]; });
  Object.assign(LABELS, {
    QRCodeModel1: 'QR Code Model 1', QRCodeModel2: 'QR Code', AztecCode: 'Aztec', AztecRune: 'Aztec Rune',
    CompactPDF417: 'Compact PDF417', Code39Std: 'Code 39', DataBar: 'GS1 DataBar', DataBarStk: 'GS1 DataBar Stacked',
    DataBarStkOmni: 'GS1 DataBar Stacked Omni', DataBarExpStk: 'GS1 DataBar Expanded Stacked', EAN5: 'EAN-5',
    EAN2: 'EAN-2', TelepenAlpha: 'Telepen Alpha', TelepenNumeric: 'Telepen Numeric', DXFilmEdge: 'DX Film Edge',
  });
  const MATRIX = /^(QRCode|QRCodeModel1|QRCodeModel2|MicroQRCode|RMQRCode|DataMatrix|Aztec|AztecCode|AztecRune|MaxiCode)$/;
  const QR_FAMILY = /^(QRCode|QRCodeModel2|MicroQRCode|RMQRCode)$/;
  // Writing an unknown format would abort the wasm module, so only these are passed to the writer.
  let writable = null;
  function canWrite(format) {
    if (!writable) writable = new Set(Z.CREATABLE_BARCODE_FORMATS || FORMATS.map(f => f[0]));
    return writable.has(format);
  }

  const READ_OPTS = { formats: [], tryHarder: true, tryRotate: true, tryInvert: true, tryDownscale: true,
    textMode: 'HRI', maxNumberOfSymbols: 8 };

  function b64(u8) {
    let s = '';
    for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
    return btoa(s);
  }
  function unb64(s) {
    const bin = atob(s || '');
    const u8 = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    return u8;
  }
  function parseExtra(s) { try { return s ? JSON.parse(s) : {}; } catch (e) { return {}; } }

  function normalize(r) {
    const extra = parseExtra(r.extra);
    return {
      format: r.format, symbology: r.symbology, text: r.text, bytes: b64(r.bytes),
      hasECI: !!r.hasECI, contentType: r.contentType, symbologyIdentifier: r.symbologyIdentifier,
      ecLevel: String(extra.ECLevel != null ? extra.ECLevel : (r.ecLevel || '')),
      version: String(extra.Version != null ? extra.Version : (r.version || '')),
      dataMask: extra.DataMask != null ? Number(extra.DataMask) : null,
      symbol: r.symbol && r.symbol.width ? { width: r.symbol.width, height: r.symbol.height, data: r.symbol.data } : null,
      position: r.position,
    };
  }

  /** All codes in an ImageData (or Blob), strongest first, duplicates removed. */
  async function scan(image, opts) {
    const res = await Z.readBarcodes(image, Object.assign({}, READ_OPTS, opts || {}));
    const seen = new Set();
    return res.filter(r => r.isValid && r.format !== 'None').map(normalize).filter(c => {
      const k = c.format + '\n' + c.bytes;
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
  }

  /** The symbol matrix (one byte per module, 0 = dark) as RGBA ImageData with a quiet zone. */
  function symbolImage(sym, px, q) {
    const W = (sym.width + 2 * q) * px, H = (sym.height + 2 * q) * px;
    const data = new Uint8ClampedArray(W * H * 4).fill(255);
    for (let y = 0; y < sym.height; y++) for (let x = 0; x < sym.width; x++) {
      if (sym.data[y * sym.width + x] >= 128) continue;
      for (let dy = 0; dy < px; dy++) {
        let i = (((y + q) * px + dy) * W + (x + q) * px) * 4;
        for (let dx = 0; dx < px; dx++, i += 4) { data[i] = data[i + 1] = data[i + 2] = 0; }
      }
    }
    return { data, width: W, height: H, colorSpace: 'srgb' };
  }

  function quietZone(format) {
    if (/^(QRCode|QRCodeModel1|QRCodeModel2)$/.test(format)) return 4;
    if (/^(MicroQRCode|RMQRCode|PDF417|CompactPDF417|MicroPDF417)$/.test(format)) return 2;
    if (MATRIX.test(format)) return 1;
    return 10; // linear
  }

  function inputOf(code, mode) {
    return mode === 'bytes' ? unb64(code.bytes) : String(code.text);
  }

  async function write(code, recipe) {
    if (!canWrite(code.format)) return { error: 'This format can be read but not generated: ' + code.format };
    try {
      const w = await Z.writeBarcode(inputOf(code, recipe.input), {
        format: code.format, options: recipe.options || '', scale: 1, addQuietZones: false, addHRT: false,
      });
      return w.error ? { error: w.error } : { symbol: w.symbol };
    } catch (e) {
      return { error: String((e && e.message) || e) };
    }
  }

  // Formats that read back under another name but are the same symbol (UPC-A is EAN-13 with a 0).
  function sameFormat(a, b) {
    if (a === b) return true;
    const g = f => f === 'UPCA' || f === 'EAN13' || f === 'ISBN' ? 'EAN13'
      : f === 'QRCodeModel2' ? 'QRCode' : f === 'AztecCode' ? 'Aztec' : f === 'Code39Std' ? 'Code39' : f;
    return g(a) === g(b);
  }

  function sameSymbol(a, b) {
    if (!a || !b || a.width !== b.width || a.height !== b.height) return false;
    for (let i = 0; i < a.data.length; i++) if ((a.data[i] < 128) !== (b.data[i] < 128)) return false;
    return true;
  }

  /** Writes a candidate and reads it back; returns {score, recipe, ...} or null. */
  async function attempt(code, recipe) {
    const w = await write(code, recipe);
    if (w.error) return null;
    const img = symbolImage(w.symbol, 3, quietZone(code.format));
    let back;
    try { back = await scan(img, { tryHarder: true, maxNumberOfSymbols: 1 }); } catch (e) { return null; }
    const r = back.find(b => sameFormat(b.format, code.format));
    if (!r) return null;
    const textOk = r.text === code.text, bytesOk = r.bytes === code.bytes;
    if (!textOk && !bytesOk) return null;
    const identical = !!(code.symbol && sameSymbol(w.symbol, code.symbol));
    let score = (textOk ? 4 : 0) + (bytesOk ? 4 : 0) + (r.hasECI === code.hasECI ? 1 : 0);
    if (code.version && r.version === code.version) score += 2;
    if (code.ecLevel && r.ecLevel === code.ecLevel) score += 1;
    if (code.dataMask != null && r.dataMask === code.dataMask) score += 1;
    if (identical) score += 100;
    return { score, identical, recipe };
  }

  function intVersion(code) {
    const v = code.version;
    if (/^(QRCode|QRCodeModel2)$/.test(code.format) && /^\d+$/.test(v) && +v >= 1 && +v <= 40) return +v;
    if (code.format === 'MicroQRCode' && /^M[1-4]$/.test(v)) return +v.slice(1);
    if (/^(Aztec|AztecCode)$/.test(code.format) && /^\d+$/.test(v) && +v >= 1 && +v <= 32) return +v;
    return null;
  }

  /**
   * How to regenerate a scanned code: {input: 'text'|'bytes', options, match, tries}.
   * Codes entered by hand get {input: 'text', options: gs1?} without a search.
   */
  async function recipeFor(code) {
    if (!canWrite(code.format)) return { input: 'text', options: '', match: 'none', tries: 0 };
    const gs1 = code.contentType === 'GS1';
    const base = [];
    if (gs1 && !/^DataBar/.test(code.format)) base.push('gs1'); // DataBar is GS1 by definition
    const opt = [];
    if (QR_FAMILY.test(code.format) && /^[LMQH]$/.test(code.ecLevel)) opt.push('ecLevel=' + code.ecLevel);
    if (/^(PDF417|CompactPDF417|Aztec|AztecCode)$/.test(code.format) && /^\d{1,2}%$/.test(code.ecLevel)) opt.push('ecLevel=' + code.ecLevel);
    const ver = intVersion(code);
    if (ver) opt.push('version=' + ver);
    const maskMax = code.format === 'MicroQRCode' ? 3 : 7;
    if (QR_FAMILY.test(code.format) && code.format !== 'RMQRCode' && Number.isInteger(code.dataMask) &&
        code.dataMask >= 0 && code.dataMask <= maskMax) opt.push('dataMask=' + code.dataMask);

    const inputs = [];
    const binary = code.contentType === 'Binary';
    if (!binary) inputs.push(['text', []]);
    if (code.hasECI && !gs1) inputs.push(['text', ['eci=26']]);
    if (!gs1) inputs.push(['bytes', []]);
    if (binary) inputs.push(['text', []]);

    let best = null, tries = 0;
    const consider = async (input, options) => {
      tries++;
      const a = await attempt(code, { input, options: options.filter(Boolean).join(',') });
      if (a && (!best || a.score > best.score)) best = a;
      return a;
    };
    // All options, then fewer of them (a stale version or mask can make the writer refuse the input).
    const optionSets = [opt, opt.filter(o => !o.startsWith('dataMask')), opt.filter(o => o.startsWith('ecLevel')), []];
    for (const [input, extra] of inputs) {
      for (const os of optionSets) {
        await consider(input, base.concat(extra, os));
        if (best && best.identical) break;
      }
      if (best && best.identical) break;
    }
    // Sizes the reader reports in a form the writer doesn't take ("14x14", "R11x27"), and PDF417
    // column counts: search for the one that gives the same matrix.
    if (best && !best.identical && code.symbol) {
      const keep = best.recipe.options ? best.recipe.options.split(',').filter(o => !/^(version|columns)=/.test(o)) : [];
      let key = null, max = 0;
      if (code.format === 'DataMatrix') { key = 'version'; max = 48; }
      else if (code.format === 'RMQRCode') { key = 'version'; max = 38; }
      else if (/PDF417$/.test(code.format)) { key = 'columns'; max = 30; }
      for (let n = 1; key && n <= max && !best.identical; n++) await consider(best.recipe.input, keep.concat(key + '=' + n));
    }
    if (!best) return { input: binary ? 'bytes' : 'text', options: base.join(','), match: 'none', tries };
    return Object.assign({}, best.recipe, { match: best.identical ? 'identical' : 'content', tries });
  }

  /**
   * SVG for a stored code {format, text, bytes, recipe}. Dark modules are drawn as merged runs,
   * so the picture stays sharp at any size. Linear codes also get the text under the bars (in HTML).
   */
  async function render(code, opts) {
    const recipe = code.recipe || { input: 'text', options: '' };
    const w = await write(code, recipe);
    if (w.error) return { error: w.error };
    const sym = w.symbol, q = quietZone(code.format), W = sym.width, H = sym.height;
    const linear = !MATRIX.test(code.format) && !/PDF417/.test(code.format);
    // Linear symbols repeat one row; draw them at a fixed bar height instead.
    const barH = linear ? Math.max(Math.round(W * 0.32), 30) : 0;
    let d = '';
    const rowAt = y => { let s = ''; for (let x = 0; x < W; x++) s += sym.data[y * W + x] < 128 ? '1' : '0'; return s; };
    const rows = [];
    for (let y = 0; y < H; y++) rows.push(rowAt(y));
    const runs = (row, y, h) => {
      for (let x = 0; x < W;) {
        if (row[x] !== '1') { x++; continue; }
        let e = x; while (e < W && row[e] === '1') e++;
        d += 'M' + (x + q) + ' ' + (y + q) + 'h' + (e - x) + 'v' + h + 'h' + (x - e) + 'z';
        x = e;
      }
    };
    let totalH;
    if (linear && rows.every(r => r === rows[0])) {
      runs(rows[0], 0, barH);
      totalH = barH;
    } else {
      for (let y = 0; y < H;) {
        let e = y + 1; while (e < H && rows[e] === rows[y]) e++;
        runs(rows[y], y, e - y);
        y = e;
      }
      totalH = H;
    }
    const vw = W + 2 * q, vh = totalH + 2 * (linear ? Math.min(q, 4) : q);
    const dy = linear ? Math.min(q, 4) - q : 0;
    const fg = (opts && opts.fg) || '#000', bg = (opts && opts.bg) || '#fff';
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 ' + (-dy) + ' ' + vw + ' ' + vh + '" shape-rendering="crispEdges"' +
      ' preserveAspectRatio="xMidYMid meet"><rect x="0" y="' + (-dy) + '" width="' + vw + '" height="' + vh + '" fill="' + bg + '"/>' +
      '<path fill="' + fg + '" d="' + d + '"/></svg>';
    return { svg, linear, width: vw, height: vh, modules: [W, H] };
  }

  function label(format) { return LABELS[format] || format; }
  function isMatrix(format) { return MATRIX.test(format) || /PDF417/.test(format); }

  /** A code entered by hand: {format, text} → stored fields, with GS1 detected from "(01)…" text. */
  function manual(format, text) {
    const gs1 = /^\(\d{2,4}\)/.test(text) && !/^(QRCode|DataBar)/.test(format) ? 'gs1' : '';
    const bytes = b64(new TextEncoder().encode(text));
    return { format, text, bytes, recipe: { input: 'text', options: gs1, match: 'manual' } };
  }

  return { FORMATS, scan, recipeFor, render, label, isMatrix, manual, symbolImage, b64, unb64, canWrite };
});
