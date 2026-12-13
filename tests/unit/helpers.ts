/**
 * Test-only helpers. Nothing here is imported by production code.
 *
 * The SDL fixture below is a small, deterministic stand-in for a Datafordeler
 * register schema. It covers the shapes the real snapshots contain:
 * a Connection root with bitemporal arguments, a Connection root without
 * `registreringstid`, a plain-list root that takes `input:`, an argument-less
 * shared root, `@filterRequirement`, `@filterBounds` and `@requiredField`.
 */
export const SMALL_SDL = `
schema {
  query: Query
  subscription: Subscription
}

directive @filterRequirement(requiresOneOfFields: [String!]! requiresOneOfArguments: [String!]!) on FIELD_DEFINITION
directive @filterBounds(MinValue: Int MaxValue: Int MinStringLength: Int MaxStringLength: Int MaxListSize: Int) on INPUT_FIELD_DEFINITION
directive @requiredField on FIELD_DEFINITION

type Query {
  DAR_Adressepunkt(
    first: Int
    after: String
    registreringstid: DafDateTime
    virkningstid: DafDateTime
    where: DAR_AdressepunktFilterInput
  ): DAR_AdressepunktConnection @filterRequirement(requiresOneOfFields: ["datafordelerRowId", "id_lokalId"] requiresOneOfArguments: ["registreringstid", "virkningstid"])
  CVR_Virksomhed(
    first: Int
    after: String
    virkningstid: DafDateTime
    where: CVR_VirksomhedFilterInput
  ): CVR_VirksomhedConnection @filterRequirement(requiresOneOfFields: ["cvrNummer"] requiresOneOfArguments: ["virkningstid"])
  CPRCustom_PrivateSectorPerson(input: PrivateSectorPersonInput): [CPRCustom_PrivateSectorPerson!]!
  DAF_RegisterImportStatus: DAF_RegisterImportStatus
}

type DAR_AdressepunktConnection {
  pageInfo: PageInfo!
  nodes: [DAR_Adressepunkt!]!
}

type DAR_Adressepunkt {
  id_lokalId: String @requiredField
  datafordelerRowId: String
  adressebetegnelse: String
  kommunekode: String
  adresse: DAR_Adresse
}

type DAR_Adresse {
  adressebetegnelse: String
  postnummer: String
}

type CVR_VirksomhedConnection {
  pageInfo: PageInfo!
  nodes: [CVR_Virksomhed!]!
}

type CVR_Virksomhed {
  cvrNummer: String
  navn: String
}

type CPRCustom_PrivateSectorPerson {
  status: String
  personnavn: CPRCustom_PrivateSectorPersonnavn @requiredField
}

type CPRCustom_PrivateSectorPersonnavn {
  midtinitial: String
}

type DAF_RegisterImportStatus {
  lastEventId: String
  lastUpdated: DafDateTime
}

type PageInfo {
  hasNextPage: Boolean!
  endCursor: String
}

input DAR_AdressepunktFilterInput {
  and: [DAR_AdressepunktFilterInput!]
  id_lokalId: DafStringOperationFilterInput
  kommunekode: DafStringOperationFilterInput
}

input CVR_VirksomhedFilterInput {
  cvrNummer: DafStringOperationFilterInput
}

input PrivateSectorPersonInput {
  pnr: String
  pnrIn: [String!] @filterBounds(MaxListSize: 100)
  alder: Int @filterBounds(MinValue: 0 MaxValue: 120)
  navn: String
}

input DafStringOperationFilterInput {
  eq: String
  in: [String!]
}

type Subscription {
  DAR_AdressepunktAdded: String
}

scalar DafDateTime
`;

export const SMALL_CATALOGUE = {
  downloadedAt: '2026-12-08T18:51:06.773Z',
  schemas: [
    {
      register: 'DAR',
      title: 'DAR GraphQL skema',
      documentationUrl: 'https://datafordeler.dk/dataoversigt/danmarks-adresseregister-dar/dar-graphql-skema/',
      sourceUrl: 'https://datafordeler.dk/GraphQLSchema/DAR.graphql',
      id: 'dar-v3',
      documentedVersion: '3.0.0',
      serviceVersion: 'v3',
      endpoint: 'https://graphql.datafordeler.dk/DAR/v3',
      file: 'dar-v3.67b913d3dcc679.graphql',
      sha256: '67b913d3dcc679a6459732d804d96bdffa9d7890aeb9ebcee1fb99e5cb7f50ad',
    },
    {
      register: 'CPRPrivateSector',
      title: 'CPRPrivateSector GraphQL skema',
      documentationUrl:
        'https://datafordeler.dk/dataoversigt/det-centrale-personregister-cpr/cprprivatesector-graphql-skema/',
      sourceUrl: 'https://datafordeler.dk/GraphQLSchema/CPRPrivateSector.graphql',
      id: 'cprprivatesector-v4',
      documentedVersion: '4.0.0',
      serviceVersion: 'v4',
      endpoint: 'https://graphql.datafordeler.dk/CPR/custom/PrivateSector/v4',
      file: 'cprprivatesector-v4.af55991e5f5f5f5f.graphql',
      sha256: 'af55991e5f5f5f5f5f5f5f5f5f5f5f5f5f5f5f5f5f5f5f5f5f5f5f5f5f5f5f5f',
    },
  ],
};

export interface FakeFetch {
  (input: string | URL | Request): Promise<Response>;
  urls: string[];
}

/**
 * A fetch stub that serves an in-memory map of path to body. `basePath` is the
 * Pages project path the code under test is expected to prefix, so the fixture
 * keys stay short. Every requested URL is recorded for assertions.
 */
export function fakeFetch(files: Record<string, string>, basePath = ''): FakeFetch {
  const urls: string[] = [];
  const impl = ((input: string | URL | Request) => {
    const href = String(input);
    urls.push(href);
    let path = new URL(href, 'http://localhost').pathname;
    if (basePath && path.startsWith(basePath)) path = path.slice(basePath.length - 1);
    if (path in files) {
      return Promise.resolve(new Response(files[path], { status: 200 }));
    }
    return Promise.resolve(new Response('{"error":"not found"}', { status: 404 }));
  }) as unknown as FakeFetch;
  impl.urls = urls;
  return impl;
}

export const INDEX_PATH = '/schemas/index.json';
export const SDL_PATH = '/schemas/dar-v3.67b913d3dcc679.graphql';
export const OTHER_SDL_PATH = '/schemas/cprprivatesector-v4.af55991e5f5f5f5f.graphql';

/** The catalogue and SDL files the fake fetch serves, keyed by URL path. */
export function fixtureFiles(
  index = JSON.stringify(SMALL_CATALOGUE, null, 2),
  sdl = SMALL_SDL,
  otherSdl = SMALL_SDL,
): Record<string, string> {
  return { [INDEX_PATH]: index, [SDL_PATH]: sdl, [OTHER_SDL_PATH]: otherSdl };
}