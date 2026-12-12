// What each field of a reference record means, shown under the field wherever
// its form appears: on its own screen, and in the dialog a picker opens.

export const RECORD_HELP: Record<string, Record<string, string>> = {
  environment: {
    name: 'What it is called, for example "test" or "production".',
    rank: 'Its place in the ladder: 1 for the first place a change runs, rising towards production.',
    needsApproval: 'Hold every deployment to it for your yes.',
    notes: 'What it is for and how it differs from the others.',
  },
  organisation: {
    name: 'Whose work it is, for example "emagineer".',
    notes: 'Anything a session should know about working for it.',
  },
  service: {
    name: 'The short name sessions use, for example "sentry".',
    title: 'Its full name, if the short one is not enough.',
    url: 'Where its console or documentation is.',
    notes: 'What it is used for here.',
  },
};
