// Owned forever — hodor never touches this file. Every import site uses
// these names, so overriding here wins everywhere: replace a re-export with
// your own implementation (wrap the Base or write from scratch).
//
// An app with its own conventions overrides here — e.g. to scan extra
// directories, or to allow a fifth suppression kind its own tooling checks.
export {
  checkFormElementsBase as checkFormElements,
  stripCommentsBase as stripComments,
} from './formLint.base.js';
export type { FormLintOptions, FormLintViolation } from './formLint.base.js';
