/**
 * Smart search - server side.
 *
 * The browser never sees the Gemini API key. It POSTs a plain-English query
 * here; this function adds the key from a Netlify environment variable, asks
 * Gemini which clubs match, and returns just the club names plus a short
 * reason. If anything goes wrong it returns an error and the browser quietly
 * falls back to keyword search.
 *
 * SETUP (one time):
 *   Netlify dashboard -> your site -> Site configuration -> Environment
 *   variables -> Add a variable
 *
 *       GEMINI_API_KEY   (required)  your key from aistudio.google.com/apikey
 *       GEMINI_MODEL     (optional)  overrides the default model below
 *
 *   Then redeploy. Without GEMINI_API_KEY this returns 503 and the browser
 *   falls back to keyword search, so nothing breaks - search is just dumber.
 */

const MODEL = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
const MAX_QUERY_CHARS = 300;

// Cache the club list between invocations on the same warm instance
let clubCache = null;
let clubCacheAt = 0;
const CACHE_MS = 10 * 60 * 1000;

// Crude per-instance rate limit. Resets on cold start, which is fine - this is
// a speed bump against casual abuse, not a security control.
const hits = new Map();
const WINDOW_MS = 60 * 1000;
const MAX_PER_WINDOW = 12;

function rateLimited(ip) {
  const now = Date.now();
  const rec = hits.get(ip);
  if (!rec || now - rec.start > WINDOW_MS) {
    hits.set(ip, { start: now, n: 1 });
    if (hits.size > 500) hits.clear();
    return false;
  }
  rec.n += 1;
  return rec.n > MAX_PER_WINDOW;
}

async function getClubs(origin) {
  if (clubCache && Date.now() - clubCacheAt < CACHE_MS) return clubCache;
  const base = process.env.URL || process.env.DEPLOY_URL || origin;
  const res = await fetch(`${base}/clubs.json`);
  if (!res.ok) throw new Error(`clubs.json ${res.status}`);
  clubCache = await res.json();
  clubCacheAt = Date.now();
  return clubCache;
}

const json = (obj, status = 200) =>
  new Response(JSON.stringify(obj), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });

export default async (req) => {
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);

  const key = process.env.GEMINI_API_KEY;
  if (!key) return json({ error: "not_configured" }, 503);

  const ip = req.headers.get("x-nf-client-connection-ip") || "anon";
  if (rateLimited(ip)) return json({ error: "rate_limited" }, 429);

  let q = "";
  try {
    q = String((await req.json()).q || "").trim().slice(0, MAX_QUERY_CHARS);
  } catch {
    return json({ error: "bad_request" }, 400);
  }
  if (q.length < 3) return json({ error: "too_short" }, 400);

  let clubs;
  try {
    clubs = await getClubs(new URL(req.url).origin);
  } catch (err) {
    return json({ error: "no_data", detail: String(err) }, 502);
  }

  // Compact listing - keeps the prompt small and the cost negligible
  const listing = clubs
    .map(
      (c, i) =>
        `${i + 1}. ${c.name} | ${c.cat} | ${c.area} | ages: ${c.ages.join("/")} | ` +
        `cost: ${c.cost || "unknown"} | when: ${c.day} | ${c.desc}`
    )
    .join("\n");

  const prompt =
    `You help people in Southend-on-Sea, England find local clubs and community groups.\n` +
    `Below is the complete list of clubs in the directory. Choose the ones that genuinely ` +
    `suit the person's request and rank them best-first.\n\n` +
    `Rules:\n` +
    `- Only ever choose from the list. Never invent a club.\n` +
    `- Copy each club name EXACTLY as written.\n` +
    `- Return at most 6. If only one or two truly fit, return only those.\n` +
    `- If nothing fits, return an empty list and say so warmly in "note".\n` +
    `- "why" must be one short sentence, under 20 words, addressed to the person, ` +
    `explaining why this club suits what they asked for.\n` +
    `- Use British English. Be warm and plain-spoken, never salesy.\n\n` +
    `CLUBS:\n${listing}\n\nPERSON'S REQUEST: ${q}`;

  const body = {
    contents: [{ parts: [{ text: prompt }] }],
    generationConfig: {
      temperature: 0.2,
      responseMimeType: "application/json",
      responseSchema: {
        type: "object",
        properties: {
          matches: {
            type: "array",
            items: {
              type: "object",
              properties: { name: { type: "string" }, why: { type: "string" } },
              required: ["name", "why"],
            },
          },
          note: { type: "string" },
        },
        required: ["matches"],
      },
    },
  };

  let data;
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 15000);
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`,
      {
        method: "POST",
        headers: { "content-type": "application/json", "x-goog-api-key": key },
        body: JSON.stringify(body),
        signal: ctrl.signal,
      }
    );
    clearTimeout(t);
    if (!res.ok) {
      return json({ error: "upstream", status: res.status }, 502);
    }
    data = await res.json();
  } catch (err) {
    return json({ error: "upstream_unreachable", detail: String(err) }, 502);
  }

  let parsed;
  try {
    parsed = JSON.parse(data.candidates[0].content.parts[0].text);
  } catch {
    return json({ error: "unparseable" }, 502);
  }

  // Only ever return names that actually exist in the directory
  const valid = new Map(clubs.map((c) => [c.name.toLowerCase(), c.name]));
  const matches = (parsed.matches || [])
    .map((m) => ({
      name: valid.get(String(m.name || "").toLowerCase().trim()),
      why: String(m.why || "").slice(0, 200),
    }))
    .filter((m) => m.name)
    .slice(0, 6);

  return json({ matches, note: String(parsed.note || "").slice(0, 300) });
};

export const config = { path: "/api/search" };
