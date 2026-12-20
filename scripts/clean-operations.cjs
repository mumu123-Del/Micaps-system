const ts = require('typescript');
const fs = require('node:fs');
const path = require('node:path');
const base = path.resolve('src/modules/operations');
const removedClasses = new Set(['sc-home-dev','sc-footer','ac-footer-wide','ac-footer-bottom','pd-footer','wd-brand-row','sc-brand','ac-brand','pd-brand','sc-chat-note']);
function files(dir) { return fs.readdirSync(dir,{withFileTypes:true}).flatMap(e=>e.isDirectory()?files(path.join(dir,e.name)):[path.join(dir,e.name)]); }
let count=0;
for (const file of files(base).filter(p=>p.endsWith('.tsx'))) {
  const source=fs.readFileSync(file,'utf8');
  const ast=ts.createSourceFile(file,source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
  const edits=[];
  function visit(node) {
    if (ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier) && node.moduleSpecifier.text.endsWith('.css') && !node.moduleSpecifier.text.includes('leaflet')) {
      edits.push([node.getStart(ast),node.end,'']);return;
    }
    if (ts.isJsxElement(node)) {
      const attrs=node.openingElement.attributes.properties;
      const remove=attrs.some(a => ts.isJsxAttribute(a) && a.initializer && ts.isStringLiteral(a.initializer) && ((a.name.text==='id' && a.initializer.text==='developer') || (a.name.text==='className' && a.initializer.text.split(/\s+/).some(c=>removedClasses.has(c)))));
      if(remove){edits.push([node.getStart(ast),node.end,'<></>']);return;}
    }
    ts.forEachChild(node,visit);
  }
  visit(ast);
  let text=source;
  for(const [start,end,replacement] of edits.sort((a,b)=>b[0]-a[0])) text=text.slice(0,start)+replacement+text.slice(end);
  if(text!==source){fs.writeFileSync(file,text);count++;}
}
console.log('Removed standalone shells/credits and unscoped styles from',count,'files');
