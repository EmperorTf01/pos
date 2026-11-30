// Pure matching logic for "Identify product by photo". No Firebase imports here,
// so it can be unit-tested without a browser.
export const UNKNOWN = 'NOT_IN_LIST';

const norm = s => String(s || '').toLowerCase().normalize('NFKD')
  .replace(/[̀-ͯ]/g, '').replace(/[^\p{L}\p{N}]+/g, ' ').trim();

/** Build the list the model is allowed to answer with. Names must be unique. */
export function buildCatalog(products, max = 400) {
  const live = products.filter(p => p && !p.del && p.name).sort((a, b) => a.name.localeCompare(b.name));
  const seen = new Map(), out = [];
  for (const p of live.slice(0, max)) {
    let label = String(p.name).trim();
    if (seen.has(label)) label = label + ' [' + (p.bc || p.id).toString().slice(-4) + ']';
    seen.set(label, 1);
    out.push({ id: p.id, label });
  }
  return out;
}

export function buildPrompt(catalog, withRefs = false) {
  return [
    'You are the product recognizer of a shop cash register.',
    'Look at the photo and decide which product from the list below it shows.',
    'Use the brand, packaging text, picture, shape, weight and colours.',
    ...(withRefs ? ['The FIRST image is the photo to identify. After the product list you get the shop\'s own reference photos, each labelled with its product name. Compare the first image with them by shape, colour and markings; a close visual match to a reference photo is the strongest evidence.'] : []),
    'Answer ONLY with names copied exactly from the list. If none fits, answer ' + UNKNOWN + '.',
    'Give the best match first, then up to two alternatives (only if you are unsure).',
    '',
    'PRODUCT LIST:',
    ...catalog.map(c => '- ' + c.label)
  ].join('\n');
}

/** JSON schema shared by the cloud (responseSchema) and on-device (responseConstraint). */
export function jsonSchema(catalog) {
  const e = { type: 'string', enum: [...catalog.map(c => c.label), UNKNOWN] };
  return { type: 'object', properties: { best: e, second: e, third: e }, required: ['best'] };
}

/** Turn the model's text into [{id,label}] (best first). Tolerates non-JSON answers. */
export function parseAnswer(text, catalog) {
  const byLabel = new Map(catalog.map(c => [c.label, c]));
  const picks = [];
  const add = l => { const c = byLabel.get(l); if (c && !picks.includes(c)) picks.push(c); };
  let obj = null;
  try { obj = JSON.parse(String(text).trim()); } catch (_) {
    const m = String(text).match(/\{[\s\S]*\}/);
    if (m) { try { obj = JSON.parse(m[0]); } catch (_) { /* fall through */ } }
  }
  if (obj && typeof obj === 'object') {
    for (const k of ['best', 'second', 'third']) if (typeof obj[k] === 'string') add(obj[k].trim());
  }
  if (!picks.length) { // fuzzy fallback: catalog names mentioned in free text
    const t = ' ' + norm(text) + ' ';
    for (const c of catalog) if (t.includes(' ' + norm(c.label) + ' ')) add(c.label);
  }
  return picks.slice(0, 3);
}
