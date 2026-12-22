'use strict';
// The in-page dictionary is JSON plus a fixed-width repeated fallback string.
// Accept only its literal arguments; never execute page scripts to read the fixture.
function readEditorStrings(source) {
  const declaration = source.match(/const editorStrings=(\{[\s\S]*?\n *\});/);
  if (!declaration) throw new Error('Missing MenuFits editor strings');
  return JSON.parse(declaration[1].replace(/\.\.\.Array\(([37])\)\.fill\(("(?:[^"\\]|\\.)*")\)/g, (_, count, literal) => Array(Number(count)).fill(JSON.stringify(JSON.parse(literal))).join(",")));
}
module.exports = readEditorStrings;
