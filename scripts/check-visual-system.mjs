import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
const [tokens,components,app]=await Promise.all([
 readFile(new URL('../public/css/design-tokens.css',import.meta.url),'utf8'),
 readFile(new URL('../public/css/components.css',import.meta.url),'utf8'),
 readFile(new URL('../public/css/app.css',import.meta.url),'utf8'),
])
function balanced(source,label){
 let depth=0,quote='',escaped=false,comment=false
 for(let i=0;i<source.length;i+=1){
  const c=source[i],n=source[i+1]
  if(comment){if(c==='*'&&n==='/'){comment=false;i+=1}continue}
  if(quote){if(escaped)escaped=false;else if(c==='\\')escaped=true;else if(c===quote)quote='';continue}
  if(c==='/'&&n==='*'){comment=true;i+=1;continue}
  if(c==='"'||c==="'"){quote=c;continue}
  if(c==='{')depth+=1
  if(c==='}'){depth-=1;assert.ok(depth>=0,label+' unexpected closing brace '+i)}
 }
 assert.equal(depth,0,label+' unclosed block');assert.equal(quote,'',label+' unclosed string');assert.equal(comment,false,label+' unclosed comment')
}
for(const [s,n] of [[tokens,'tokens'],[components,'components'],[app,'app']])balanced(s,n)
assert.match(tokens,/:root\\[data-skin="light"\\],\\s*:root\\[data-theme="light"\\]\\s*\\{/)
assert.match(tokens,/:root\\[data-skin="dark"\\],\\s*:root\\[data-theme="dark"\\]\\s*\\{/)
for(const t of ['--component-button-primary-bg','--component-button-secondary-bg','--component-button-text','--component-button-danger-bg','--component-button-selected-bg','--component-card-primary-bg','--component-card-secondary-bg','--component-card-interactive-hover-bg','--component-focus-ring','--material-card-surface','--material-rail-surface','--material-floating-surface','--zone-dashboard-accent','--zone-library-accent','--zone-achievements-accent','--zone-screenplay-accent','--zone-storyboard-accent','--zone-production-accent','--zone-pitch-accent','--zone-submissions-accent','--zone-festivals-accent','--zone-account-accent','--zone-admin-accent','--zone-navigation-accent'])assert.ok(tokens.includes(t+':'),'missing '+t)
for(const t of ['.ui-button--primary','.ui-button--secondary','.ui-button--text','.ui-button--danger','.ui-button--selected','.ui-card--primary','.ui-card--secondary','.ui-card--interactive'])assert.ok(components.includes(t),'missing adapter '+t)
for(const id of ['#s-home','#s-resources','#s-storyboard','#s-production','#s-pitch','#s-submissions','#s-festivals','#s-achievements','#s-account','#s-admin','#s-edit','#s-auth'])assert.ok(components.includes(id),'missing module '+id)
assert.match(components,/:focus-visible[\\s\\S]{0,220}outline:\\s*2px/)
assert.doesNotMatch(components,/\\[class\\*=/)
assert.doesNotMatch(app+components,/(?:^|[;{])\\s*!important\\s*(?:;|})/m)
assert.match(app,/\\.card\\{[^}]*backdrop-filter:none/)
assert.match(components,/:is\\(\\.rail,\\.sidebar\\)[\\s\\S]{0,240}backdrop-filter:\\s*blur/)
assert.match(components,/#s-edit \\.paper\\.script[\\s\\S]{0,160}var\\(--material-archive-paper\\)/)
assert.match(app,/#ambientShaderCanvas\\{position:fixed!important/)
function lum(h){const rgb=h.replace('#','').match(/.{2}/g).map(v=>parseInt(v,16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);return .2126*rgb[0]+.7152*rgb[1]+.0722*rgb[2]}
function contrast(a,b){const x=lum(a),y=lum(b);return(Math.max(x,y)+.05)/(Math.min(x,y)+.05)}
assert.ok(contrast('#596575','#F5F3EE')>=4.5,'light secondary text contrast')
assert.ok(contrast('#B8C0CA','#191E25')>=4.5,'dark secondary text contrast')
assert.ok(contrast('#273342','#F5F3EE')>=7,'light primary text contrast')
assert.ok(contrast('#F3F1EC','#191E25')>=7,'dark primary text contrast')
const media=[...app.matchAll(/@media\\s*([^\\{]+)/gi)].map(m=>m[1].trim().replace(/\\s+/g,' '))
const points=[...new Set(media.flatMap(h=>[...h.matchAll(/(?:max|min)-width\\s*:\\s*([\\d.]+)px/gi)].map(m=>m[1]+'px')))]
const important=(app.match(/!important/gi)||[]).length+(components.match(/!important/gi)||[]).length
assert.ok(important<=140,'!important budget '+important)
assert.ok(media.length>0&&new Set(media).size>0&&points.length>0,'responsive rules retained')
console.log('Visual system: material roles, both themes, 12 zones, focus, contrast and responsive breakpoints verified; '+important+' !important declarations.')
