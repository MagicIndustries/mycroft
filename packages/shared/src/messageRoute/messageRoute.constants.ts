// Owned forever — hodor never touches this file. Plain data, no Zod or
// schema imports, so both the messageRoute table and the schema layer can
// depend on it. Add a value here and both sides pick it up.

export const MESSAGE_ROUTE_KIND = ['progress', 'result', 'question', 'answer', 'notice'] as const;
export type MessageRouteKind = (typeof MESSAGE_ROUTE_KIND)[number];

export const MESSAGE_ROUTE_SHOW_IN = ['thread', 'parent', 'both'] as const;
export type MessageRouteShowIn = (typeof MESSAGE_ROUTE_SHOW_IN)[number];

export const MESSAGE_ROUTE_WAKE = ['never', 'when_working', 'if_asked', 'always'] as const;
export type MessageRouteWake = (typeof MESSAGE_ROUTE_WAKE)[number];

export const MESSAGE_ROUTE_STATUS = ['active', 'proposed', 'retired'] as const;
export type MessageRouteStatus = (typeof MESSAGE_ROUTE_STATUS)[number];
