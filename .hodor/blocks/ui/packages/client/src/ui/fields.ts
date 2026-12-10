// Owned forever — hodor never touches this file. Every import site uses
// these names, so overriding here wins everywhere: replace a re-export with
// your own implementation (wrap the Base or write from scratch).
import { fieldsFromSchemaBase } from './fields.base.js';

export const fieldsFromSchema = fieldsFromSchemaBase;
export type { Field, FieldInput } from './fields.base.js';
