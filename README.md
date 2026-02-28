# Web Editor Demo

This is a demo repo of Monaco Editor and Rolldown build in browser.

Live preview [here](https://rolldown.cyberclone.me/).

## Why the Ideation

The goal was to create a lightweight, VSCode-like in-browser development environment without relying on a heavy backend server for code bundling or language services. By leveraging modern tools like Rolldown and the Monaco editor in the browser, we can provide a fast, responsive, and fully client-side playground for React and modern web development. This eliminates server dependency for builds and provides instant feedback to users.

## How Rolldown is Integrated

Rolldown is integrated to bundle modern JavaScript and TypeScript directly in the browser. 
**Special notes:**
- We provide a custom virtual file system plugin that intercepts Rolldown's module resolution and load hooks, feeding it files stored in memory.
- Since we run in the browser, all Node.js built-ins and standard library modules typically require polyfills or stubbing if used.
- The build process is debounced to run automatically as you type, providing seamless live previews.
- **ESM & Importmaps:** We bundle the application code into standard ES Modules (ESM). To resolve third-party dependencies natively in the browser without bundling them into a massive single file, we generate an `<importmap>` in the output HTML. This allows the browser to fetch modules like `react` or `react-dom` directly from CDNs (like `unpkg` or `esm.sh`) securely and efficiently.
- **Cross-Origin Headers for WASM:** Rolldown heavily relies on WebAssembly (WASM) and `SharedArrayBuffer` for performance. To enable `SharedArrayBuffer` in modern browsers, the server hosting the IDE *must* serve the page with strict Cross-Origin Isolation headers: `Cross-Origin-Embedder-Policy: require-corp` and `Cross-Origin-Opener-Policy: same-origin`. This is configured via a custom plugin in our `vite.config.ts`.

## How Monaco Editor is Integrated

Monaco Editor is used as the core text editing component. We initialize it using `@monaco-editor/react`. 
- We synchronize the editor's models with our virtual file system. Whenever a file is created or updated, we create or update a corresponding Monaco model.
- We listen to editor events to track the active file and open tabs context.
- We configure TypeScript compiler options (like `jsx: ts.JsxEmit.ReactJSX`, `moduleResolution: NodeJs`) to ensure seamless React support.

### How we handle Package.json

We parse the virtual `package.json` file to extract project dependencies. This allows us to know exactly which external libraries are in use and need to be fetched dynamically for type definitions, simulating a real Node.js project environment in the browser.

### How we handle Type Integration

Type integration runs entirely on the client to provide a rich developer experience:
- We read the `dependencies` from the parsed `package.json`.
- For each dependency (and essential React types), we dynamically fetch their `.d.ts` declaration files from a CDN (e.g. `unpkg.com`).
- We intelligently resolve types by checking both `@types/[package]` and the package's own specified typings field.
- These fetched types are then injected into Monaco's `typescriptDefaults` using `addExtraLib`.

### How we handle IntelliSense

With the types injected and the TypeScript compiler natively configured inside Monaco, the editor automatically provides rich IntelliSense, auto-completion, and inline errors just like VSCode.
- **Cmd+Click (Go to Definition):** We implemented a custom `DefinitionProvider` that parses import specifiers under the cursor, resolves them against our custom virtual file system, and navigates the editor to the correct target file model across the workspace.

---

## Getting Started

### Installation

Install the dependencies:

```bash
bun install
```

### Development

Start the development server with HMR:

```bash
bun run dev
```

Your application will be available at `http://localhost:5173`.

## Building for Production

Create a production build:

```bash
bun run build
```