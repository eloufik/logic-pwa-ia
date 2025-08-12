// /api/generate.js — Vercel serverless function (Node 18+)
export const config = { runtime: 'edge' }; // fast & global

export default async function handler(req) {
  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), { status: 405, headers: { 'Content-Type': 'application/json' } });
  }
  const { count = 6, level = 'auto', cat = 'mix' } = await req.json();
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    return new Response(JSON.stringify({ error: 'Missing OPENAI_API_KEY' }), { status: 500, headers: { 'Content-Type': 'application/json' } });
  }

  const levelText = (level === 'auto') ? 'mélange niveaux 1, 2 et 3' : `niveau ${level} uniquement`;
  const catText = (cat === 'mix') ? 'toutes catégories (motif, intrus, deduction, probleme)' : `catégorie ${cat} uniquement`;

  const payload = {
    model: "gpt-4o-mini",
    input: [
      { role: "system", content: "Tu es un créateur d’énigmes de logique pour élèves québécois de 3e-4e année (fr-CA). Respecte strictement le schéma JSON demandé." },
      { role: "user", content: `Génère ${count} énigmes (${levelText}), ${catText}. Style concis, clair, adapté au primaire. Respecte le schéma: [{type:'choice'|'input', level:1|2|3, cat:'motif'|'intrus'|'deduction'|'probleme', prompt:'…', answer:'…', choices:['…','…'], pattern:'…', tags:['…']}]. Règles: (1) Pour type 'choice', inclure 3-4 choix dont la bonne réponse; (2) 'pattern' seulement si motif visuel; (3) Réponses exactes; (4) Pas de contenu sensible; (5) Français fr-CA.` }
    ],
    response_format: {
      type: "json_schema",
      json_schema: {
        name: "logic_questions",
        schema: {
          type: "array",
          items: {
            type: "object",
            additionalProperties: false,
            properties: {
              type: { type: "string", enum: ["choice", "input"] },
              level: { type: "integer", enum: [1,2,3] },
              cat: { type: "string", enum: ["motif","intrus","deduction","probleme"] },
              prompt: { type: "string" },
              answer: { type: "string" },
              choices: { type: "array", items: { type: "string" }, minItems: 2 },
              pattern: { type: "string" },
              tags: { type: "array", items: { type: "string" } }
            },
            required: ["type","level","cat","prompt","answer"]
          }
        }
      }
    },
    temperature: 0.7
  };

  const r = await fetch("https://api.openai.com/v1/responses", {
    method: "POST",
    headers: { "Authorization": `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify(payload)
  });

  if (!r.ok) {
    const txt = await r.text();
    return new Response(JSON.stringify({ error: "OpenAI error", details: txt }), { status: r.status, headers: { 'Content-Type': 'application/json' } });
    }

  const data = await r.json();
  let out = data.output ?? data.output_text ?? data?.choices?.[0]?.message?.content;
  try {
    if (Array.isArray(out)) {
      return new Response(JSON.stringify(out), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }
    const parsed = JSON.parse(out);
    return new Response(JSON.stringify(parsed), { status: 200, headers: { 'Content-Type': 'application/json' } });
  } catch {
    return new Response(JSON.stringify({ error: "Unexpected format", raw: out }), { status: 502, headers: { 'Content-Type': 'application/json' } });
  }
}
