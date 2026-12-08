import { createHash, randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { buildSchema, validateSchema } from 'graphql';

const publicOrigin = 'https://datafordeler.dk';
const serviceOrigin = 'https://graphql.datafordeler.dk';

async function download(fetchFile, address) {
  const url = new URL(address);
  if (url.origin !== publicOrigin || url.username || url.password || url.search || url.hash) {
    throw new Error('Schema downloads must use public Datafordeler documentation URLs.');
  }
  const response = await fetchFile(url, { signal: AbortSignal.timeout(25_000), redirect: 'error' });
  if (!response.ok) throw new Error(`${url.pathname} returned HTTP ${response.status}.`);
  return Buffer.from(await response.arrayBuffer());
}

function documentedVersion(html) {
  const selector = html.match(/<select\b[^>]*\bid=["']dataset-versions["'][^>]*>([\s\S]*?)<\/select>/i)?.[1];
  if (!selector) return undefined;
  const options = [...selector.matchAll(/<option\b([^>]*)>\s*(\d+\.\d+\.\d+)\s*<\/option>/gi)];
  const selected = options.find(([, attributes]) => /\bselected(?:\s*=|\s|$)/i.test(attributes));
  return (selected ?? options[0])?.[2];
}

async function snapshot(source, fetchFile) {
  const [document, data] = await Promise.all([
    download(fetchFile, source.documentationUrl),
    download(fetchFile, source.sourceUrl),
  ]);
  const version = documentedVersion(document.toString('utf8'));
  if (!version || `v${version.split('.')[0]}` !== source.serviceVersion) {
    throw new Error(`The ${source.register} documentation shows ${version ?? 'no selected version'}, expected ${source.serviceVersion}. Review schemas/sources.json.`);
  }
  let schema;
  try {
    schema = buildSchema(data.toString('utf8'));
  } catch (error) {
    throw new Error(`The public ${source.register} download is invalid GraphQL SDL.`, { cause: error });
  }
  const errors = validateSchema(schema);
  if (errors.length) throw new Error(`The ${source.register} schema is invalid. ${errors[0].message}`);
  const queries = Object.keys(schema.getQueryType()?.getFields() ?? {});
  if (!queries.some(name => name.startsWith(`${source.register}_`))) {
    throw new Error(`The schema is missing the expected ${source.register} queries.`);
  }

  const sha256 = createHash('sha256').update(data).digest('hex');
  const id = `${source.register.toLowerCase()}-${source.serviceVersion}`;
  return {
    data,
    entry: {
      ...source,
      id,
      documentedVersion: version,
      endpoint: new URL(`/${source.register}/${source.serviceVersion}`, serviceOrigin).href,
      file: `${id}.${sha256.slice(0, 16)}.graphql`,
      sha256,
    },
  };
}

async function writeAtomic(dir, name, data) {
  const temporary = new URL(`.${randomUUID()}.tmp`, dir);
  try {
    await writeFile(temporary, data, { flag: 'wx' });
    await rename(temporary, new URL(name, dir));
  } finally {
    await rm(temporary, { force: true });
  }
}

export async function refreshSchemas(sources, dir, fetchFile = fetch) {
  if (!Array.isArray(sources) || !sources.length) throw new Error('The schema manifest is empty.');
  const ids = new Set();
  for (const source of sources) {
    if (typeof source?.register !== 'string' || !/^[A-Za-z][A-Za-z0-9_]*$/.test(source.register) ||
        typeof source.serviceVersion !== 'string' || !/^v[1-9]\d*$/.test(source.serviceVersion)) {
      throw new Error('Set a register code and a service version such as v3 for each source.');
    }
    const id = `${source.register.toLowerCase()}-${source.serviceVersion}`;
    if (ids.has(id)) throw new Error(`The schema manifest lists ${id} more than once.`);
    ids.add(id);
  }

  const files = await Promise.all(sources.map(source => snapshot(source, fetchFile)));
  const catalog = { downloadedAt: new Date().toISOString(), schemas: files.map(file => file.entry) };
  await mkdir(dir, { recursive: true });
  await Promise.all(files.map(({ entry, data }) => writeAtomic(dir, entry.file, data)));
  // Publish the index after every referenced file is complete.
  await writeAtomic(dir, 'index.json', JSON.stringify(catalog, null, 2) + '\n');
  return catalog;
}

if (import.meta.main) {
  const sources = JSON.parse(await readFile(new URL('../schemas/sources.json', import.meta.url), 'utf8'));
  const catalog = await refreshSchemas(sources, new URL('../public/schemas/', import.meta.url));
  for (const schema of catalog.schemas) {
    console.log(`Validated ${schema.register} ${schema.documentedVersion} · ${schema.sha256}`);
  }
}
