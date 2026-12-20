// Reads the text out of a .docx (what Samsung Notes, Word and Google Docs
// export) without any library: a .docx is a zip with word/document.xml inside.

const u16 = (b, o) => b[o] | (b[o + 1] << 8);
const u32 = (b, o) => (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0;

async function inflateRaw(bytes) {
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/** One file out of a zip, or null. */
export async function unzipFile(buffer, name) {
  const b = new Uint8Array(buffer);
  // End of central directory: the last "PK\5\6".
  let eocd = -1;
  for (let i = b.length - 22; i >= Math.max(0, b.length - 66000); i--) {
    if (u32(b, i) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error('Not a .docx file (no zip directory found).');
  let p = u32(b, eocd + 16);
  const count = u16(b, eocd + 10);
  for (let n = 0; n < count && u32(b, p) === 0x02014b50; n++) {
    const method = u16(b, p + 10);
    const size = u32(b, p + 20);
    const nameLen = u16(b, p + 28);
    const extraLen = u16(b, p + 30);
    const commentLen = u16(b, p + 32);
    const local = u32(b, p + 42);
    const entry = new TextDecoder().decode(b.subarray(p + 46, p + 46 + nameLen));
    if (entry === name) {
      const start = local + 30 + u16(b, local + 26) + u16(b, local + 28);
      const data = b.subarray(start, start + size);
      if (method === 0) return data;
      if (method === 8) return inflateRaw(data);
      throw new Error(`Unsupported zip compression (${method}).`);
    }
    p += 46 + nameLen + extraLen + commentLen;
  }
  return null;
}

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const decode = (s) => s.replace(/&(#x?[0-9a-f]+|\w+);/gi, (m, e) => {
  if (e[0] === '#') return String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : Number(e.slice(1)));
  return ENTITIES[e] ?? m;
});

/** word/document.xml -> plain text, one paragraph per line (only the text runs). */
export function documentXmlToText(xml) {
  return xml.split(/<\/w:p>/).map((para) => {
    let line = '';
    for (const m of para.matchAll(/<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>|<w:tab\/>|<w:br\/>/g)) {
      if (m[0].startsWith('<w:tab')) line += '\t';
      else if (m[0].startsWith('<w:br')) line += '\n';
      else line += decode(m[1]);
    }
    return line;
  }).join('\n');
}

/** Text from a File: .docx is unpacked, anything else is read as text. */
export async function fileText(file) {
  const buf = await file.arrayBuffer();
  const head = new Uint8Array(buf, 0, Math.min(4, buf.byteLength));
  const isZip = head[0] === 0x50 && head[1] === 0x4b && head[2] === 0x03 && head[3] === 0x04;
  if (isZip || /\.docx$/i.test(file.name)) {
    const xml = await unzipFile(buf, 'word/document.xml');
    if (!xml) throw new Error('No text found in that .docx.');
    return documentXmlToText(new TextDecoder().decode(xml));
  }
  return new TextDecoder().decode(buf);
}
