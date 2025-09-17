// api/chat.js
export default async function handler(req, res) {
  // --- CORS ---
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  if (req.method === 'OPTIONS') return res.status(200).end();

  try {
    if (req.method !== 'POST') {
      return res.status(405).json({ error: 'Use POST { draft: string }' });
    }

    let body = {};
    try {
      body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
    } catch {
      return res.status(400).json({ error: 'Body must be JSON: {"draft":"..."}' });
    }

    const draft = (body?.draft || '').trim();
    if (!draft) return res.status(400).json({ error: 'Missing draft text.' });

    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) return res.status(500).json({ error: 'Server misconfigured: missing OPENAI_API_KEY' });

    const upstream = await fetch('https://api.openai.com/v1/responses', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        prompt: { id: 'pmpt_68ca1ff198d88194bac2cc725e5c10560282443b01cbd681' },
        input: [{ role: 'user', content: draft }]
      })
    });

    const text = await upstream.text();
    let json = null;
    try { json = JSON.parse(text); } catch {}

    if (!upstream.ok) {
      return res.status(upstream.status).json({
        error: `OpenAI error ${upstream.status}`,
        detail: json || text.slice(0, 400)
      });
    }

    const data = json || {};
    let output =
      data.output_text ||
      (Array.isArray(data.output) &&
        data.output[0]?.content?.find?.(c =>
          c?.text?.value || typeof c?.text === 'string' || typeof c === 'string'
        )?.text?.value) ||
      (Array.isArray(data.output) &&
        data.output[0]?.content?.find?.(c => typeof c?.text === 'string')?.text) ||
      '';

    try {
      const maybe = JSON.parse(output);
      if (maybe && typeof maybe === 'object' && (maybe.strengths || maybe.improvements)) {
        return res.status(200).json({
          mode: 'json',
          strengths: Array.isArray(maybe.strengths) ? maybe.strengths : [],
          improvements: Array.isArray(maybe.improvements) ? maybe.improvements : [],
          mini_lesson: typeof maybe.mini_lesson === 'string' ? maybe.mini_lesson : '',
          next_step: typeof maybe.next_step === 'string' ? maybe.next_step : ''
        });
      }
    } catch {}

    return res.status(200).json({ mode: 'text', text: output || '' });
  } catch (e) {
    return res.status(500).json({ error: e.message });
  }
}
