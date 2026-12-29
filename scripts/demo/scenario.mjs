// The demo's made-up work. Nothing here is real: each session Mycroft starts in
// the demo instance is played by fake-claude.mjs from the first script below
// whose `match` fits the session's opening prompt (or, for a later prompt,
// `followUp`). Mycroft itself is real: it names, files, routes and suggests
// splits with its own model calls.
//
// A step is one of:
//   { tool: 'Read', input: {...} }         a tool call, shown as the session working
//   { progress: 'one line' }               note_progress: a quiet line in the thread
//   { split: { title, ask, blocking, purpose } }  propose_split: a child thread
//   { ask: { question, options: [{label, description}], recommended, blocking } }
//                                           ask_operator: a question card
//   { permission: { tool, input } }        a permission prompt: needs the operator's Allow
//   { wait: ms }
//   { say: 'closing words' }               the turn's last words (Stop)
//   { report: 'text' }                     report_result to the thread that waits

// Initiatives the demo files work under. Brickieverse already exists in the
// copied reference data; the rest are made by setup, each part of a project.
// The long-running threads, by the operator's names, and the heading each must
// end up under in the console's list (its project). null: no project fits, so
// it stays unfiled. Mycroft files them itself from what is typed; the run
// checks it filed each one here and says so when it did not.
export const THREADS = [
  { name: 'Brickieverse navigation', under: 'Brickieverse' },
  { name: 'Lemoji pipeline', under: 'Emagineer platform' },
  { name: 'On-Device Brickie Pipeline', under: 'Emagineer platform' },
  { name: 'Screen layout cleanup', under: 'emagineerRN' },
  { name: 'Production Legacy Data Import', under: 'emagineer-core' },
  { name: 'Butler and modular personality', under: 'mycroft' },
  { name: 'Rich Text Editor Controls', under: 'mdhatter' },
  { name: 'Web Clipper', under: 'mycroft' },
  { name: 'Knowledgebase', under: 'mycroft' },
  { name: 'Research: Brickie Character auto-rigging', under: 'Brickieverse' },
  { name: 'Research: Autism Burnout & Lymphatic Issues', under: null },
  { name: 'Research: Furniture Placement Game UX best practices and successful examples', under: null },
];
export const threadNamed = (name) => THREADS.find((t) => t.name === name);

const read = (file_path) => ({ tool: 'Read', input: { file_path } });
const grep = (pattern, path = '.') => ({ tool: 'Grep', input: { pattern, path } });
const bash = (command) => ({ tool: 'Bash', input: { command } });
const edit = (file_path) => ({ tool: 'Edit', input: { file_path } });
const write = (file_path) => ({ tool: 'Write', input: { file_path } });
const web = (query) => ({ tool: 'WebSearch', input: { query } });
const fetch = (url) => ({ tool: 'WebFetch', input: { url } });

/** Several quick tool calls in a row, so a card is seen working. */
const burst = (...calls) => calls.flatMap((c) => [c, { wait: 1200 }]);

