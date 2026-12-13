/**
 * The Danish rendering of a schema description.
 *
 * Datafordeler writes some schema descriptions in English. The builder shows
 * Danish, so this module renders the descriptions it knows how to say in Danish
 * and leaves every other description exactly as Datafordeler wrote it. Nothing
 * is invented: a description this module has not seen passes through unchanged.
 *
 * Sources for the Danish terms are the register's own field names and
 * https://datafordeler.dk/dataoversigt/
 */

/** Descriptions that are said the same way everywhere. */
const EXACT: Record<string, string> = {
  'Returns the first _n_ elements from the list.':
    'Returnerer de første _n_ elementer fra listen.',
  'Returns the elements in the list that come after the specified cursor.':
    'Returnerer elementerne efter den angivne cursor.',
  'A cursor for use in pagination.': 'En cursor til paginering.',
  'A list of edges.': 'En liste over kanter.',
  'A flattened list of the nodes.': 'En flad liste over nodeerne.',
  'Information to aid in pagination.': 'Oplyser til paginering.',
  'The item at the end of the edge.': 'Elementet på kanten.',
  'Indicates whether more edges exist following the set defined by the clients arguments.':
    'Angiver om der er flere kanter efter den mengde, der er defineret af argumenterne.',
  'Indicates whether more edges exist prior the set defined by the clients arguments.':
    'Angiver om der er flere kanter før den mengde, der er defineret af argumenterne.',
  'The WKT representation of the geometry': 'Geometrien skrevet som WKT.',
  'The coordinate reference system of the geometry.': 'Geometrif koordinatsystem.',
  'The dimensions used by the geometry.': 'Geometrif dimensioner.',
  'The OGC geometry type of the geometry.': 'Geometrif type ifølge OGC.',
  'Last Event ID of the imported register data package.':
    'Id på sidste hændelse i det importerede datapakke.',
  'Last finished register import data package\u2019s sequence number.':
    'Nummer på sidste fuldførte importdatapakke.',
  'The date and time for when this current Register Import Status row was last updated.':
    'Tidspunkt for seneste opdatering af denne importstatusrække.',
};

/** Nouns the two filtering templates carry, said in Danish by the registers. */
const NOUN: Record<string, string> = {
  'the birth date': 'fødselsdato',
  'the building number': 'bygningsnummer',
  'the house number': 'husnummer',
  'the postal code': 'postnummer',
  'the postal district': 'postdistrikt',
  'the municipality code': 'kommunekode',
  'the road code': 'vejkode',
  'the road name': 'vejnavn',
  'the road addressing name': 'vejadresseringsnavn',
  'the side door': 'sidedør',
  'the floor': 'etage',
  'the first names': 'fornavne',
  'the middle names': 'mellemnavne',
  'the last name': 'efternavn',
  'the addressing name': 'adresseringsnavn',
  'the exact name': 'det præcise navn',
  'the event': 'hændelsen',
  'the event code': 'hændelseskoden',
  'the event information': 'hændelsesoplysninger',
  'the address information': 'adresseoplysninger',
  'the name information': 'navneoplysninger',
  'the personal number': 'personnummer',
  'the status': 'status',
  'the country code': 'landekode',
  'the citizenship information': 'statsborgerskabsoplysninger',
};

/**
 * The Danish text for one schema description, or the description itself when
 * this module does not know how to say it.
 */
export function danishDescription(text: string): string {
  const trimmed = text.trim();
  const exact = EXACT[trimmed];
  if (exact !== undefined) return exact;

  const caseInsensitive = /^Case-insensitive filtering based on (.+)\.$/i.exec(trimmed);
  if (caseInsensitive) {
    const noun = knownNoun(caseInsensitive[1]);
    if (noun === null) return trimmed;
    return `Filtrering på ${noun}, uden hensyn til store og små bogstaver.`;
  }

  const filtering = /^Filtering based on (.+)\.$/i.exec(trimmed);
  if (filtering) {
    const noun = knownNoun(filtering[1]);
    if (noun === null) return trimmed;
    return `Filtrering på ${noun}.`;
  }

  const list = /^A list of (.+)$/.exec(trimmed);
  if (list) return `En liste over ${list[1]}`;

  const the = /^The (.+)\.$/.exec(trimmed);
  if (the) {
    const noun = knownNoun(the[1]);
    if (noun === null) return trimmed;
    return `Den ${noun}.`;
  }

  return trimmed;
}

/** The Danish noun for one English phrase, or null when it is not known. */
function knownNoun(phrase: string): string | null {
  const key = phrase.trim().toLowerCase();
  return Object.hasOwn(NOUN, key) ? NOUN[key] : null;
}