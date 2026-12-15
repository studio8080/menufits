const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8').replaceAll('\r\n','\n');
test('rich-text ingestion parses in inert template content and rebuilds instead of moving input nodes',()=>{
 const piece=html.slice(html.indexOf('function parseMenuRichText('),html.indexOf('function ed(path,'));
 assert.ok(piece.includes("document.createElement('template')"));
 assert.match(piece,/parseMenuRichText\(html\)\.content\.textContent/);
 assert.match(piece,/copy\(input\.content,output\.content\)/);
 assert.doesNotMatch(piece,/createElement\('div'\)|cloneNode|adoptNode|importNode/);
 assert.match(piece,/createTextNode\(node\.data\)/);
 assert.match(piece,/node\.namespaceURI!==htmlNs/);
 assert.match(piece,/CSS\.supports\('color'/);
 new vm.Script(piece);
});
