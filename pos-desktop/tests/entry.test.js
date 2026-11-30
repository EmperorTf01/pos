import { describe, it, expect, vi, beforeEach } from 'vitest';

globalThis.self = globalThis;
globalThis.FileReader = class { readAsDataURL() { this.result = 'data:image/jpeg;base64,eA=='; setTimeout(() => this.onload(), 0); } };
if (typeof navigator === 'undefined') globalThis.navigator = { onLine: true };

const calls = [];
let script = [];   // each item: { source, text }
vi.mock('firebase/app', () => ({ initializeApp: () => ({}) }));
vi.mock('firebase/app-check', () => ({ initializeAppCheck: () => ({}), ReCaptchaV3Provider: class {} }));
vi.mock('firebase/ai', () => ({
  getAI: () => ({}), GoogleAIBackend: class {},
  InferenceMode: { PREFER_ON_DEVICE: 'pod', ONLY_IN_CLOUD: 'cloud', ONLY_ON_DEVICE: 'dev' },
  InferenceSource: { ON_DEVICE: 'on_device', IN_CLOUD: 'in_cloud' },
  getGenerativeModel: (_ai, params) => ({
    generateContent: async () => {
      calls.push(params.mode);
      const s = script.shift();
      return { response: { text: () => s.text, inferenceSource: s.source } };
    }
  })
}));

const { init, identify } = await import('../src/ai/entry.js');
const products = [{ id: 'a', name: 'Cat Classic 2' }, { id: 'b', name: 'Dog Premium 1' }];
const blob = new Blob(['x'], { type: 'image/jpeg' });
const NONE = JSON.stringify({ best: 'NOT_IN_LIST' });
const CAT = JSON.stringify({ best: 'Cat Classic 2' });

beforeEach(() => { calls.length = 0; init({ firebase: {}, cloudModel: 'm', appCheckDebug: 'tok' }); });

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
