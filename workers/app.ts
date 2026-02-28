import { createContext, createRequestHandler, RouterContextProvider } from "react-router";



const requestHandler = createRequestHandler(
  () => import("virtual:react-router/server-build"),
  import.meta.env.MODE,
);

const cfContext = createContext<ExecutionContext>();
export default {
  async fetch(request, env, ctx) {
    const context = new RouterContextProvider();
    context.set(cfContext, ctx);
    const response = await requestHandler(request, context);

    // Apply COOP/COEP headers to the SSR HTML for SharedArrayBuffer
    const headers = new Headers(response.headers);
    headers.set("Cross-Origin-Embedder-Policy", "require-corp");
    headers.set("Cross-Origin-Opener-Policy", "same-origin");

    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers,
    });
  },
} satisfies ExportedHandler<Env>;
