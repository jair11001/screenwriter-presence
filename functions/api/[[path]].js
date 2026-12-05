const API_ORIGIN = "https://screenwriter-presence-api.shanshifilm.workers.dev";

export async function onRequest(context) {
  const incoming = new URL(context.request.url);
  const upstream = new URL(incoming.pathname + incoming.search, API_ORIGIN);
  const headers = new Headers(context.request.headers);
  headers.delete("host");
  headers.delete("content-length");

  try {
    const init = { method: context.request.method, headers, redirect: "manual" };
    if (context.request.method !== "GET" && context.request.method !== "HEAD") init.body = context.request.body;
    const response = await fetch(new Request(upstream.toString(), init));
    const responseHeaders = new Headers(response.headers);
    responseHeaders.set("Cache-Control", "no-store");
    responseHeaders.set("X-Screenwriter-API-Route", "pages-same-origin-proxy");
    return new Response(response.body, { status: response.status, statusText: response.statusText, headers: responseHeaders });
  } catch (error) {
    console.error("Same-origin API proxy failed", error);
    return Response.json(
      { error: "账户服务暂时不可用，请稍后重试", code: "API_UPSTREAM_UNAVAILABLE" },
      { status: 502, headers: { "Cache-Control": "no-store", "X-Screenwriter-API-Route": "pages-same-origin-proxy" } },
    );
  }
}
