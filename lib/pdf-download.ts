import { encodePdf, type PdfImage } from './pdf-file';

export type PdfDocument = { filename: string; title: string; lines: string[] };

const width = 1190;
const height = 1684;
const margin = 78;
const bodyFont = '26px "Noto Sans Devanagari", sans-serif';
const titleFont = 'bold 42px "Noto Sans Devanagari", sans-serif';

function wrap(ctx: CanvasRenderingContext2D, text: string, max: number) {
  const result: string[] = [];
  let line = '';
  const graphemes = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
  for (const word of text.split(/\s+/u)) {
    const candidate = line ? line + ' ' + word : word;
    if (ctx.measureText(candidate).width <= max) { line = candidate; continue; }
    if (line) result.push(line);
    line = '';
    for (const { segment } of graphemes.segment(word)) {
      if (line && ctx.measureText(line + segment).width > max) {
        result.push(line);
        line = '';
      }
      line += segment;
    }
  }
  result.push(line);
  return result;
}

async function jpeg(canvas: HTMLCanvasElement) {
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(value => value ? resolve(value) : reject(Error('Could not render PDF page')), 'image/jpeg', 0.92);
  });
  return new Uint8Array(await blob.arrayBuffer());
}

export async function downloadPdf(report: PdfDocument) {
  // Canvas text uses the browser's script shaping for Hindi and Marathi.
  await Promise.all([
    document.fonts.load(bodyFont, 'KhataMitra हिंदी मराठी ₹'),
    document.fonts.load(titleFont, 'KhataMitra हिंदी मराठी ₹'),
  ]);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) throw new Error('Could not render PDF');
  const images: PdfImage[] = [];
  let y = margin;
  function start() {
    ctx!.fillStyle = '#fff';
    ctx!.fillRect(0, 0, width, height);
    ctx!.fillStyle = '#075985';
    ctx!.fillRect(margin, margin, 80, 7);
    ctx!.fillStyle = '#0b192f';
    ctx!.textBaseline = 'top';
    ctx!.font = titleFont;
    y = margin + 28;
    for (const titleLine of wrap(ctx!, report.title, width - margin * 2)) {
      ctx!.fillText(titleLine, margin, y);
      y += 61;
    }
    y += 10;
    ctx!.font = bodyFont;
  }
  async function finish() {
    ctx!.font = bodyFont;
    ctx!.fillStyle = '#334155';
    ctx!.fillText('KhataMitra AI  ·  ' + (images.length + 1), margin, height - margin);
    images.push({ width, height, jpeg: await jpeg(canvas) });
  }
  start();
  for (const line of report.lines) {
    for (const row of wrap(ctx, line, width - margin * 2)) {
      if (y + 45 > height - margin * 2) { await finish(); start(); }
      ctx.fillText(row, margin, y);
      y += row ? 43 : 24;
    }
  }
  await finish();
  const url = URL.createObjectURL(encodePdf(images));
  const link = document.createElement('a');
  try {
    link.href = url;
    link.download = report.filename + '.pdf';
    document.body.appendChild(link);
    link.click();
  } finally {
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30_000);
  }
}
