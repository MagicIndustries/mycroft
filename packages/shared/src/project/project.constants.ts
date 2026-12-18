// Owned forever — hodor never touches this file. Plain data, no Zod or
// schema imports, so both the project table and the schema layer can
// depend on it. Add a value here and both sides pick it up.

// What a project is to the operator:
//   repo        one repo, made with it; where a ticket is added or one thing reviewed
//   area        a standing group of repos that work goes on in (a platform, a product line)
//   initiative  a body of work in its own right, with a goal; long-lived or brief
export const PROJECT_KIND = ['repo', 'area', 'initiative'] as const;
export type ProjectKind = (typeof PROJECT_KIND)[number];
