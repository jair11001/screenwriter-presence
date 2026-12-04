/** Supported project formats for the mainland China screenplay workflow. */
export const projectTypes = [
  '电影',
  '电视剧',
  '网络剧',
  '网络微短剧',
  '纪录片',
  '短片',
  '动画',
  '其他视听项目',
  '分镜头创作',
] as const

export type ProjectType = (typeof projectTypes)[number]
