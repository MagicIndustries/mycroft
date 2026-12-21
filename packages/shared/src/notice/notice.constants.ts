// Owned forever — hodor never touches this file. Plain data, no Zod or
// schema imports, so both the notice table and the schema layer can
// depend on it. Add a value here and both sides pick it up.

export const NOTICE_KIND = ['room', 'look', 'register', 'limits', 'review', 'backlog'] as const;
export type NoticeKind = (typeof NOTICE_KIND)[number];

export const NOTICE_STATUS = ['open', 'dismissed', 'started'] as const;
export type NoticeStatus = (typeof NOTICE_STATUS)[number];
