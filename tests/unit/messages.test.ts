import { describe, expect, test } from 'vitest';
import { danishMessage } from '../../src/ui/messages';

describe('danishMessage', () => {
  test('the messages a visitor meets are said in Danish', () => {
    expect(danishMessage('Cannot query field "Ukendt_root" on type "Query".')).toBe(
      'Feltet "Ukendt_root" findes ikke på typen "Query".',
    );
    expect(
      danishMessage(
        'Field "DAR_Adresse" of type "DAR_AdresseConnection" must have a selection of subfields. Did you mean "DAR_Adresse { ... }"?',
      ),
    ).toBe(
      'Feltet "DAR_Adresse" af typen "DAR_AdresseConnection" skal have et indhold. Mente du "DAR_Adresse { ... }"?',
    );
    expect(danishMessage('Syntax Error: Expected Name, found Int "1".')).toBe(
      'Syntaxfejl: forventede et navn, fandt Int "1".',
    );
    // A value message has an untranslatable tail, so it stays as it arrived.
    expect(danishMessage('Int cannot represent non-integer value: "x".')).toBe(
      'Int cannot represent non-integer value: "x".',
    );
  });

  test('a message this module does not know passes through unchanged', () => {
    // Nothing is invented: an unfamiliar message stays as the library wrote it.
    expect(danishMessage('Some unfamiliar library message.')).toBe('Some unfamiliar library message.');
    expect(danishMessage('')).toBe('');
  });

  test('the project service rules are already Danish and stay that way', () => {
    const rule = 'Serveren kræver mindst ét af de felter datafordelerRowId eller id_lokalId.';
    expect(danishMessage(rule)).toBe(rule);
  });
});