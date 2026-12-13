/**
 * Who may call each Datafordeler GraphQL service.
 *
 * The catalogue does not record the access level, and the maintainer chose not to
 * add it to the refresh workflow, so the level is committed here. Every value
 * cites the official page it comes from. A register that is missing from this
 * table fails `tests/unit/access.test.ts`, so a new snapshot cannot slip through
 * without an access decision.
 *
 * Sources:
 * - the access-restricted table and the "Ikke-adgangsbegrænset data" row:
 *   https://confluence.kds.dk/spaces/DML/pages/187105434/GraphQL+p%C3%A5+Datafordeleren
 * - Ejerfortegnelsen and SVR both state "Du kan ikke få adgang med API key":
 *   https://datafordeler.dk/dataoversigt/ejerfortegnelsen-ejf/ejerfortegnelsen-graphql-skema/
 *   https://datafordeler.dk/dataoversigt/skatteforvaltningens-virksomhedsregister-svr/svr-fortrolig-graphql-skema/
 * - CPR requires a request from CPR-kontoret:
 *   https://datafordeler.dk/dataoversigt/det-centrale-personregister-cpr/cprprivatesector-graphql-skema/
 */

export type AccessLevel = 'apiKey' | 'request' | 'authority';

export interface AccessInfo {
  level: AccessLevel;
  /** The Danish label the register picker shows. */
  label: string;
  /** The official page that states the level. */
  source: string;
  /** Why the key field is hidden. Set for `request` and `authority` only. */
  reason?: string;
  /** Where a visitor asks for access. Set for `request` and `authority` only. */
  requestUrl?: string;
}

const GRAPHQL_PAGE =
  'https://confluence.kds.dk/spaces/DML/pages/187105434/GraphQL+p%C3%A5+Datafordeleren';
const EJF_PAGE = 'https://datafordeler.dk/dataoversigt/ejerfortegnelsen-ejf/ejerfortegnelsen-graphql-skema/';
const SVR_PAGE =
  'https://datafordeler.dk/dataoversigt/skatteforvaltningens-virksomhedsregister-svr/svr-fortrolig-graphql-skema/';
const CPR_PAGE =
  'https://datafordeler.dk/dataoversigt/det-centrale-personregister-cpr/cprprivatesector-graphql-skema/';
const CPR_REQUEST = 'https://datafordeler.dk/vejledning/brugeradgang/anmodning-om-adgang/det-centrale-personregister-cpr/';

const openWithKey = (source: string = GRAPHQL_PAGE): AccessInfo => ({
  level: 'apiKey',
  label: 'API-key eller OAuth',
  source,
});

/** Access by register code, not by schema id, so a new version keeps its level. */
export const ACCESS_BY_REGISTER: Record<string, AccessInfo> = {
  BBR: openWithKey(),
  CPRPrivateSector: {
    level: 'request',
    label: 'Kræver anmodning og IP',
    source: CPR_PAGE,
    reason:
      'CPRPrivateSector kræver en anmodning til CPR-kontoret og adgang fra en godkendt IP-adresse. Et API-key er ikke nok.',
    requestUrl: CPR_REQUEST,
  },
  CPRPublicSector: {
    level: 'authority',
    label: 'Offentlig myndighed',
    source: CPR_PAGE,
    reason: 'CPRPublicSector er kun åbnet for offentlige myndigheder med godkendt adgang.',
    requestUrl: CPR_REQUEST,
  },
  CVR: openWithKey(),
  DAGI: openWithKey(),
  DAR: openWithKey(),
  DHMHoejdekurver: openWithKey(),
  DHMOprindelse: openWithKey(),
  DS: openWithKey(),
  EBR: openWithKey(),
  EJF: {
    level: 'request',
    label: 'Kræver anmodning og IP',
    source: EJF_PAGE,
    reason:
      'Data fra Ejerfortegnelsen er fortrolige. Du kan ikke få adgang med API key, men skal anmode om adgang og bruge en godkendt IP-adresse.',
    requestUrl: 'https://datafordeler.dk/vejledning/brugeradgang/anmodning-om-adgang/ejerfortegnelsen-ejf/',
  },
  FIKSPUNKT: openWithKey(),
  GEODKV: openWithKey(),
  HISTKORT: openWithKey(),
  MAT: openWithKey(),
  SVR: {
    level: 'request',
    label: 'Kræver anmodning og IP',
    source: SVR_PAGE,
    reason:
      'Data fra SVR er fortrolige. Du kan ikke få adgang med API key, men skal anmode om adgang og bruge en godkendt IP-adresse.',
    requestUrl:
      'https://datafordeler.dk/vejledning/brugeradgang/anmodning-om-adgang/skatteforvaltningens-virksomhedsregister-svr/',
  },
  VUR: openWithKey(),
};

/** The access level of one register, or nothing when the table does not know it. */
export function accessFor(register: string): AccessInfo | undefined {
  if (!register) return undefined;
  return Object.hasOwn(ACCESS_BY_REGISTER, register) ? ACCESS_BY_REGISTER[register] : undefined;
}