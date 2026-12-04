export type WorkflowView = 'episodes' | 'characters' | 'threads' | 'storyboard' | 'editor'

export const workflowStagesByType: Record<string, string[]> = {
  '电影': ['选题策划', '一句话故事', '故事梗概', '投稿梗概（300—500字）', '人物小传', '人物关系表', '故事大纲', '分场大纲', '文学剧本', '创作阐述'],
  '电视剧': ['选题策划', '一句话故事', '故事梗概', '全剧人物小传', '人物关系表', '全剧故事大纲', '分集梗概', '分集大纲', '分场大纲', '文学剧本', '创作阐述'],
  '网络剧': ['选题策划', '一句话故事', '故事梗概', '人物小传', '人物关系表', '全剧故事大纲', '分集梗概', '分集大纲', '分场大纲', '文学剧本'],
  '网络微短剧': ['选题策划', '项目梗概', '核心人物设定', '人物关系表', '全剧故事大纲', '集数规划', '分集梗概', '单集剧本', '跨集情节线索'],
  '纪录片': ['选题策划', '核心议题', '拍摄对象', '采访提纲', '资料与史料', '事实核查记录', '叙事大纲', '场景规划', '解说词', '拍摄脚本', '剪辑结构'],
  '短片': ['选题策划', '项目创意', '一句话故事', '故事梗概', '人物小传', '人物关系表', '故事大纲', '分场大纲', '文学剧本'],
  '动画': ['选题策划', '项目创意', '世界观设定', '角色设定', '人物关系表', '故事大纲', '分场大纲', '文学剧本', '视觉风格设定'],
  '其他视听项目': ['选题策划', '项目创意', '一句话故事', '故事梗概', '人物小传', '人物关系表', '故事大纲', '文学剧本', '创作阐述'],
  '分镜头创作': ['分镜头脚本', '视觉风格设定', '拍摄计划'],
}

export function getWorkflowStages(projectType: string): string[] {
  return workflowStagesByType[projectType] ?? workflowStagesByType['其他视听项目']
}

export function getWorkflowView(type: string): WorkflowView {
  if (type === '分镜头脚本') return 'storyboard'
  if (['文学剧本', '单集剧本', '拍摄脚本', '分集梗概', '分集大纲', '分场大纲'].includes(type)) return 'episodes'
  if (['人物小传', '全剧人物小传', '核心人物设定', '角色设定', '人物关系表'].includes(type)) return 'characters'
  if (type === '跨集情节线索') return 'threads'
  return 'editor'
}
