import { createContext, createRequestHandler, RouterContextProvider } from "react-router";



const requestHandler = createRequestHandler(
  () => import("virtual:react-router/server-build"),
  import.meta.env.MODE,
);

const cfContext = createContext<ExecutionContext>();
export default {
  fetch(request, env, ctx) {
    const context = new RouterContextProvider();
    context.set(cfContext, ctx);
    return requestHandler(request, context);
  },
} satisfies ExportedHandler<Env>;
