export default {
  async fetch(request, env) {
    const url = new URL(request.url);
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
