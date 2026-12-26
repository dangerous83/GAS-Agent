// POST /api/image  { prompt, shape: 'landscape' | 'square' | 'portrait' }  →  { image: 'data:image/…', model }
// Uses OpenAI when OPENAI_API_KEY is set. Without it the app uses the free image service instead.
import { json } from './_llm.js';
import { guard } from './_auth.js';

export const config = { runtime: 'edge' };

const SIZES = { landscape: '1536x1024', square: '1024x1024', portrait: '1024x1536' };
export const imageModel = () => process.env.OPENAI_IMAGE_MODEL || 'gpt-image-2.6-sunburst';

export default async function handler(req) {
  if (req.method !== 'POST') return json({ error: 'Use POST.' }, 405);
  const no = await guard(req); if (no) return no;
  if (!process.env.OPENAI_API_KEY) return json({ error: 'Add OPENAI_API_KEY to use OpenAI images.' }, 503);
  let b; try { b = JSON.parse((await req.text()).slice(0, 20000)); } catch { return json({ error: 'The request was not valid JSON.' }, 400); }
  const prompt = String(b?.prompt || '').trim().slice(0, 4000);
  if (!prompt) return json({ error: 'Describe the image first.' }, 400);
  const base = (process.env.OPENAI_BASE_URL || 'https://api.openai.com/v1').replace(/\/+$/, '');
  try {
    const r = await fetch(`${base}/images/generations`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${process.env.OPENAI_API_KEY}` },
      body: JSON.stringify({ model: imageModel(), prompt, size: SIZES[b.shape] || SIZES.landscape, n: 1 }),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) return json({ error: r.status === 401 ? 'OpenAI rejected the API key.' : r.status === 429 ? 'OpenAI is limiting requests or the account has no credit left.' : `OpenAI could not make the image: ${String(j.error?.message || r.status).slice(0, 240)}` }, 502);
    const b64 = j.data?.[0]?.b64_json;
    if (!b64) return json({ error: 'OpenAI returned no image.' }, 502);
    return json({ image: `data:image/${j.output_format || 'png'};base64,${b64}`, model: imageModel() });
  } catch { return json({ error: 'Could not reach OpenAI. Try again in a moment.' }, 502); }
}
