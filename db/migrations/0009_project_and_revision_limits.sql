ALTER TABLE users ALTER COLUMN project_limit SET DEFAULT 6;
UPDATE users SET project_limit = LEAST(project_limit, 6);
ALTER TABLE users DROP CONSTRAINT IF EXISTS users_project_limit_check;
ALTER TABLE users ADD CONSTRAINT users_project_limit_check CHECK (project_limit BETWEEN 1 AND 6);

ALTER TABLE projects DROP CONSTRAINT IF EXISTS projects_project_type_check;
ALTER TABLE projects ADD CONSTRAINT projects_project_type_check
  CHECK (project_type IN ('电影','电视剧','网络剧','网络微短剧','纪录片','短片','动画','综艺','Vlog','广告短片','话剧','戏曲剧本','音乐剧','广播剧','其他视听项目','分镜头创作','分镜头项目'));

DELETE FROM document_revisions
WHERE id IN (
  SELECT id FROM (
    SELECT id, row_number() OVER (PARTITION BY project_id ORDER BY created_at DESC, revision_number DESC) AS version_rank
    FROM document_revisions
  ) ranked
  WHERE version_rank > 2
);
