// POST /api/chat  →  streams the model's reply as plain text.
// Body: { messages: [{ role: 'user' | 'assistant', content }], system?, engine?, deep?, override? }
import { resolveProvider, streamChat, json, GEMINI_BACKUPS } from './_llm.js';
import { guard } from './_auth.js';

export const config = { runtime: 'edge' };

export default async function handler(req) {
  if (req.method !== 'POST') return json({ error: 'Use POST.' }, 405);
  const no = await guard(req); if (no) return no;
  let body;
  try {
    const raw = await req.text();
    if (raw.length > 400000) return json({ error: 'The conversation is too long. Start a new chat.' }, 413);
    body = JSON.parse(raw);
  } catch { return json({ error: 'The request was not valid JSON.' }, 400); }

  const messages = (Array.isArray(body.messages) ? body.messages : [])
    .filter((m) => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string' && m.content.trim())
    .slice(-24)
    .map((m) => ({ role: m.role, content: m.content.slice(0, 60000) }));
  if (!messages.length || messages[messages.length - 1].role !== 'user') return json({ error: 'The last message must come from the user.' }, 400);

  const system = String(body.system || 'You are a helpful assistant.').slice(0, 8000);
  const provider = resolveProvider(process.env, body.override, body.engine);
  if (!provider) return json({ error: 'No AI model is configured on the server. Add an API key in Vercel → Settings → Environment Variables.' }, 503);

  return new Response(relay(provider, { system, messages }, !!body.deep), {
    headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store, no-transform', 'x-provider': provider.name, 'x-model': provider.model },
  });
}

function explain(p, e) {
  if (e.slow) return `${p.model} took too long to answer. Try again in a moment.`;
  if (e.status === 401 || e.status === 403) return `${p.name} refused the API key (${e.status}). ${e.detail || ''}`;
  if (e.status === 429) return `${p.name} says the free or paid limit is used up for now. Wait a minute and try again. ${e.detail || ''}`;
  if (e.status) return `${p.name} (${p.model}) returned an error (${e.status}): ${e.detail || 'no details'}`;
  return `Could not reach ${p.name}. Try again in a moment.`;
}

// The host drops a request that stays silent for 25 seconds, and thinking models can take longer.
// So the reply opens at once: BEAT is an invisible "still working" mark, and BEAT + "!" starts an error.
const BEAT = '\u2063';
function relay(provider, chat, deep) {
  const enc = new TextEncoder();
  const tries = [provider, ...(provider.id === 'gemini' ? GEMINI_BACKUPS.filter((m) => m !== provider.model).map((model) => ({ ...provider, model })) : [])];
  let ctl = null, gone = false, beat = null;
  return new ReadableStream({
    async start(out) {
      const put = (t) => { if (!gone) out.enqueue(typeof t === 'string' ? enc.encode(t) : t); };
      put(BEAT); beat = setInterval(() => put(BEAT), 5000);
      let problem = '';
      for (const p of tries) {
        if (gone) break;
        ctl = new AbortController(); let slow = false, begun = false;
        const timer = setTimeout(() => { slow = true; ctl.abort(); }, deep ? 90000 : tries.length > 1 ? 25000 : 120000);
        try {
          const reader = (await streamChat(p, { ...chat, effort: deep ? 'medium' : 'low', signal: ctl.signal })).getReader();
          for (;;) {
            const { done, value } = await reader.read(); if (done) break;
            if (!begun) { begun = true; clearTimeout(timer); }
            put(value);
          }
          if (begun) { problem = ''; break; }
          problem = problem || `${p.model} returned an empty reply. Try again.`;
        } catch (e) {
          e.slow = slow;
          console.warn('chat', p.model, slow ? 'slow' : e.status || e.message, e.detail || '');
          if (begun) { problem = 'The connection to the AI dropped part-way. Try again.'; break; }
          problem = problem || explain(p, e);
          if (e.status === 401 || e.status === 403) break;
        } finally { clearTimeout(timer); }
      }
      clearInterval(beat);
      if (gone) return;
      if (problem) put(`${BEAT}!${problem}`);
      out.close();
    },
    cancel() { gone = true; clearInterval(beat); if (ctl) ctl.abort(); },
  });
}
