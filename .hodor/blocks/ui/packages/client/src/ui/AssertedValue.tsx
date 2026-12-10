// Owned forever — hodor never touches this file. Every import site uses
// these names, so overriding here wins everywhere: replace a re-export with
// your own implementation (wrap the Base or write from scratch).
export {
  AssertedValueBase as AssertedValue,
  AssertedViewFieldBase as AssertedViewField,
  SuggestionChipBase as SuggestionChip,
  defaultDescribeAsserter,
  defaultRenderValue,
} from './AssertedValue.base.js';
export type {
  AssertedValueProps,
  AssertedViewFieldProps,
  AsserterKind,
  ClaimLike,
  ProvenanceHandlers,
  ResolutionLike,
  SuggestionChipProps,
} from './AssertedValue.base.js';
