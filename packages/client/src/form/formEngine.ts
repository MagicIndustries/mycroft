// Owned forever — hodor never touches this file. Every import site uses
// these names, so overriding here wins everywhere.
export {
  firstErrorBase as firstError,
  fieldErrorForBase as fieldErrorFor,
  slugSourceBase as slugSource,
} from './formEngine.base.js';
import { isLongTextNameBase } from './formEngine.base.js';

// The base list plus this app's own long-form field: a session's opening prompt
// travels as `body`, already covered; `text` is a bus message and `guidance`
// is what a model in the catalogue is for.
export const isLongTextName = (name: string) =>
  name === 'text' || name === 'guidance' || name === 'note' || isLongTextNameBase(name);
