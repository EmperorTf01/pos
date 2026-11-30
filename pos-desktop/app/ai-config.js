// Firebase web config (public by design) + AI settings. Replace values with your own project's.
window.POS_AI_CONFIG = {
  firebase: {
    apiKey: "AIzaSyDUZtsax88DRY7XpB6EUuQGbaBfMupoCd4",
    authDomain: "pos-hackathon-c4299.firebaseapp.com",
    projectId: "pos-hackathon-c4299",
    storageBucket: "pos-hackathon-c4299.firebasestorage.app",
    messagingSenderId: "730691695260",
    appId: "1:730691695260:web:af17041785101a3aad3359"
  },
  cloudModel: "gemini-3.5-flash-lite", // any Gemini model that accepts images in Firebase AI Logic
  appCheckDebug: "e278748b-cf97-44df-bc8e-c212c0d31d79", // fixed App Check debug token: register this exact value once in the Firebase console, it then works on every device
  recaptchaSiteKey: ""                 // set a reCAPTCHA v3 key for production use
};
