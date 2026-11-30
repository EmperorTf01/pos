// Firebase AI Logic hybrid inference for the POS. Bundled to app/vendor/pos-ai.js (window.PosAI).
import { initializeApp } from 'firebase/app';
import { initializeAppCheck, ReCaptchaV3Provider } from 'firebase/app-check';
import { getAI, getGenerativeModel, GoogleAIBackend, InferenceMode, InferenceSource } from 'firebase/ai';
import { buildCatalog, buildPrompt, jsonSchema, parseAnswer } from './engine.js';

const MODES = {
  auto: InferenceMode.PREFER_ON_DEVICE,   // offline-first: Gemini Nano in Chrome, cloud if unavailable
  cloud: InferenceMode.ONLY_IN_CLOUD,     // maximum quality (needs internet)
  local: InferenceMode.ONLY_ON_DEVICE     // private: never leaves the PC
};
let ai = null, cfg = null;

export function init(config) {
  cfg = config;
  const app = initializeApp(config.firebase);
  if (config.appCheckDebug) self.FIREBASE_APPCHECK_DEBUG_TOKEN = config.appCheckDebug === true ? true : config.appCheckDebug;
  initializeAppCheck(app, { provider: new ReCaptchaV3Provider(config.recaptchaSiteKey || 'unused-in-debug'), isTokenAutoRefreshEnabled: true });
  ai = getAI(app, { backend: new GoogleAIBackend() });
}

function modelFor(mode, catalog) {
  const schema = jsonSchema(catalog);
  return getGenerativeModel(ai, {
    mode: MODES[mode] || MODES.auto,
    onDeviceParams: cfg.onDeviceConstraint === false ? {} : { promptOptions: { responseConstraint: schema } },
    inCloudParams: {
      model: cfg.cloudModel,
      generationConfig: { responseMimeType: 'application/json', responseSchema: schema, temperature: 0.1 }
    }
  });
}

/** Must be called from a click. Starts the Gemini Nano download if needed. */
export async function prepareOffline(onProgress) {
  const m = getGenerativeModel(ai, { mode: InferenceMode.PREFER_ON_DEVICE, inCloudParams: { model: cfg.cloudModel } });
  await m.initializeDeviceModel(onProgress);
}

/** Loads Gemini Nano into memory while the cashier frames the product (removes the cold start). */
export async function warmup(mode) {
  if (!ai || mode === 'cloud') return;
  try {
    const m = getGenerativeModel(ai, { mode: MODES[mode] || MODES.auto, inCloudParams: { model: cfg.cloudModel } });
    await m.generateContent('ok');
  } catch (_) { /* warm-up is best effort */ }
}

const DATA_URL = /^data:(image\/(?:jpeg|png));base64,(.+)$/;

/** Reference photos the shop attached to its products (p.img), as inline parts. */
function referenceParts(catalog, products, cap) {
  if (!(cap > 0)) return [];
  const byId = new Map(products.map(p => [p.id, p]));
  const parts = [];
  for (const c of catalog) {
    const m = DATA_URL.exec((byId.get(c.id) || {}).img || '');
    if (!m) continue;
    parts.push('Reference photo of "' + c.label + '":', { inlineData: { mimeType: m[1], data: m[2] } });
    if (parts.length >= cap * 2) break;
  }
  return parts;
}

/** products: S.products values. blob: JPEG/PNG Blob. mode: auto | cloud | local.
 *  Uses the shop's own product photos as references (many in the cloud, few or none on-device).
 *  In "auto" mode, if the on-device model finds nothing and we are online, the photo is retried in the cloud. */
export async function identify(products, blob, mode) {
  if (!ai) throw new Error('AI not initialised');
  const catalog = buildCatalog(products, cfg.maxCatalog || 400);
  if (!catalog.length) return { picks: [], source: null };
  const data = await new Promise((res, rej) => {
    const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1]); r.onerror = rej; r.readAsDataURL(blob);
  });
  const capCloud = cfg.refImagesCloud ?? 40, capDevice = cfg.refImagesDevice ?? 0;
  const run = async (m, cap) => {
    const refs = referenceParts(catalog, products, cap);
    const t0 = performance.now();
    const result = await modelFor(m, catalog).generateContent([
      buildPrompt(catalog, refs.length > 0), { inlineData: { data, mimeType: blob.type || 'image/jpeg' } }, ...refs
    ]);
    const text = result.response.text();
    return {
      picks: parseAnswer(text, catalog),
      source: result.response.inferenceSource === InferenceSource.ON_DEVICE ? 'device' : 'cloud',
      usedRefs: refs.length / 2, ms: Math.round(performance.now() - t0), raw: text
    };
  };
  // Offline-first with a latency guard: if the on-device model is still busy after a few seconds and we are
  // online, give up on it and ask the cloud. Offline, we always wait for the device.
  const limit = cfg.deviceTimeoutMs ?? 8000;
  let first;
  if (mode === 'auto' && limit > 0 && navigator.onLine !== false) {
    const dev = run('auto', capDevice);
    dev.catch(() => {});
    const TIMEOUT = Symbol('timeout');
    const raced = await Promise.race([dev, new Promise(r => setTimeout(() => r(TIMEOUT), limit))]);
    if (raced === TIMEOUT) {
      try { const c = await run('cloud', capCloud); c.escalated = true; c.timedOut = true; return c; } catch (_) { first = await dev; }
    } else first = raced;
  } else first = await run(mode, mode === 'cloud' ? capCloud : capDevice);
  const couldUseMoreRefs = referenceParts(catalog, products, capCloud).length / 2 > first.usedRefs;
  if (!first.picks.length && mode === 'auto' && navigator.onLine !== false && (first.source === 'device' || couldUseMoreRefs)) {
    try { const second = await run('cloud', capCloud); second.escalated = true; second.ms += first.ms; return second; } catch (_) { /* keep first */ }
  }
  return first;
}
