/**
 * The Danish rendering of a validation message.
 *
 * Two kinds of message reach the visitor. The project's own service rules are
 * already written in Danish in `src/lib/validate.ts`. The rest come from the
 * `graphql` library in English. This module renders the shapes a visitor meets
 * in Danish and passes every other message through exactly as it arrived, so a
 * message this module has not seen is never lost or invented.
 *
 * The shapes are the ones `validate` and `parse` raise for a query built against
 * a Datafordeler schema; they were read off the library, not guessed.
 */

/** `Cannot query field "X" on type "Y".` */
const UNKNOWN_FIELD = /^Cannot query field "(.+)" on type "(.+)"\.$/;

/** `Field "X" of type "Y" must have a selection of subfields. Did you mean "Z"?` */
const MISSING_SELECTION =
  /^Field "(.+)" of type "(.+)" must have a selection of subfields\. Did you mean "(.+)"\?$/;

/** `Syntax Error: Expected Name, found Int "1".` */
const SYNTAX = /^Syntax Error: Expected Name, found (.+)\.$/;

/**
 * The Danish text for one validation message, or the message itself when this
 * module does not know how to say it.
 */
export function danishMessage(message: string): string {
  const trimmed = message.trim();

  const unknownField = UNKNOWN_FIELD.exec(trimmed);
  if (unknownField) return `Feltet "${unknownField[1]}" findes ikke på typen "${unknownField[2]}".`;

  const missing = MISSING_SELECTION.exec(trimmed);
  if (missing) {
    return `Feltet "${missing[1]}" af typen "${missing[2]}" skal have et indhold. Mente du "${missing[3]}"?`;
  }

  const syntax = SYNTAX.exec(trimmed);
  if (syntax) return `Syntaxfejl: forventede et navn, fandt ${syntax[1]}.`;

  return trimmed;
}