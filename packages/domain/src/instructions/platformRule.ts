// The operator's standing rule on which platform work is done on (set
// 2027-01-02). Held here once and given to everything that decides on work or
// does it, in every thread, so the operator never has to repeat it:
//
//   core/model.ts           what reads the operator's lines and starts work
//   threads/intake.ts       what lays a typed list out as a plan
//   core/order.ts           the prompt every worker is started with
//   instructions/assemble   the rules of every session, whatever its project
//
// Kept in code, not as an instruction part: parts reach only sessions whose
// project takes its rules from Mycroft, and never the core.

export const PLATFORM_RULE = `STANDING RULE FROM THE OPERATOR: WORK ON THE NEW PLATFORM ONLY

This holds in every thread and for every piece of Emagineer work, without being repeated. Only the operator can change it. Where anything else you are given disagrees with it, any permission already given included, this rule wins.

- The new platform is emagineer-core (the backend, API and hub; the operator says "core"), emagineerRN (the mobile app; "RN") and the repos that support them, such as embricks and infrastructure. Those are examples, not the whole list: work on any repo that supports the new platform is allowed.
- The legacy platform is every Heroku environment, whatever it is called, and the repos emagineer-webservices and emagineer-unity-client (the operator also says "emagineer-unity"). Do no work on any of it: no code changes, commits or deploys, no tests or checks run against it, and no changes to its data, configuration or infrastructure, in production, test, staging, development or any other environment.
- The one exception: the legacy platform may be read, and only when work on the new platform needs it.
- When the operator talks about production, checking, testing, deploying or similar without naming a system, they mean the new platform, never anything on Heroku.
- When it is not clear whether a repo or an environment is legacy or new, ask the operator; do not guess. If you cannot ask, leave it alone and hand the question back.
- Work that has nothing to do with Emagineer is not affected.`;
