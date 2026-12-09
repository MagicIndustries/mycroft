// The OpenAPI artifact (constitution req 7): contracts are the API spec.
// Owned code — add one import + one entry per contract as models and blocks
// arrive (the hodor-add-model skill's checklist includes this).
//   pnpm openapi   →  openapi.json at the repo root
import { writeFile } from 'node:fs/promises';
import { generateOpenApi } from '@hodor/core/openapi';

const doc = generateOpenApi(
  {
    // -- contracts here --
  },
  { title: 'hodor-app', version: '0.0.0' },
);

await writeFile('openapi.json', `${JSON.stringify(doc, null, 2)}\n`);
console.log(`openapi.json: ${Object.keys(doc.paths).length} paths`);
process.exit(0);
