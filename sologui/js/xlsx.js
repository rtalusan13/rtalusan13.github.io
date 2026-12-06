// =========================================================
// Spreadsheets without a library.
//   readXlsx(arrayBuffer)  -> [{ name, rows: [[value, ...], ...] }]   (async)
//   writeXlsx(sheets)      -> Uint8Array of a .xlsx file               (sync)
//   parseCsv(text) / toCsv(rows)
// An .xlsx file is a zip of XML files. Reading uses the browser's built-in
// DecompressionStream; writing stores files uncompressed, which every
// spreadsheet app opens. Formula cells are read as their last saved result
// (what Excel shows), so the Angle/Power XLOOKUP columns come through as numbers.
// =========================================================
(function (S) {
  "use strict";

  /* ---------- Zip ---------- */
  async function unzip(buf) {
    const bytes = new Uint8Array(buf), dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    let eocd = -1;
    for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65557); i--) if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
    if (eocd < 0) throw new Error("This is not an .xlsx file (no zip directory found).");
    const count = dv.getUint16(eocd + 10, true);
    let p = dv.getUint32(eocd + 16, true);
    const files = {};
    for (let n = 0; n < count; n++) {
      if (dv.getUint32(p, true) !== 0x02014b50) throw new Error("The .xlsx file looks damaged.");
      const method = dv.getUint16(p + 10, true), csize = dv.getUint32(p + 20, true);
      const nameLen = dv.getUint16(p + 28, true), extraLen = dv.getUint16(p + 30, true), commentLen = dv.getUint16(p + 32, true);
      const local = dv.getUint32(p + 42, true);
      const name = new TextDecoder().decode(bytes.subarray(p + 46, p + 46 + nameLen));
      const start = local + 30 + dv.getUint16(local + 26, true) + dv.getUint16(local + 28, true);
      files[name] = { method, data: bytes.subarray(start, start + csize) };
      p += 46 + nameLen + extraLen + commentLen;
    }
    return {
      has: name => name in files,
      async text(name) {
        const f = files[name];
        if (!f) return null;
        if (f.method === 0) return new TextDecoder().decode(f.data);
        if (f.method !== 8) throw new Error("Unsupported compression in the .xlsx file.");
        if (typeof DecompressionStream === "undefined") throw new Error("This browser can't open .xlsx files (it needs Chrome 103, Safari 16.4 or Firefox 113 or newer). Save the sheet as .csv and load that instead.");
        const stream = new Blob([f.data]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
        return await new Response(stream).text();
      },
    };
  }

  const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  function crc32(b) { let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }

  function zip(entries) {                       // entries: [{ name, text }] -> stored (uncompressed) zip
    const enc = new TextEncoder(), parts = [], central = [];
    let offset = 0;
    for (const e of entries) {
      const name = enc.encode(e.name), data = enc.encode(e.text), crc = crc32(data);
      const h = new DataView(new ArrayBuffer(30));
      h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true);
      h.setUint16(8, 0, true); h.setUint16(10, 0, true); h.setUint16(12, 0x21, true);
      h.setUint32(14, crc, true); h.setUint32(18, data.length, true); h.setUint32(22, data.length, true);
      h.setUint16(26, name.length, true); h.setUint16(28, 0, true);
      parts.push(new Uint8Array(h.buffer), name, data);
      const c = new DataView(new ArrayBuffer(46));
      c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true);
      c.setUint16(10, 0, true); c.setUint16(12, 0, true); c.setUint16(14, 0x21, true);
      c.setUint32(16, crc, true); c.setUint32(20, data.length, true); c.setUint32(24, data.length, true);
      c.setUint16(28, name.length, true); c.setUint32(42, offset, true);
      central.push(new Uint8Array(c.buffer), name);
      offset += 30 + name.length + data.length;
    }
    const cdSize = central.reduce((a, b) => a + b.length, 0);
    const end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true); end.setUint16(8, entries.length, true); end.setUint16(10, entries.length, true);
    end.setUint32(12, cdSize, true); end.setUint32(16, offset, true);
    const all = parts.concat(central, [new Uint8Array(end.buffer)]);
    const out = new Uint8Array(all.reduce((a, b) => a + b.length, 0));
    let p = 0; for (const a of all) { out.set(a, p); p += a.length; }
    return out;
  }

  /* ---------- XML helpers (regular expressions: Excel's XML is very regular) ---------- */
  const unescapeXml = s => s.replace(/&(lt|gt|amp|quot|apos|#\d+|#x[0-9a-f]+);/gi, (m, e) => {
    const k = e.toLowerCase();
    if (k === "lt") return "<"; if (k === "gt") return ">"; if (k === "amp") return "&"; if (k === "quot") return '"'; if (k === "apos") return "'";
    return String.fromCodePoint(k[1] === "x" ? parseInt(k.slice(2), 16) : parseInt(k.slice(1), 10));
  });
  const escapeXml = s => String(s).replace(/[<>&"]/g, c => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;" }[c]))
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "");
  const attr = (s, name) => { const m = s.match(new RegExp("\\b" + name + '="([^"]*)"')); return m ? unescapeXml(m[1]) : null; };
  const texts = s => { let out = ""; s.replace(/<t\b[^>]*>([\s\S]*?)<\/t>/g, (_, t) => { out += unescapeXml(t); return ""; }); return out; };
  const colIndex = ref => { let n = 0; for (const ch of ref.replace(/\d+$/, "")) n = n * 26 + (ch.charCodeAt(0) - 64); return n - 1; };

  // Excel stores dates as day numbers; the cell's number format says whether it is one.
  const DATE_IDS = new Set([14, 15, 16, 17, 18, 19, 20, 21, 22, 45, 46, 47]);
  function serialToIso(v, date1904) {
    const ms = Math.round((v + (date1904 ? 1462 : 0) - 25569) * 86400000);
    const d = new Date(ms);
    const p = n => String(n).padStart(2, "0");
    return d.getUTCFullYear() + "-" + p(d.getUTCMonth() + 1) + "-" + p(d.getUTCDate());
  }

  async function readXlsx(buf) {
    const z = await unzip(buf);
    const wb = await z.text("xl/workbook.xml");
    if (!wb) throw new Error("This .xlsx file has no workbook inside.");
    const rels = (await z.text("xl/_rels/workbook.xml.rels")) || "";
    const target = {};
    rels.replace(/<Relationship\b[^>]*>/g, r => { target[attr(r, "Id")] = attr(r, "Target"); return ""; });
    const date1904 = /date1904="(1|true)"/.test(wb);

    const shared = [];
    const ss = await z.text("xl/sharedStrings.xml");
    if (ss) ss.replace(/<si>([\s\S]*?)<\/si>/g, (_, si) => { shared.push(texts(si)); return ""; });

    const dateStyle = [];
    const st = await z.text("xl/styles.xml");
    if (st) {
      const custom = {};
      st.replace(/<numFmt\b[^>]*>/g, f => { custom[attr(f, "numFmtId")] = attr(f, "formatCode") || ""; return ""; });
      const xfs = (st.match(/<cellXfs\b[^>]*>([\s\S]*?)<\/cellXfs>/) || [])[1] || "";
      xfs.replace(/<xf\b[^>]*?(?:\/>|>)/g, xf => {
        const id = Number(attr(xf, "numFmtId") || 0);
        const code = (custom[id] || "").replace(/"[^"]*"|\[[^\]]*\]|\\./g, "");
        dateStyle.push(DATE_IDS.has(id) || /[dy]/i.test(code) || /m{3,}/i.test(code));
        return "";
      });
    }

    const sheets = [];
    const sheetTags = wb.match(/<sheet\b[^>]*>/g) || [];
    for (const tag of sheetTags) {
      let path = target[attr(tag, "r:id")] || "";
      path = path.startsWith("/") ? path.slice(1) : "xl/" + path.replace(/^\.\//, "");
      const xml = await z.text(path);
      if (xml == null) continue;
      const rows = [];
      xml.replace(/<row\b([^>]*)>([\s\S]*?)<\/row>/g, (_, rattr, body) => {
        const r = Number(attr(rattr, "r")) - 1;
        const row = [];
        body.replace(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g, (m, a, inner) => {
          const ref = attr(a, "r"), t = attr(a, "t"), s = Number(attr(a, "s") || 0);
          inner = inner || "";
          const vm = inner.match(/<v>([\s\S]*?)<\/v>/);
          const raw = vm ? unescapeXml(vm[1]) : null;
          let v = null;
          if (t === "s") v = raw == null ? null : shared[Number(raw)];
          else if (t === "inlineStr") v = texts(inner);
          else if (t === "str") v = raw;
          else if (t === "b") v = raw == null ? null : raw === "1";
          else if (t === "e") v = raw;                                    // #N/A and friends, kept as text
          else if (raw != null && raw !== "") { v = Number(raw); if (dateStyle[s]) v = serialToIso(v, date1904); }
          row[ref ? colIndex(ref) : row.length] = v;
          return "";
        });
        for (let i = 0; i < row.length; i++) if (row[i] === undefined) row[i] = null;
        rows[Number.isFinite(r) && r >= 0 ? r : rows.length] = row;
        return "";
      });
      for (let i = 0; i < rows.length; i++) if (!rows[i]) rows[i] = [];
      sheets.push({ name: attr(tag, "name"), rows });
    }
    return sheets;
  }

  /* ---------- Writing ---------- */
  const colName = i => { let s = ""; i++; while (i) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; };
  function sheetXml(rows) {
    const out = ['<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
      '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><sheetData>'];
    rows.forEach((row, r) => {
      out.push('<row r="' + (r + 1) + '">');
      row.forEach((v, c) => {
        const ref = colName(c) + (r + 1), style = r === 0 ? ' s="1"' : "";
        if (v == null || (typeof v === "number" && !Number.isFinite(v))) return;   // empty, like MATLAB writes NaN
        if (typeof v === "number") out.push('<c r="' + ref + '"' + style + "><v>" + v + "</v></c>");
        else if (typeof v === "boolean") out.push('<c r="' + ref + '"' + style + ' t="b"><v>' + (v ? 1 : 0) + "</v></c>");
        else out.push('<c r="' + ref + '"' + style + ' t="inlineStr"><is><t xml:space="preserve">' + escapeXml(v) + "</t></is></c>");
      });
      out.push("</row>");
    });
    out.push("</sheetData></worksheet>");
    return out.join("");
  }
  function writeXlsx(sheets) {
    const files = [
      { name: "[Content_Types].xml", text: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
        sheets.map((_, i) => '<Override PartName="/xl/worksheets/sheet' + (i + 1) + '.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>').join("") + "</Types>" },
      { name: "_rels/.rels", text: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>' },
      { name: "xl/workbook.xml", text: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>' +
        sheets.map((s, i) => '<sheet name="' + escapeXml(s.name.slice(0, 31)) + '" sheetId="' + (i + 1) + '" r:id="rId' + (i + 1) + '"/>').join("") + "</sheets></workbook>" },
      { name: "xl/_rels/workbook.xml.rels", text: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        sheets.map((_, i) => '<Relationship Id="rId' + (i + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet' + (i + 1) + '.xml"/>').join("") +
        '<Relationship Id="rId' + (sheets.length + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>' },
      { name: "xl/styles.xml", text: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>' },
    ];
    sheets.forEach((s, i) => files.push({ name: "xl/worksheets/sheet" + (i + 1) + ".xml", text: sheetXml(s.rows) }));
    return zip(files);
  }

  /* ---------- CSV ---------- */
  function parseCsv(text) {
    const rows = []; let row = [], cell = "", q = false;
    const s = String(text).replace(/^﻿/, "");
    const first = s.split(/\r?\n/, 1)[0], count = ch => first.split(ch).length - 1;
    const delim = [["\t", count("\t")], [";", count(";")], [",", count(",")]].sort((a, b) => b[1] - a[1])[0][0];
    for (let i = 0; i < s.length; i++) {
      const ch = s[i];
      if (q) {
        if (ch === '"') { if (s[i + 1] === '"') { cell += '"'; i++; } else q = false; }
        else cell += ch;
      } else if (ch === '"') q = true;
      else if (ch === delim) { row.push(cell); cell = ""; }
      else if (ch === "\n" || ch === "\r") {
        if (ch === "\r" && s[i + 1] === "\n") i++;
        row.push(cell); rows.push(row); row = []; cell = "";
      } else cell += ch;
    }
    if (cell !== "" || row.length) { row.push(cell); rows.push(row); }
    return rows.filter(r => r.some(c => c.trim() !== ""));
  }
  function toCsv(rows) {
    return rows.map(r => r.map(v => {
      if (v == null || (typeof v === "number" && !Number.isFinite(v))) return "";
      const s = String(v);
      return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
    }).join(",")).join("\r\n") + "\r\n";
  }

  S.sheet = { readXlsx, writeXlsx, parseCsv, toCsv, serialToIso, crc32 };
})(window.SoLo = window.SoLo || {});
