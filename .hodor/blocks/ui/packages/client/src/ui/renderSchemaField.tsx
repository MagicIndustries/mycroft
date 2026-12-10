// Owned forever — hodor never touches this file. Every import site uses
// this name, so overriding here wins everywhere: replace the re-export with
// your own implementation (wrap the Base or write from scratch).
import { renderSchemaFieldBase } from './renderSchemaField.base.js';

export const renderSchemaField = renderSchemaFieldBase;
export type { RenderSchemaFieldOptions } from './renderSchemaField.base.js';