export const SCRIPTS = [
  // Before navigation: its prompt carries the navigation thread's asks, and must
  // not be played as that thread again.
  {
    name: 'door-placement',
    match: /door placement|place doors|placing doors/i,
    steps: [
      ...burst(
        read('emagineer-core/packages/client/src/modules/room/RoomEditor.tsx'),
        grep('exits', 'emagineer-core/packages/shared/src/room'),
        write('emagineer-core/packages/client/src/modules/room/DoorPlacer.tsx'),
      ),
      { progress: 'Doors drag onto a room wall in the hub editor and snap to the wall grid.' },
      ...burst(edit('emagineer-core/packages/client/src/modules/room/RoomEditor.tsx'), bash('pnpm test DoorPlacer')),
      { report: 'Door placement is in the hub room editor: drag a door onto a wall, pick the room it leads to. It writes the exits the core thread added. Branch mycroft/t-door-placement, tests pass.' },
      { say: 'Doors can be placed in the hub room editor and write the room exits. Reported back to the navigation thread.' },
    ],
  },
  {
    name: 'brickieverse-navigation',
    match: /navigation|navigate between rooms/i,
    steps: [
      ...burst(
        read('emagineer-core/CONTEXT.md'),
        grep('roomId', 'emagineerRN/src'),
        read('emagineerRN/src/screens/brickieverse/RoomScreen.tsx'),
      ),
      { progress: 'Mapped how rooms load today: one screen per room, no way between them.' },
      ...burst(grep('room_settings', 'emagineer-core/packages'), read('emagineer-core/packages/shared/src/room/room.contract.ts')),
      {
        split: {
          title: 'core: room graph and exits in the room contract',
          ask: 'In emagineer-core, add exits to the room record (which room, which door) and return them on the room contract, so the app can draw a way between rooms. Report the contract change when done.',
          blocking: true,
          purpose: 'build',
        },
      },
      { wait: 3000 },
      {
        split: {
          title: 'RN: swipe and door taps move between rooms',
          ask: "In emagineerRN, let the player move between Brickieverse rooms by tapping a door or swiping at the room's edge, using the exits the core thread adds. Keep the transition under 300ms on a mid-range phone.",
          blocking: true,
          purpose: 'build',
        },
      },
      { progress: 'Parcelled out: core contract first, then the app. Waiting on both.' },
      { wait: 4000 },
      {
        ask: {
          question: 'Should rooms the player has not unlocked show their doors?',
          options: [
            { label: 'Show them locked', description: 'Doors are drawn with a lock; tapping says how to unlock.' },
            { label: 'Hide them', description: 'Only reachable rooms have doors.' },
          ],
          recommended: 'Show them locked',
          blocking: false,
        },
      },
      { say: 'Navigation is parcelled out: core is adding exits to the room contract, and the app thread will build door taps and swipes on top. I asked you whether locked rooms show their doors.' },
    ],
    followUp: [
      ...burst(read('emagineerRN/src/screens/brickieverse/RoomScreen.tsx')),
      { progress: 'Taken on board; the app thread will get it with its next turn.' },
      { say: 'Noted, and passed to the app thread: it is part of the transition work.' },
    ],
  },
  {
    name: 'core-room-graph',
    match: /room graph|exits to the room record/i,
    steps: [
      ...burst(
        read('emagineer-core/packages/domain/src/room/room.table.ts'),
        edit('emagineer-core/packages/domain/src/room/room.table.ts'),
        edit('emagineer-core/packages/shared/src/room/room.schemas.ts'),
        bash('pnpm typecheck'),
        bash('pnpm test --filter room'),
      ),
      { progress: 'Exits added to the room record; contract returns them. Tests pass.' },
      { report: 'Room exits are on the room contract: `exits: { toRoomId, door }[]`. Branch mycroft/t-core-room-graph, 2 commits, tests pass. The app can read them from GET /rooms/:id.' },
      { say: 'Done: exits are on the room contract and reported back to the navigation thread.' },
    ],
  },
  {
    name: 'rn-room-transitions',
    match: /door taps|swipe and door|tapping a door/i,
    steps: [
      ...burst(
        read('emagineerRN/src/screens/brickieverse/RoomScreen.tsx'),
        grep('useRoom', 'emagineerRN/src'),
        write('emagineerRN/src/screens/brickieverse/RoomTransition.tsx'),
        edit('emagineerRN/src/screens/brickieverse/RoomScreen.tsx'),
        bash('pnpm tsc --noEmit'),
      ),
      { progress: 'Door taps wired; swipe at the edge next.' },
      ...burst(edit('emagineerRN/src/screens/brickieverse/RoomScreen.tsx'), bash('pnpm test RoomTransition')),
      { say: 'Door taps and edge swipes move between rooms with a 240ms cross-fade. Locked doors are waiting on your answer in the parent thread.' },
    ],
  },
  {
    name: 'lemoji-pipeline',
    match: /lemoji/i,
    steps: [
      ...burst(read('emagineer-core/docs/lemoji.md'), grep('lemoji', 'emagineer-core/packages'), bash('ls renders/lemoji')),
      { progress: 'Render queue for lemoji found; 40 of 212 faces still unrendered.' },
      ...burst(edit('emagineer-core/packages/domain/src/lemoji/lemoji.pipeline.ts'), bash('pnpm test lemoji')),
      {
        permission: { tool: 'Bash', input: { command: 'gsutil -m cp renders/lemoji/*.png gs://emagineer-renders/lemoji/' } },
      },
      { progress: 'Upload of the rendered faces allowed; 212 of 212 in the bucket.' },
      { say: 'The lemoji pipeline now renders, checks and uploads every face in one run. All 212 are in the bucket.' },
    ],
    followUp: [{ progress: 'Looking at that now.' }, ...burst(grep('palette', 'emagineer-core/packages/domain/src/lemoji')), { say: 'Done: the palette is read from the set, not hard-coded.' }],
  },
  {
    name: 'on-device-brickie',
    match: /on-device|on device/i,
    steps: [
      ...burst(read('emagineerRN/src/brickie/pipeline.ts'), web('react native onnx runtime mobile gpu delegate'), read('emagineerRN/package.json')),
      { progress: 'Measured: the scan model runs at 180ms a frame on the Pixel 7 with the GPU delegate.' },
      ...burst(edit('emagineerRN/src/brickie/pipeline.ts'), bash('pnpm test brickie')),
      { say: 'Brickie scanning runs fully on the phone now: 180ms a frame on a Pixel 7, no server round trip. Next is the iOS build.' },
    ],
  },
  {
    name: 'screen-layout',
    match: /layout|safe area|spacing/i,
    steps: [
      ...burst(grep('paddingTop', 'emagineerRN/src/screens'), read('emagineerRN/src/ui/Screen.tsx'), edit('emagineerRN/src/ui/Screen.tsx'), edit('emagineerRN/src/screens/home/HomeScreen.tsx')),
      { progress: 'Moved 14 screens onto the shared Screen frame; 6 to go.' },
      ...burst(edit('emagineerRN/src/screens/settings/SettingsScreen.tsx'), bash('pnpm tsc --noEmit')),
      { say: 'All 20 screens use the shared Screen frame: one safe-area rule, one spacing scale. Screenshots are in the Output tab.' },
    ],
  },
  {
    name: 'legacy-import',
    match: /legacy/i,
    steps: [
      ...burst(read('emagineer-core/docs/legacy/README.md'), bash('psql legacy -c "select count(*) from users"'), read('emagineer-core/packages/domain/src/import/legacyUsers.pipeline.ts')),
      { progress: 'Staging run: 48,210 users read, 312 with duplicate emails.' },
      {
        ask: {
          question: '312 legacy users share an email with another account. How should the import treat them?',
          options: [
            { label: 'Merge into the newest', description: 'Keep the most recently active account and attach the others\' builds to it.' },
            { label: 'Import and flag', description: 'Import all of them and list the duplicates for support.' },
            { label: 'Skip them', description: 'Leave them out of this run.' },
          ],
          recommended: 'Merge into the newest',
          blocking: true,
        },
      },
      { progress: 'Merging duplicates into the newest account.' },
      ...burst(edit('emagineer-core/packages/domain/src/import/legacyUsers.pipeline.ts'), bash('pnpm test import')),
      { say: 'The legacy import is ready for production: 48,210 users, duplicates merged into the newest account, builds carried across. It needs your go to run against production.' },
    ],
  },
  {
    name: 'butler',
    match: /butler|personality/i,
    steps: [
      ...burst(read('mycroft/docs/butler.md'), grep('voice', 'mycroft/packages/domain/src'), write('mycroft/packages/domain/src/personality/traits.ts')),
      { progress: 'Personality split into traits: register, warmth, brevity, humour; each a record.' },
      {
        split: {
          title: 'Research: voice options for the butler',
          ask: 'Compare text-to-speech voices that could give the butler a dry, warm English voice: quality, cost, latency, local options. A short table and a recommendation.',
          blocking: false,
          purpose: 'research',
        },
      },
      ...burst(edit('mycroft/packages/domain/src/personality/traits.ts'), bash('pnpm test personality')),
      { say: 'Personality is now modular: traits as records, combined per context. I split the voice research out as an aside.' },
    ],
  },
  {
    name: 'voice-research',
    match: /voice options|text-to-speech/i,
    steps: [
      ...burst(web('best expressive text to speech voices 2026 comparison'), fetch('https://example.org/tts-benchmarks'), web('local tts model british voice')),
      { progress: 'Five candidates shortlisted; two run locally.' },
      { say: '| Voice | Quality | Latency | Local |\n|---|---|---|---|\n| A | excellent | 300ms | no |\n| B | very good | 120ms | yes |\n\nRecommendation: B for everyday lines, A for long readings.' },
    ],
  },
  {
    name: 'mdhatter-editor',
    match: /rich text|editor controls|toolbar/i,
    steps: [
      ...burst(read('mdhatter/src/editor/Editor.tsx'), grep('toolbar', 'mdhatter/src'), write('mdhatter/src/editor/Toolbar.tsx'), edit('mdhatter/src/editor/Editor.tsx'), bash('pnpm test editor')),
      { progress: 'Bold, italic, headings, lists and links on the toolbar; keyboard shortcuts match.' },
      { say: 'The editor has a toolbar: bold, italic, headings, lists, links and code, each with its shortcut shown on hover.' },
    ],
    followUp: [...burst(edit('mdhatter/src/editor/Toolbar.tsx')), { say: 'Table insertion added to the toolbar.' }],
  },
  {
    name: 'web-clipper',
    match: /clipper/i,
    steps: [
      ...burst(read('mycroft/docs/knowledge.md'), write('mycroft/clipper/manifest.json'), write('mycroft/clipper/src/clip.ts')),
      { progress: 'Clipper saves the page, the selection and where it came from; sends to Mycroft as a note.' },
      { say: 'The web clipper extension saves a page or a selection as a note in Mycroft, with its address and the time.' },
    ],
  },
  {
    name: 'knowledgebase',
    match: /knowledge ?base|knowledge/i,
    steps: [
      ...burst(read('mycroft/docs/knowledge.md'), grep('note', 'mycroft/packages/domain/src/threads')),
      { progress: 'Notes, clips and research results as one kind of item, linked by project and sphere.' },
      { say: 'Drafted the knowledge base model: items with purpose and sphere, linked to projects and threads. Ready for your review.' },
    ],
  },
  {
    name: 'autorig-research',
    match: /auto-?rig/i,
    steps: [
      ...burst(web('automatic rigging of brick built characters'), web('mixamo auto rig api alternatives'), fetch('https://example.org/auto-rigging-survey')),
      { progress: 'Three approaches: skeleton templates per body type, learned rigging, and LDraw part joints.' },
      { say: 'Auto-rigging Brickie characters: LDraw part joints give the skeleton almost for free; a template per body type covers the rest. Summary and sources in the Output tab.' },
    ],
  },
  {
    name: 'burnout-research',
    match: /burnout|lymphatic/i,
    steps: [
      ...burst(web('autistic burnout recovery research'), web('lymphatic system fatigue research'), fetch('https://example.org/burnout-review')),
      { progress: 'Reading the review literature; keeping only peer-reviewed sources.' },
      { say: 'Summary of the research on autistic burnout and lymphatic issues, with what is well supported and what is not. Sources listed.' },
    ],
  },
  {
    name: 'furniture-ux-research',
    match: /furniture/i,
    steps: [
      ...burst(web('furniture placement game ux snapping rotation'), web('house flipper placement controls review'), web('animal crossing furniture placement design')),
      { progress: 'Patterns: snap-to-grid with free mode, rotate on a second finger, ghost preview with collision tint.' },
      { say: 'Furniture placement UX: the games that do it well share five habits. Table and examples in the Output tab.' },
    ],
  },
];

/** A session's script: the first whose match fits its opening prompt, else a plain one. */
export function scriptFor(prompt) {
  return (
    SCRIPTS.find((s) => s.match.test(prompt)) ?? {
      name: 'plain',
      steps: [...burst(read('README.md'), grep('TODO')), { say: 'Done.' }],
    }
  );
}
