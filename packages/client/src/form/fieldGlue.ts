// Owned forever — hodor never touches this file. Every import site uses
// these names, so overriding here wins everywhere.
export {
  slugifyBase as slugify,
  numberFromInputBase as numberFromInput,
  toDateInputBase as toDateInput,
  fromDateInputBase as fromDateInput,
  normalizeOptionsBase as normalizeOptions,
  jsonTextFromValueBase as jsonTextFromValue,
  valueFromJsonTextBase as valueFromJsonText,
} from './fieldGlue.base.js';
export type { SelectOption, JsonParseResult } from './fieldGlue.base.js';
