// Owned forever — hodor never touches this file. Every import site uses
// these names, so overriding here wins everywhere: replace a re-export with
// your own implementation (wrap the Base or write from scratch).
export {
  jsonShapeOfBase as jsonShapeOf,
  unwrapNullableBase as unwrapNullable,
} from './schemaJson.base.js';
export type { JsonProp, JsonSchemaShape } from './schemaJson.base.js';
