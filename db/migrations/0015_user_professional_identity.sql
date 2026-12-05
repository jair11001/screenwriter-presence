alter table users add column if not exists professional_identity varchar(24) check (professional_identity in ('在职编剧','老师','学生'));
