# Animal Shop POS — offline-first AI product recognition

Built for **#BuildHybridAI 2026** (platform: Web / Chrome).

A small shop's cash register that keeps working when the internet drops. A cashier points the
camera at a product (a feed bag with no scannable barcode, a loose item, a damaged label) and the
app names the product **from the shop's own price list**, then adds it to the cart after one tap.

The AI runs through **Firebase AI Logic hybrid inference**: Gemini Nano in Chrome when it is
available (private, free, works offline), Gemini in the cloud when it is not or when the cashier
wants maximum quality.

- Demo: _add hosted URL_
- Video: _add YouTube URL_

## What is new in this competition (existing app)

The POS itself (sales, stock, customers, credit, reports, printing, French/English/Arabic UI,
offline cache, multi-device sync) existed before the competition and is already used in a real shop.
**Built during the competition:**

| New | Where |
| --- | --- |
| Firebase AI Logic hybrid inference (on-device ↔ cloud) | `src/ai/entry.js` |
| Product matching: catalog → prompt → structured output → ranked picks | `src/ai/engine.js` |
| "Identify by photo" screen, mode switch, source badge, one-tap add to cart | `app/index.html` (`acts.idPhoto`) |
| App Check (debug provider) for every AI request | `src/ai/entry.js`, `app/ai-config.js` |
| French / English / Arabic strings for the new screen | `app/index.html` (`ai_*` rows) |
| Offline caching of the AI bundle | `app/sw.js` |
| Live barcode reading in the same camera view (no button), auto-add when the AI is sure, phone-to-PC delivery of the recognised product | `app/index.html` (`acts.idPhoto`, `sendProduct`) |
| Latency guard: if Gemini Nano is still busy after 8 s and the PC is online, the cloud answers instead | `src/ai/entry.js` |
| Matching against the shop's own product photos (reference images) | `src/ai/entry.js` |
| Unit tests for the matching logic | `tests/engine.test.js` |

## How Firebase AI Logic is used (runtime)

`src/ai/entry.js` imports `firebase/ai` and calls it on every photo:

```js
const ai = getAI(app, { backend: new GoogleAIBackend() });
const model = getGenerativeModel(ai, {
  mode: InferenceMode.PREFER_ON_DEVICE,              // or ONLY_IN_CLOUD / ONLY_ON_DEVICE
  onDeviceParams: { promptOptions: { responseConstraint: schema } },
  inCloudParams:  { model, generationConfig: { responseMimeType: 'application/json', responseSchema: schema } }
});
const result = await model.generateContent([prompt, { inlineData: { data, mimeType } }]);
result.response.inferenceSource;                     // on_device | in_cloud -> shown as a badge
```

- **Hybrid is the point:** a shop's connection is unreliable. *Offline first* uses Gemini Nano on the
  PC and only goes to the cloud when Nano is missing. *Cloud (best)* forces the larger model.
  *This PC only* never lets the photo leave the machine.
- **Answers are limited to the shop's list.** The product names are sent as a JSON-schema enum to both
  the cloud model and Chrome's on-device model, so the model cannot invent a product.
- **The cashier stays in control.** Up to three ranked picks are shown; nothing is added until tapped.
- **App Check** is enabled for AI Logic. A debug token is used in development (`app/ai-config.js`).
- **Honest source label:** the badge comes from the SDK's `inferenceSource`, not a guess.

## Run it

Requirements: Node 18+, a Firebase project with **AI Logic (Gemini Developer API)** enabled, and for the
on-device path desktop **Chrome 139+** with `chrome://flags/#prompt-api-for-gemini-nano-multimodal-input`
enabled.

```bash
npm install
npm test                       # unit tests
npm run build:ai               # bundles src/ai -> app/vendor/pos-ai.js
npx serve app                  # or open app/index.html through start-without-install.bat
```

1. Put your Firebase web config in `app/ai-config.js`.
2. Open the app in Chrome, press **Identify by photo**, then **Prepare offline AI** once (downloads Gemini Nano; needs internet once).
3. Open the browser console, copy the printed **App Check debug token**, and register it in
   Firebase console → App Check → your web app → Manage debug tokens.
4. Turn Wi-Fi off and identify a product.

The app has a built-in test-data loader (200 demo products) to try it without typing products in.

Hosting: `npx firebase-tools deploy --only hosting` (public folder is `app`).

The Windows installer (Electron) still works (`npm run dist`). Electron does not include Chrome's
on-device model, so there the app uses the cloud path automatically. For offline AI use Chrome or the
hosted web app.

## Limitations

- On-device inference needs desktop Chrome with Gemini Nano; phones and other browsers use the cloud.
- Recognition quality depends on the packaging being visible. Very large catalogs (400+ products) are truncated in the prompt.
- Product matching is a suggestion: always confirm before adding.

## License

Apache-2.0. See `LICENSE`.
