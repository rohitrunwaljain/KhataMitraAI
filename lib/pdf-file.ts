export type PdfImage = { width: number; height: number; jpeg: Uint8Array };

// A4 portrait. Each page has one JPEG plus a short drawing command.
// PDF cross-reference entries are byte offsets, including image bytes.
export function encodePdf(images: PdfImage[]): Blob {
  if (!images.length) throw new Error('No pages to export');
  const chunks: BlobPart[] = [];
  const offsets = [0];
  let length = 0;
  function append(value: string | Uint8Array) {
    const bytes = typeof value === 'string' ? new TextEncoder().encode(value) : value;
    chunks.push(bytes);
    length += bytes.byteLength;
  }
  function object(id: number, body: string, stream?: Uint8Array) {
    offsets[id] = length;
    append(id + ' 0 obj\n' + body);
    if (stream) { append('\nstream\n'); append(stream); append('\nendstream'); }
    append('\nendobj\n');
  }
  append('%PDF-1.4\n');
  object(1, '<< /Type /Catalog /Pages 2 0 R >>');
  object(2, '<< /Type /Pages /Count ' + images.length + ' /Kids [' +
    images.map((_, index) => (3 + index * 3) + ' 0 R').join(' ') + '] >>');
  images.forEach((image, index) => {
    const page = 3 + index * 3;
    object(page, '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /XObject << /PageImage ' +
      (page + 1) + ' 0 R >> >> /Contents ' + (page + 2) + ' 0 R >>');
    object(page + 1, '<< /Type /XObject /Subtype /Image /Width ' + image.width + ' /Height ' + image.height +
      ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + image.jpeg.length + ' >>', image.jpeg);
    const commands = new TextEncoder().encode('q 595 0 0 842 0 0 cm /PageImage Do Q');
    object(page + 2, '<< /Length ' + commands.length + ' >>', commands);
  });
  const xref = length;
  append('xref\n0 ' + offsets.length + '\n0000000000 65535 f \n');
  offsets.slice(1).forEach(offset => append(String(offset).padStart(10, '0') + ' 00000 n \n'));
  append('trailer\n<< /Size ' + offsets.length + ' /Root 1 0 R >>\nstartxref\n' + xref + '\n%%EOF\n');
  return new Blob(chunks, { type: 'application/pdf' });
}
