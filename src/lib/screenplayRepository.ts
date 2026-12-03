import { api, type ApiScene } from './api'
import { composeScreenplayHtml, orderScenes, screenplayPlainText } from '../domain/screenplay'

export type ProjectScreenplay = {
  scenes:ApiScene[]
  html:string
  plainText:string
  wordCount:number
}

export const screenplayRepository = {
  async load(projectId:string):Promise<ProjectScreenplay>{
    const {scenes}=await api.screenplayScenes(projectId)
    const ordered=orderScenes(scenes)
    const plainText=screenplayPlainText(ordered)
    return {scenes:ordered,html:composeScreenplayHtml(ordered),plainText,wordCount:plainText.replace(/\s/g,'').length}
  },
  createScene(projectId:string,scene:{episodeId?:string|null;heading:string;sceneNumber?:string;location?:string;interiorExterior?:string;timeOfDay?:string}){
    return api.createProjectScene(projectId,scene)
  },
  reorder(projectId:string,episodeId:string|null,sceneIds:string[]){
    return api.reorderScreenplayScenes(projectId,episodeId,sceneIds)
  }
}
