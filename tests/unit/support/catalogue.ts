/**
 * Test support: the downloaded schema snapshots.
 *
 * `public/schemas/` is gitignored, so a checkout without the snapshots must skip
 * the checks that need them, and say why. Both the smoke test and the access
 * table test read the catalogue through this module.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseCatalogue, type Catalogue } from '../../../src/lib/catalog';

export const repository = fileURLToPath(new URL('../../../', import.meta.url));
export const schemaDirectory = join(repository, 'public', 'schemas');
export const snapshotsPresent = existsSync(join(schemaDirectory, 'index.json'));

/**
 * The release workflow sets this, so a run without the snapshots cannot pass:
 * `public/schemas/` is gitignored, and a green suite that never looked at a
 * single schema would be worse than a red one.
 */
const requireSnapshots = Boolean(process.env.REQUIRE_SCHEMA_SNAPSHOTS);

if (!snapshotsPresent) {
  console.warn(
    `\nSKIPPED: ${join(schemaDirectory, 'index.json')} is missing.\n` +
      'Run `npm run schemas:refresh` locally, or let the release workflow download the\n' +
      'datafordeler-schemas artifact into public/schemas, so the snapshots are checked.\n',
  );
  if (requireSnapshots) {
    throw new Error(
      'REQUIRE_SCHEMA_SNAPSHOTS is set but public/schemas/index.json is missing. ' +
        'Download the datafordeler-schemas artifact into public/schemas before testing.',
    );
  }
}

export const catalogue: Catalogue = snapshotsPresent
  ? parseCatalogue(JSON.parse(readFileSync(join(schemaDirectory, 'index.json'), 'utf8')))
  : { downloadedAt: '', schemas: [] };

export const registers = catalogue.schemas.map(entry => entry.register);