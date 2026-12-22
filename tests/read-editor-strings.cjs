'use strict';
// The in-page dictionary is JSON plus a repeated fallback string with either supported fixed width (3 or 7).
// Accept only its literal arguments; never execute page scripts to read the fixture.
function readEditorStrings(source) {
  const declaration = source.match(/const editorStrings=(\{[\s\S]*?\n *\});/);
  if (!declaration) throw new Error('Missing MenuFits editor strings');
  return JSON.parse(declaration[1].replace(/\.\.\.Array\((3|7)\)\.fill\(("(?:[^"\\]|\\.)*")\)/g, (_, count, literal) => Array(Number(count)).fill(JSON.stringify(JSON.parse(literal))).join(",")));
}
module.exports = readEditorStrings;
