import { handleMeta } from "./meta-integration/meta-worker.js";
import { handleScreenQuote, handleChargeQuote } from "./screen-quote-worker.js";
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname.startsWith("/api/meta/")) return handleMeta(request, env);
    if (url.pathname === "/api/charge-quote") return handleChargeQuote(request, env);
    if (url.pathname === "/api/charge-review") return handleChargeQuote(request, env, true);
    if (["/api/screen-quote", "/api/screen-review", "/api/battery-quote", "/api/battery-review", "/api/device-search"].includes(url.pathname)) {
      return handleScreenQuote(request, env);
    }
    const trackingOnly = [...url.searchParams.keys()].every(
      key => /^utm_/i.test(key) || ["gclid", "gbraid", "wbraid"].includes(key.toLowerCase())
    );
    if (url.hostname === "central-rafcell.rafcelltva.workers.dev" &&
        url.pathname === "/" && ["GET", "HEAD"].includes(request.method) && trackingOnly) {
      const destination = new URL("https://rafcell.com.br/");
      destination.search = url.search;
      return Response.redirect(destination.toString(), 301);
    }
    return env.ASSETS.fetch(request);
  }
};

