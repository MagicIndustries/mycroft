// Owned forever — hodor never touches this file. Plain data, no Zod or
// schema imports, so both the quotaReading table and the schema layer can
// depend on it. Add a value here and both sides pick it up.

export const QUOTA_READING_PERIOD = ['five_hour', 'seven_day'] as const;
export type QuotaReadingPeriod = (typeof QUOTA_READING_PERIOD)[number];
