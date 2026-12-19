// A prompt that opens a thread may name a project that has no record yet:
// 'Call this project "Butler Voice", related to the mycroft project'. The
// titling model, which reads the prompt anyway, says what name it saw and
// which existing project it was said to belong with. This decides, without a
// model, whether that is taken at its word.

export interface KnownProject {
  id: number;
  name: string;
  aliases: string | null;
}

export type NamedProject =
  /** The name is one an existing project already goes by. */
  | { existing: number }
  /** A project to make, and the one it is part of when the prompt said. */
  | { make: string; partOf: number | null };

const flat = (text: string) => text.toLowerCase().replace(/\s+/g, ' ').trim();

/**
 * What to do about a project name the titling model read in a prompt; null
 * when nothing. The name is used only when the prompt itself holds it, word
 * for word: the operator named the project, the model did not.
 */
export function namedProject(
  said: { newProject: string | null; partOf: string | null },
  prompt: string,
  projects: readonly KnownProject[],
): NamedProject | null {
  const name = (said.newProject ?? '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^["'“‘]+|["'”’.]+$/g, '');
  if (name.length < 2 || name.length > 80) return null;
  if (!flat(prompt).includes(flat(name))) return null;
  const goesBy = (p: KnownProject) => [
    p.name,
    ...(p.aliases ?? '')
      .split(',')
      .map((a) => a.trim())
      .filter(Boolean),
  ];
  const existing = projects.find((p) => goesBy(p).some((n) => flat(n) === flat(name)));
  if (existing) return { existing: existing.id };
  const parent = said.partOf ? projects.find((p) => p.name === said.partOf) : undefined;
  return { make: name, partOf: parent?.id ?? null };
}
