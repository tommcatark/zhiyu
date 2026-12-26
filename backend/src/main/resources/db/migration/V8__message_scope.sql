-- Historical identifiers are snapshots, independent of later deletions or renames.
ALTER TABLE zhiyu.chat_message ADD COLUMN scope VARCHAR(12);
ALTER TABLE zhiyu.chat_message ADD COLUMN document_id BIGINT;
ALTER TABLE zhiyu.chat_message ADD COLUMN topic_id INTEGER;
ALTER TABLE zhiyu.chat_message ADD COLUMN include_notes BOOLEAN;
ALTER TABLE zhiyu.chat_message ADD COLUMN scope_title VARCHAR(220);

UPDATE zhiyu.chat_message m SET (scope,document_id,topic_id,include_notes,scope_title) = (
    SELECT s.scope,s.document_id,s.topic_id,s.include_notes,COALESCE(d.title,t.name)
    FROM zhiyu.chat_session s
    LEFT JOIN zhiyu.document d ON d.id=s.document_id
    LEFT JOIN zhiyu.topic t ON t.id=s.topic_id
    WHERE s.id=m.session_id
);

ALTER TABLE zhiyu.chat_message ALTER COLUMN scope SET NOT NULL;
ALTER TABLE zhiyu.chat_message ALTER COLUMN include_notes SET NOT NULL;
ALTER TABLE zhiyu.chat_message ADD CONSTRAINT message_scope_valid CHECK (
    (scope='GENERAL' AND NOT include_notes AND document_id IS NULL AND topic_id IS NULL)
 OR (scope='ALL' AND document_id IS NULL AND topic_id IS NULL)
 OR (scope='DOC' AND topic_id IS NULL)
 OR (scope='TOPIC' AND document_id IS NULL)
);
