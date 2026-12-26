// GET /api/health  →  which AI engines are ready (names only, never keys).
import { listProviders, resolveProvider, json } from './_llm.js';
import { imageModel } from './image.js';
import { guard } from './_auth.js';

export const config = { runtime: 'edge' };

export default async function handler(req) {
  const no = await guard(req); if (no) return no;
  const p = resolveProvider(process.env);
  if (!p) return json({ ok: false, error: 'No AI model configured' }, 503);
  return json({
    ok: true, provider: p.name, model: p.model, free: !!p.free,
    engines: listProviders(process.env),
    images: process.env.OPENAI_API_KEY ? { provider: 'OpenAI', model: imageModel() } : null,
  });
}
