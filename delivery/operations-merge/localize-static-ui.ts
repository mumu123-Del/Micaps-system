import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';
const root='src/modules/operations';
const labels=new Set(JSON.parse(fs.readFileSync('delivery/operations-merge/ui-labels.json','utf8')).labels);
const directories=['cockpit/components/unified','interactive/components/windy','classic/components/anvilcast','classic/components/storm','v3/views','v3/components','satellite/components','satellite/views'];
let count=0,strings=0;
for(const directory of directories){const dir=path.join(root,directory);if(!fs.existsSync(dir))continue;
 for(const file of fs.readdirSync(dir)){if(!file.endsWith('.tsx'))continue;const name=path.join(dir,file),original=fs.readFileSync(name,'utf8');if(original.includes('import { BusinessText }'))continue;
 const source=ts.createSourceFile(name,original,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);const edits:{start:number;end:number;text:string}[]=[];
 const visit=(node:ts.Node)=>{
  if(ts.isJsxText(node)){const value=node.text.trim().replace(/\s+/g,' ');if(labels.has(value)){edits.push({start:node.pos,end:node.end,text:`<BusinessText text=${JSON.stringify(value)} />`});return;}}
  if(ts.isJsxExpression(node)&&!ts.isJsxAttribute(node.parent)&&node.expression&&ts.isConditionalExpression(node.expression)&&ts.isStringLiteral(node.expression.whenTrue)&&ts.isStringLiteral(node.expression.whenFalse)&&/[A-Za-z\u4e00-\u9fff]/.test(node.expression.whenTrue.text+node.expression.whenFalse.text)){
   edits.push({start:node.getStart(source),end:node.end,text:`<BusinessText text={${node.expression.getText(source)}} />`});return;
  }
  ts.forEachChild(node,visit);
 };visit(source);if(!edits.length)continue;
 let result=original;for(const edit of edits.sort((a,b)=>b.start-a.start))result=result.slice(0,edit.start)+edit.text+result.slice(edit.end);
 // Place imports after a possible client directive.
 const index=result.startsWith('"use client";')||result.startsWith("'use client';")?result.indexOf(';')+1:0;
 result=result.slice(0,index)+"\nimport { BusinessText } from '@/modules/operations/BusinessText';\n"+result.slice(index);
 fs.writeFileSync(name,result);count++;strings+=edits.length;
 }
}
console.log(`Localized ${strings} static JSX labels across ${count} files; runtime data not rewritten.`);
