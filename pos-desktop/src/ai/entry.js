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

/** products: S.products values. blob: JPEG/PNG Blob. mode: auto | cloud | local.
 *  In "auto" mode, if the on-device model finds nothing and we are online, the same photo is retried in the cloud. */
export async function identify(products, blob, mode) {
  if (!ai) throw new Error('AI not initialised');
  const catalog = buildCatalog(products, cfg.maxCatalog || 400);
  if (!catalog.length) return { picks: [], source: null };
  const data = await new Promise((res, rej) => {
    const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1]); r.onerror = rej; r.readAsDataURL(blob);
  });
  const run = async m => {
    const t0 = performance.now();
    const result = await modelFor(m, catalog).generateContent([buildPrompt(catalog), { inlineData: { data, mimeType: blob.type || 'image/jpeg' } }]);
    const text = result.response.text();
    return {
      picks: parseAnswer(text, catalog),
      source: result.response.inferenceSource === InferenceSource.ON_DEVICE ? 'device' : 'cloud',
      ms: Math.round(performance.now() - t0), raw: text
    };
  };
  const first = await run(mode);
  if (!first.picks.length && mode === 'auto' && first.source === 'device' && navigator.onLine !== false) {
    try { const second = await run('cloud'); second.escalated = true; second.ms += first.ms; return second; } catch (_) { /* keep the on-device result */ }
  }
  return first;
}
