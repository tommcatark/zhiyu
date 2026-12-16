-- 跨标签页编辑时防止旧笔记覆盖新内容。
ALTER TABLE zhiyu.document ADD COLUMN note_version BIGINT NOT NULL DEFAULT 0;
ALTER TABLE zhiyu.document ADD CONSTRAINT note_version_positive CHECK (note_version >= 0);
ALTER TABLE zhiyu.document ADD CONSTRAINT document_title_required CHECK (CHAR_LENGTH(TRIM(title)) > 0);
ALTER TABLE zhiyu.task ADD CONSTRAINT task_title_required CHECK (CHAR_LENGTH(TRIM(title)) > 0);
ALTER TABLE zhiyu.review ADD CONSTRAINT review_question_required CHECK (CHAR_LENGTH(TRIM(question)) > 0);
CREATE INDEX task_completed ON zhiyu.task(completed_on);

-- 仅补齐首次使用所需的工作区设置。已修改的昵称和主题保持原样。
INSERT INTO zhiyu.profile(id, nickname)
SELECT 1, '学习者' WHERE NOT EXISTS (SELECT 1 FROM zhiyu.profile WHERE id = 1);
INSERT INTO zhiyu.topic(id, name)
SELECT defaults.id, defaults.name
FROM (VALUES (0, 'AI 应用'), (1, 'Java 后端'), (2, '算法刷题'), (3, '系统设计'), (4, '其他资料')) AS defaults(id,name)
WHERE NOT EXISTS (SELECT 1 FROM zhiyu.topic t WHERE t.id = defaults.id);
