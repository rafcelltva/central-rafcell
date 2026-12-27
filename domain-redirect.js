import { handleScreenQuote, handleChargeQuote } from "./screen-quote-worker.js";
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/api/public-reviews") {
      if (request.method !== "GET") return new Response("Method not allowed", {status: 405, headers: {Allow: "GET"}});
      try {
        const upstream = await fetch("https://script.google.com/macros/s/AKfycbwMpeKG1fgckj4Mlg_bfk7xj4NKleACqqUnSZG0lOYyZFzeF4JLXf36Uf8VPnhl8iHr9w/exec", {redirect: "follow"});
        if (!upstream.ok) throw new Error("Consulta indisponível");
        const data = await upstream.json();
        if (!data.ok || !Number.isFinite(data.rating) || !Number.isInteger(data.count) || !Array.isArray(data.reviews)) {
          throw new Error("Resposta inválida");
        }
        return Response.json(data, {headers: {"Cache-Control": "public, max-age=60"}});
      } catch (_) {
        return Response.json({ok: false}, {status: 503, headers: {"Cache-Control": "no-store"}});
      }
    }
    if (/^\/__rafcell_internal_catalog_v\d+(?:\/|$)/.test(url.pathname)) return new Response("Not found", {status:404});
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

