import { readdir, readFile } from 'node:fs/promises'
import path from 'node:path'
import ts from 'typescript'

const root=path.resolve('src')
const files=[]
async function collect(dir){
  for(const entry of await readdir(dir,{withFileTypes:true})){
    const full=path.join(dir,entry.name)
    if(entry.isDirectory())await collect(full)
    else if(/\.(tsx|jsx)$/.test(entry.name))files.push(full)
  }
}
await collect(root)
const problems=[]
let buttonCount=0
for(const file of files){
  const source=await readFile(file,'utf8')
  const ast=ts.createSourceFile(file,source,ts.ScriptTarget.Latest,true,file.endsWith('.tsx')?ts.ScriptKind.TSX:ts.ScriptKind.JSX)
  function visit(node){
    if(ts.isJsxOpeningElement(node)||ts.isJsxSelfClosingElement(node)){
      if(ts.isIdentifier(node.tagName)&&node.tagName.text==='button'){
        buttonCount++
        const attrs=node.attributes.properties.filter(ts.isJsxAttribute)
        const hasAction=attrs.some(attr=>ts.isIdentifier(attr.name)&&attr.name.text==='onClick')
        const isSubmit=attrs.some(attr=>ts.isIdentifier(attr.name)&&attr.name.text==='type'&&attr.initializer&&ts.isStringLiteral(attr.initializer)&&attr.initializer.text==='submit')
        if(!hasAction&&!isSubmit){
          const position=ast.getLineAndCharacterOfPosition(node.getStart(ast))
          problems.push(path.relative(process.cwd(),file)+':'+(position.line+1)+' — button has no click handler or form-submit action')
        }
      }
    }
    ts.forEachChild(node,visit)
  }
  visit(ast)
}
if(problems.length){
  console.error('Non-functional button audit failed:\n'+problems.join('\n'))
  process.exit(1)
}
console.log('Button audit passed: '+buttonCount+' interactive buttons all have an action or submit handler.')
