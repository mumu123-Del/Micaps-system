const fs = require('node:fs');
const path = require('node:path');
const postcss = require('postcss');
const root = path.resolve('src/modules/operations');
const bundles = [['v3','.ops-v3'], ['satellite','.ops-satellite'], ['interactive','.ops-interactive'], ['cockpit','.ops-cockpit'], ['classic','.ops-interactive'], ['compact','.ops-interactive']];
let output = '/* Scoped business styles: no global workstation overrides. */\n';
for (const [name, scope] of bundles) {
  const dir = path.join(root,name,'styles');
  if (!fs.existsSync(dir)) continue;
  for (const file of fs.readdirSync(dir).filter(f=>f.endsWith('.css'))) {
    const ast = postcss.parse(fs.readFileSync(path.join(dir,file),'utf8'));
    ast.walkAtRules(rule => { if (['import','theme','custom-variant','tailwind'].includes(rule.name)) rule.remove(); });
    ast.walkRules(rule => {
      if (rule.parent?.type === 'atrule' && /keyframes$/.test(rule.parent.name)) return;
      rule.selectors = rule.selectors.map(s => {
        if (s === ':root' || s === 'body' || s === 'html' || s === '.dark') return scope;
        s = s.replace(/(^|\s)(html|body)(?=\s|[.:#]|$)/g, '$1'+scope).replace(/:root/g, scope);
        return s.startsWith(scope) ? s : scope+' '+s;
      });
    });
    output += '\n/* '+name+'/'+file+' */\n'+ast.toString();
  }
}
output += `\n.ops-business { --font-sans: system-ui, sans-serif; --font-mono: ui-monospace, monospace; }
.ops-v3 { color: var(--text-primary); background: var(--bg-page); }
.ops-business .sc-home-dev, .ops-business #developer, .ops-business .sc-footer,
.ops-business .ac-footer-wide, .ops-business .ac-footer-bottom, .ops-business .pd-footer,
.ops-business .wd-brand-row, .ops-business .sc-brand, .ops-business .ac-brand,
.ops-business .sc-chat-note, .ops-business .pd-brand { display: none !important; }
`;
fs.writeFileSync(path.join(root,'styles.css'),output);
console.log('Scoped styles generated');
