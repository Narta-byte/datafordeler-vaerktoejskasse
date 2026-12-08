import { createHash, randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { buildSchema, validateSchema } from 'graphql';

const publicOrigin = 'https://datafordeler.dk';
const serviceOrigin = 'https://graphql.datafordeler.dk';
const registerCode = /^[A-Za-z][A-Za-z0-9_]*$/;
const majorVersion = /^v[1-9]\d*$/;

async function download(fetchFile, address, { allowQuery = false } = {}) {
  const url = new URL(address);
  if (url.origin !== publicOrigin || url.username || url.password || (!allowQuery && url.search) || url.hash) {
    throw new Error('Schema downloads must use public Datafordeler documentation URLs.');
  }
  const response = await fetchFile(url, { signal: AbortSignal.timeout(25_000), redirect: 'error' });
  if (!response.ok) throw new Error(`${url.pathname} returned HTTP ${response.status}.`);
  return Buffer.from(await response.arrayBuffer());
}

async function downloadJson(fetchFile, address, options) {
  const data = await download(fetchFile, address, options);
  try {
    return JSON.parse(data.toString('utf8'));
  } catch (error) {
    throw new Error(`${new URL(address).pathname} returned invalid JSON.`, { cause: error });
  }
}

export async function discoverSchemaSources(manifest, fetchFile = fetch) {
  const [catalogue, versions] = await Promise.all([
    downloadJson(fetchFile, manifest.catalogueUrl, { allowQuery: true }),
    downloadJson(fetchFile, manifest.versionFeedUrl),
  ]);
  if (catalogue?.status !== 'ok' || !Array.isArray(catalogue.result) || !catalogue.result.length) {
    throw new Error('Datafordeler returned no usable registry catalogue.');
  }
  if (!Array.isArray(versions)) throw new Error('Datafordeler returned no usable GraphQL version list.');

  const endpointVersions = new Map();
  for (const { schemaName, versionNumber } of versions) {
    if (typeof schemaName !== 'string' || !registerCode.test(schemaName) ||
        !Number.isSafeInteger(versionNumber) || versionNumber < 1 || endpointVersions.has(schemaName)) {
      throw new Error('Datafordeler returned an invalid or duplicate GraphQL endpoint version.');
    }
    endpointVersions.set(schemaName, `v${versionNumber}`);
  }

  const sources = new Map();
  for (const registry of catalogue.result) {
    if (!Array.isArray(registry?.datasets)) throw new Error('A Datafordeler registry is missing its datasets.');
    for (const dataset of registry.datasets) {
      if (dataset?.info?.serviceType?.title !== 'GraphQL Schema') continue;
      const register = dataset.fileDownloadServiceId;
      if (typeof register !== 'string' || !registerCode.test(register) ||
          typeof dataset.title !== 'string' || !dataset.title.trim() || typeof dataset.url !== 'string') {
        throw new Error('A Datafordeler GraphQL dataset is missing its schema code, title or documentation URL.');
      }
      const documentationUrl = new URL(dataset.url, publicOrigin);
      if (documentationUrl.origin !== publicOrigin || !documentationUrl.pathname.startsWith('/dataoversigt/')) {
        throw new Error(`The ${register} schema does not link to a Datafordeler documentation page.`);
      }
      const key = register.toLowerCase();
      if (sources.has(key)) throw new Error(`Datafordeler lists the ${register} schema more than once.`);
      const variant = Object.hasOwn(manifest.variants ?? {}, register) ? manifest.variants[register] : {};
      sources.set(key, {
        register,
        title: dataset.title.trim().replace(/\s+/g, ' '),
        documentationUrl: documentationUrl.href,
        sourceUrl: new URL(`/GraphQLSchema/${register}.graphql`, publicOrigin).href,
        endpointVersion: endpointVersions.get(register),
        queryPrefix: variant.queryPrefix,
        endpointPath: variant.endpointPath,
      });
    }
  }

  const missing = (manifest.requiredRegisters ?? []).filter(register => !sources.has(register.toLowerCase()));
  if (missing.length) throw new Error(`The Datafordeler catalogue is missing schemas for ${missing.join(', ')}.`);
  if (!sources.size) throw new Error('Datafordeler did not list any GraphQL schemas.');
  return [...sources.values()].sort((first, second) => first.register.localeCompare(second.register, 'en'));
}

function documentedVersion(html) {
  const selector = html.match(/<select\b[^>]*\bid=["']dataset-versions["'][^>]*>([\s\S]*?)<\/select>/i)?.[1];
  if (!selector) return undefined;
  const options = [...selector.matchAll(/<option\b([^>]*)>\s*(\d+\.\d+\.\d+)\s*<\/option>/gi)];
  const selected = options.find(([, attributes]) => /(?:^|\s)selected(?:\s*=|\s|$)/i.test(attributes));
  return (selected ?? options[0])?.[2];
}

async function snapshot(source, fetchFile) {
  const [document, data] = await Promise.all([
    download(fetchFile, source.documentationUrl),
    download(fetchFile, source.sourceUrl),
  ]);
  const version = documentedVersion(document.toString('utf8'));
  if (!version) throw new Error(`The ${source.register} documentation shows no selected schema version.`);
  const documentedMajor = `v${version.split('.')[0]}`;
  if (source.serviceVersion && documentedMajor !== source.serviceVersion) {
    throw new Error(`The ${source.register} documentation shows ${version}, expected ${source.serviceVersion}.`);
  }
  const { endpointVersion, endpointPath, queryPrefix, ...metadata } = source;
  const serviceVersion = endpointVersion ?? source.serviceVersion ?? documentedMajor;

  let schema;
  try {
    schema = buildSchema(data.toString('utf8'));
  } catch (error) {
    throw new Error(`The public ${source.register} download is invalid GraphQL SDL.`, { cause: error });
  }
  const errors = validateSchema(schema);
  if (errors.length) throw new Error(`The ${source.register} schema is invalid. ${errors[0].message}`);
  const queries = Object.keys(schema.getQueryType()?.getFields() ?? {});
  if (!queries.some(name => name.startsWith(queryPrefix ?? `${source.register}_`))) {
    throw new Error(`The schema is missing the expected ${source.register} queries.`);
  }

  const sha256 = createHash('sha256').update(data).digest('hex');
  const id = `${source.register.toLowerCase()}-${serviceVersion}`;
  return {
    data,
    entry: {
      ...metadata,
      id,
      documentedVersion: version,
      serviceVersion,
      endpoint: new URL(`${endpointPath ?? `/${source.register}`}/${serviceVersion}`, serviceOrigin).href,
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
  for (const source of sources) {
    if (typeof source?.register !== 'string' || !registerCode.test(source.register) ||
        (source.serviceVersion !== undefined && !majorVersion.test(source.serviceVersion)) ||
        (source.endpointVersion !== undefined && !majorVersion.test(source.endpointVersion)) ||
        (source.endpointPath !== undefined && !/^(?:\/[A-Za-z0-9_]+)+$/.test(source.endpointPath))) {
      throw new Error('Set a register code, a valid endpoint path when needed, and any version as a value such as v3.');
    }
  }

  const files = [];
  const batchSize = 5;
  for (let start = 0; start < sources.length; start += batchSize) {
    const batch = sources.slice(start, start + batchSize);
    files.push(...await Promise.all(batch.map(source => snapshot(source, fetchFile))));
  }
  const ids = files.map(file => file.entry.id);
  if (new Set(ids).size !== ids.length) throw new Error('The schema manifest contains duplicate outputs.');

  const catalog = { downloadedAt: new Date().toISOString(), schemas: files.map(file => file.entry) };
  await mkdir(dir, { recursive: true });
  await Promise.all(files.map(({ entry, data }) => writeAtomic(dir, entry.file, data)));
  // Publish the index after every referenced file is complete.
  await writeAtomic(dir, 'index.json', JSON.stringify(catalog, null, 2) + '\n');
  return catalog;
}

if (import.meta.main) {
  const manifest = JSON.parse(await readFile(new URL('../schemas/sources.json', import.meta.url), 'utf8'));
  const sources = await discoverSchemaSources(manifest);
  const catalog = await refreshSchemas(sources, new URL('../public/schemas/', import.meta.url));
  for (const schema of catalog.schemas) {
    console.log(`Validated ${schema.register} schema ${schema.documentedVersion} for endpoint ${schema.serviceVersion} · ${schema.sha256}`);
  }
  console.log(`Refreshed ${catalog.schemas.length} public GraphQL schemas from Datafordeler.`);
}
