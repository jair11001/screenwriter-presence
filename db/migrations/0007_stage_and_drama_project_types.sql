ALTER TABLE projects DROP CONSTRAINT IF EXISTS projects_project_type_check;
ALTER TABLE projects ADD CONSTRAINT projects_project_type_check
  CHECK (project_type IN ('电影','电视剧','网络剧','网络微短剧','纪录片','短片','动画','话剧','戏曲剧本','音乐剧','广播剧','其他视听项目','分镜头创作'));
