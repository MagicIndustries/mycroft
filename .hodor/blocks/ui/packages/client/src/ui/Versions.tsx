// Owned forever — hodor never touches this file. Every import site uses
// these names, so overriding here wins everywhere: replace a re-export with
// your own implementation (wrap the Base or write from scratch).
export {
  VersionBannerBase as VersionBanner,
  VersionHistoryBase as VersionHistory,
  NOISE_FIELDS,
  diffSnapshots,
} from './Versions.base.js';
export type {
  FieldChange,
  VersionBannerProps,
  VersionEvent,
  VersionHistoryProps,
  VersionLike,
} from './Versions.base.js';
