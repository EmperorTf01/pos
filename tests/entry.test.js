import { describe, it, expect, vi, beforeEach } from 'vitest';

globalThis.self = globalThis;
globalThis.FileReader = class { readAsDataURL() { this.result = 'data:image/jpeg;base64,eA=='; setTimeout(() => this.onload(), 0); } };
if (typeof navigator === 'undefined') globalThis.navigator = { onLine: true };

const calls = [];
const partsSeen = [];
let script = [];   // each item: { source, text }
vi.mock('firebase/app', () => ({ initializeApp: () => ({}) }));
vi.mock('firebase/app-check', () => ({ initializeAppCheck: () => ({}), ReCaptchaV3Provider: class {} }));
vi.mock('firebase/ai', () => ({
  getAI: () => ({}), GoogleAIBackend: class {},
  InferenceMode: { PREFER_ON_DEVICE: 'pod', ONLY_IN_CLOUD: 'cloud', ONLY_ON_DEVICE: 'dev' },
  InferenceSource: { ON_DEVICE: 'on_device', IN_CLOUD: 'in_cloud' },
  getGenerativeModel: (_ai, params) => ({
    generateContent: async (parts) => {
      calls.push(params.mode); partsSeen.push(parts);
      const s = script.shift();
      if (s.slow) await new Promise(r => setTimeout(r, 200));
      return { response: { text: () => s.text, inferenceSource: s.source } };
    }
  })
}));

const { init, identify } = await import('../src/ai/entry.js');
const products = [{ id: 'a', name: 'Cat Classic 2' }, { id: 'b', name: 'Dog Premium 1' }];
const blob = new Blob(['x'], { type: 'image/jpeg' });
const NONE = JSON.stringify({ best: 'NOT_IN_LIST' });
const CAT = JSON.stringify({ best: 'Cat Classic 2' });

beforeEach(() => { calls.length = 0; partsSeen.length = 0; init({ firebase: {}, cloudModel: 'm', appCheckDebug: 'tok' }); });

describe('identify routing', () => {
  it('keeps the on-device answer when it finds a product', async () => {
    script = [{ source: 'on_device', text: CAT }];
    const r = await identify(products, blob, 'auto');
    expect(r.source).toBe('device'); expect(r.picks[0].id).toBe('a'); expect(calls).toEqual(['pod']);
  });
  it('retries in the cloud when on-device finds nothing (auto mode)', async () => {
    script = [{ source: 'on_device', text: NONE }, { source: 'in_cloud', text: CAT }];
    const r = await identify(products, blob, 'auto');
    expect(r.escalated).toBe(true); expect(r.source).toBe('cloud'); expect(r.picks[0].id).toBe('a');
    expect(calls).toEqual(['pod', 'cloud']);
  });
  it('never uses the cloud in "this PC only" mode', async () => {
    script = [{ source: 'on_device', text: NONE }];
    const r = await identify(products, blob, 'local');
    expect(r.picks).toEqual([]); expect(calls).toEqual(['dev']);
  });
  it('does not retry when the first answer already came from the cloud', async () => {
    script = [{ source: 'in_cloud', text: NONE }];
    const r = await identify(products, blob, 'auto');
    expect(r.picks).toEqual([]); expect(calls).toEqual(['pod']);
  });
});

describe('reference photos', () => {
  const IMG = 'data:image/jpeg;base64,/9j/AAAA';
  const withImg = [{ id: 'a', name: 'Cat Classic 2' }, { id: 'b', name: 'Hand grip', img: IMG }];
  it('sends no reference photos on-device by default, then retries in the cloud with them', async () => {
    script = [{ source: 'on_device', text: NONE }, { source: 'in_cloud', text: JSON.stringify({ best: 'Hand grip' }) }];
    const r = await identify(withImg, blob, 'auto');
    expect(partsSeen[0].filter(p => p.inlineData)).toHaveLength(1);          // only the query photo
    expect(partsSeen[1].filter(p => p.inlineData)).toHaveLength(2);          // query + 1 reference
    expect(partsSeen[1].some(p => typeof p === 'string' && p.includes('Reference photo of "Hand grip"'))).toBe(true);
    expect(r.picks[0].id).toBe('b'); expect(r.usedRefs).toBe(1); expect(r.escalated).toBe(true);
  });
  it('ignores product images that are not jpeg/png data URLs', async () => {
    script = [{ source: 'in_cloud', text: CAT }];
    await identify([{ id: 'a', name: 'Cat Classic 2', img: 'https://x/y.webp' }], blob, 'cloud');
    expect(partsSeen[0].filter(p => p.inlineData)).toHaveLength(1);
  });
});

describe('latency guard', () => {
  it('uses the cloud when the on-device model is too slow and we are online', async () => {
    init({ firebase: {}, cloudModel: 'm', appCheckDebug: 'tok', deviceTimeoutMs: 20 });
    const origScript = script;
    // first call (device) never resolves in time, second (cloud) answers
    let n = 0;
    script = { shift() { n++; return n === 1 ? { slow: true } : { source: 'in_cloud', text: CAT }; } };
    const r = await identify(products, blob, 'auto');
    expect(r.timedOut).toBe(true); expect(r.source).toBe('cloud'); expect(r.picks[0].id).toBe('a');
    script = origScript;
  });
});
