// Paints the big backdrops off the main thread on a software canvas, so neither the page nor the GPU process stalls
import { paintPixels } from './paint.js';
onmessage = ({ data: { id, kind, theme, w, h } }) => {
  try { const px = paintPixels(kind, theme, w, h, (a, b) => new OffscreenCanvas(a, b)); postMessage({ id, px }, [px.buffer]); }
  catch (e) { postMessage({ id, error: String(e) }); }
};
