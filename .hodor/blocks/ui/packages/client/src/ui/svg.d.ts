// Ambient module for `import url from './x.svg'` — Vite resolves this to
// the built asset's URL at build time; TypeScript needs telling what the
// import actually is. Needed here for hodor-logo.svg (HodorLogo.tsx) —
// vite/client's own asset-import types aren't referenced by the template's
// tsconfig by default, so this block ships its own narrow declaration
// rather than assuming the app has one.
declare module '*.svg' {
  const src: string;
  export default src;
}
