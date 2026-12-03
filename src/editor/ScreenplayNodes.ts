import { Node, mergeAttributes } from '@tiptap/core'

function screenplayBlock(name:string,tag:string,className:string,label:string){
  return Node.create({
    name,
    priority:1000,
    group:'block',
    content:'inline*',
    defining:true,
    addAttributes(){return {kind:{default:name}}},
    parseHTML(){return [{tag:`${tag}[data-screenplay="${name}"]`,priority:1000}]},
    renderHTML({HTMLAttributes}){return [tag,mergeAttributes(HTMLAttributes,{'data-screenplay':name,'data-label':label,'class':className}),0]},
  })
}

export const SceneHeading=screenplayBlock('sceneHeading','h2','screenplay-scene-heading','场景')
export const Action=screenplayBlock('action','p','screenplay-action','动作')
export const CharacterCue=screenplayBlock('characterCue','p','screenplay-character','人物')
export const Dialogue=screenplayBlock('dialogue','p','screenplay-dialogue','对白')
export const Parenthetical=screenplayBlock('parenthetical','p','screenplay-parenthetical','括号提示')
export const Transition=screenplayBlock('transition','p','screenplay-transition','转场')

export const ScreenplayNodes=[SceneHeading,Action,CharacterCue,Dialogue,Parenthetical,Transition]
