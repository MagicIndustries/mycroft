// Putting instruction parts together for one session. Pure: given the parts
// and what the session is, it says which apply, in what order, and how they
// read. Nothing here touches the database or the disk.

export const LAYER_ORDER = ['instance', 'organisation', 'repoType', 'project', 'role'] as const;

export type Part = {
  id: number;
  name: string;
  title: string;
  kind: string;
  layer: string;
  scope: string | null;
  project_id: number | null;
  summary: string | null;
  body: string;
  version: number;
};

/** What a session is, as far as choosing its parts goes. */
export type SessionContext = {
  organisation: string | null;
  repoTypes: readonly string[];
  project_id: number | null;
};

const same = (a: string | null, b: string | null) =>
  a !== null && b !== null && a.trim().toLowerCase() === b.trim().toLowerCase();

function applies(part: Part, to: SessionContext): boolean {
  switch (part.layer) {
    case 'instance':
      return true;
    case 'organisation':
      return same(part.scope, to.organisation);
    case 'repoType':
      return to.repoTypes.some((type) => same(part.scope, type));
    case 'project':
      return part.project_id !== null && part.project_id === to.project_id;
    default:
      // A role's parts are not given at start; a session asks for them by name.
      return false;
  }
}

const layerRank = (layer: string) => {
  const rank = (LAYER_ORDER as readonly string[]).indexOf(layer);
  return rank === -1 ? LAYER_ORDER.length : rank;
};

/** The parts a session is given at start: widest rules first, its own project's last. */
export function partsAtStart(parts: readonly Part[], to: SessionContext): Part[] {
  return parts
    .filter((part) => applies(part, to))
    .sort((a, b) => layerRank(a.layer) - layerRank(b.layer) || a.name.localeCompare(b.name));
}

/** The parts a session may ask for by name: its own, and any role's. */
export function partsOnRequest(parts: readonly Part[], to: SessionContext): Part[] {
  return parts.filter((part) => part.layer === 'role' || applies(part, to));
}

// Rules and notes are given in full. Skills and agent definitions are long and
// mostly unused in any one session, so they are listed and fetched when wanted.
const IN_FULL = new Set(['rule', 'notes']);

/** The text handed to a session when it starts. Empty when it has no parts. */
export function startText(parts: readonly Part[]): string {
  if (parts.length === 0) return '';
  const full = parts.filter((part) => IN_FULL.has(part.kind));
  const listed = parts.filter((part) => !IN_FULL.has(part.kind));
  const out = [
    'The rules and notes below are given to this session by Mycroft and are the ones in force for this work. Where a later one disagrees with an earlier one, the later one applies.',
  ];
  for (const part of full)
    out.push(
      `<part name="${part.name}" version="${part.version}" title="${part.title}">\n${part.body.trim()}\n</part>`,
    );
  if (listed.length > 0) {
    out.push(
      'Further parts you can read with the mycroft get_part tool, by name, when the work calls for one:',
      listed
        .map((part) => `- ${part.name} (${part.kind}): ${part.summary?.trim() || part.title}`)
        .join('\n'),
    );
  }
  return out.join('\n\n');
}
