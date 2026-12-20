// Extract static interface labels only; never include runtime reports, locations, account data or credentials.
import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';
import { WINDY_LAYERS, LAYER_GROUPS } from '../../src/modules/operations/interactive/components/windy/windyConfig';
const labels=new Set(['All Weather Layers','Click to activate · ★ to pin on the right rail','All','Close','Search layers','3D Globe','2D Map','Split','Local','Units & Display','Wind','Temp','Pressure','Rain','Altitude','Surface','Grid','Particles','Heatmap','Isobars','Grid values','Airports','Storms','Fires','Quakes','Spots','Reset pins','Loading','No data','Refresh','Cloud cover','Radar monitoring','Resolution','Model','Region','Hazard','Day','Reports','Run','Forecast','Overview']);
const aliases:Record<string,string>={};
for(const d of [...WINDY_LAYERS,...LAYER_GROUPS]){labels.add(d.label);aliases[d.labelCn]=d.label;}
const roots=['cockpit/components/unified','interactive/components/windy','classic/components/anvilcast','classic/components/storm','v3/views','v3/components','satellite/components','satellite/views'];
for(const root of roots){const dir='src/modules/operations/'+root;if(!fs.existsSync(dir))continue;for(const name of fs.readdirSync(dir)){if(!name.endsWith('.tsx'))continue;const text=fs.readFileSync(path.join(dir,name),'utf8');const source=ts.createSourceFile(name,text,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
 const add=(value:string)=>{const x=value.trim().replace(/\s+/g,' ');if(x.length>1&&x.length<=90&&/[a-zA-Z\u4e00-\u9fff]/.test(x)&&!/https?:|@|\.(?:com|org)|^\//.test(x)&&!/^\d+$/.test(x))labels.add(x);};
 const visit=(node:ts.Node)=>{if(ts.isJsxText(node))add(node.text);if(ts.isJsxAttribute(node)&&['title','placeholder','aria-label'].includes(node.name.getText(source))&&node.initializer&&ts.isStringLiteral(node.initializer))add(node.initializer.text);if(ts.isPropertyAssignment(node)&&['label','title','name'].includes(node.name.getText(source))&&ts.isStringLiteral(node.initializer))add(node.initializer.text);if(ts.isConditionalExpression(node)){if(ts.isStringLiteral(node.whenTrue))add(node.whenTrue.text);if(ts.isStringLiteral(node.whenFalse))add(node.whenFalse.text);}ts.forEachChild(node,visit);};visit(source);
}}
fs.writeFileSync('delivery/operations-merge/ui-labels.json',JSON.stringify({labels:[...labels],aliases},null,2));console.log('static UI strings',labels.size);
