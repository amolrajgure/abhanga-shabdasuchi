// Registers the service worker that keeps every file on the phone (mobile copy only).
(() => {
  if (!("serviceWorker" in navigator) || !/^https?:/.test(location.protocol)) return;
  const note = (t) => {
    const show = () => {
      const d = document.createElement("div"); d.className = "pwanote"; d.textContent = t;
      document.body.appendChild(d); setTimeout(() => d.remove(), 4500);
    };
    document.body ? show() : addEventListener("DOMContentLoaded", show);
  };
  navigator.serviceWorker.addEventListener("message", (e) => {
    if (e.data === "cached") note("ऑफलाइन वापरासाठी तयार ✓");
    if (e.data === "failed") note("सर्व फाइली उतरल्या नाहीत — इंटरनेट चालू ठेवून पुन्हा उघडा");
  });
  // a new version took over: reload once so it shows now, not only next time
  if (navigator.serviceWorker.controller) {
    let done = false;
    navigator.serviceWorker.addEventListener("controllerchange", () => { if (!done) { done = true; location.reload(); } });
  }
  addEventListener("load", () => navigator.serviceWorker.register("sw.js", { updateViaCache: "none" })
    .then((r) => r.update()).catch(() => {}));
})();
