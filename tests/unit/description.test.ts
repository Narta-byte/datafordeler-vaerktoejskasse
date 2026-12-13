import { describe, expect, test } from 'vitest';
import { danishDescription } from '../../src/ui/description';

describe('danishDescription', () => {
  test('the pagination descriptions say the same thing in Danish', () => {
    expect(danishDescription('Returns the first _n_ elements from the list.')).toBe(
      'Returnerer de første _n_ elementer fra listen.',
    );
    expect(
      danishDescription('Returns the elements in the list that come after the specified cursor.'),
    ).toBe('Returnerer elementerne efter den angivne cursor.');
    expect(danishDescription('A cursor for use in pagination.')).toBe('En cursor til paginering.');
    expect(danishDescription('A list of edges.')).toBe('En liste over kanter.');
    expect(danishDescription('A flattened list of the nodes.')).toBe('En flad liste over nodeerne.');
  });

  test('the filter templates carry the register noun across', () => {
    expect(danishDescription('Filtering based on the birth date.')).toBe('Filtrering på fødselsdato.');
    expect(
      danishDescription('Case-insensitive filtering based on the last name.'),
    ).toBe('Filtrering på efternavn, uden hensyn til store og små bogstaver.');
    expect(danishDescription('A list of personal numbers.')).toBe('En liste over personal numbers.');
  });

  test('a description this module does not know passes through unchanged', () => {
    // Nothing is invented: an unknown phrase stays as Datafordeler wrote it.
    expect(danishDescription('Filtering based on the widget colour.')).toBe(
      'Filtering based on the widget colour.',
    );
    expect(danishDescription('The widget colour.')).toBe('The widget colour.');
    expect(danishDescription('Some Danish beskrivelse fra skemaet.')).toBe(
      'Some Danish beskrivelse fra skemaet.',
    );
    expect(danishDescription('')).toBe('');
  });

  test('the Danish the registers already use is kept, not rewritten', () => {
    expect(danishDescription('  Beskyttelser  ')).toBe('Beskyttelser');
    expect(danishDescription('Kontaktadresser')).toBe('Kontaktadresser');
  });
});