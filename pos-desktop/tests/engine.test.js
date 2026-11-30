import { describe, it, expect } from 'vitest';
import { buildCatalog, buildPrompt, jsonSchema, parseAnswer, UNKNOWN } from '../src/ai/engine.js';

const products = [
  { id: 'a1', name: 'Dog Premium 1', bc: '6139910007' },
  { id: 'a2', name: 'Cat Classic 2', bc: '6139910014' },
  { id: 'a3', name: 'Dog Premium 1', bc: '6139910021' },   // duplicate name
  { id: 'a4', name: 'Deleted item', del: 1 }
];

describe('catalog', () => {
  it('skips deleted products and keeps labels unique', () => {
    const c = buildCatalog(products);
    expect(c).toHaveLength(3);
    expect(new Set(c.map(x => x.label)).size).toBe(3);
    expect(c.find(x => x.id === 'a4')).toBeUndefined();
  });
  it('caps the list size', () => {
    const many = Array.from({ length: 900 }, (_, i) => ({ id: 'p' + i, name: 'Item ' + i }));
    expect(buildCatalog(many, 400)).toHaveLength(400);
  });
});

describe('prompt and schema', () => {
  const c = buildCatalog(products);
  it('lists every product and the not-in-list answer', () => {
    const p = buildPrompt(c);
    for (const x of c) expect(p).toContain(x.label);
    expect(p).toContain(UNKNOWN);
  });
  it('restricts answers to the catalog via an enum', () => {
    const s = jsonSchema(c);
    expect(s.properties.best.enum).toContain(UNKNOWN);
    expect(s.properties.best.enum).toHaveLength(c.length + 1);
    expect(s.required).toEqual(['best']);
  });
});

describe('parseAnswer', () => {
  const c = buildCatalog(products);
  it('parses structured JSON, best first', () => {
    const r = parseAnswer(JSON.stringify({ best: 'Cat Classic 2', second: 'Dog Premium 1' }), c);
    expect(r.map(x => x.id)).toEqual(['a2', 'a1']);
  });
  it('returns nothing for NOT_IN_LIST', () => {
    expect(parseAnswer(JSON.stringify({ best: UNKNOWN }), c)).toEqual([]);
  });
  it('ignores names that are not in the catalog', () => {
    expect(parseAnswer(JSON.stringify({ best: 'Invented food' }), c)).toEqual([]);
  });
  it('recovers JSON wrapped in text', () => {
    const r = parseAnswer('Sure! {"best":"Cat Classic 2"} hope it helps', c);
    expect(r[0].id).toBe('a2');
  });
  it('falls back to names mentioned in plain text', () => {
    const r = parseAnswer('This looks like the cat classic 2 bag.', c);
    expect(r[0].id).toBe('a2');
  });
  it('removes duplicates and caps at 3', () => {
    const r = parseAnswer(JSON.stringify({ best: 'Cat Classic 2', second: 'Cat Classic 2', third: 'Dog Premium 1' }), c);
    expect(r.map(x => x.id)).toEqual(['a2', 'a1']);
  });
});
