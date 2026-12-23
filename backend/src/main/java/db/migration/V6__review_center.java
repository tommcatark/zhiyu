package db.migration;

import java.nio.charset.StandardCharsets;
import java.util.UUID;
import org.flywaydb.core.api.migration.BaseJavaMigration;
import org.flywaydb.core.api.migration.Context;

/** Keep the pre-V6 rows intact as an upgrade snapshot. */
public final class V6__review_center extends BaseJavaMigration {
    @Override public void migrate(Context context) throws Exception {
        var db = context.getConnection();
        boolean postgres = db.getMetaData().getDatabaseProductName().equals("PostgreSQL");
        try (var sql = db.createStatement()) {
            if (postgres) {
                sql.execute("SET LOCAL lock_timeout='5s'");
                sql.execute("LOCK TABLE zhiyu.review IN ACCESS EXCLUSIVE MODE");
            }
            sql.execute("""
                CREATE TABLE zhiyu.review_card (
                    id UUID PRIMARY KEY,
                    document_id BIGINT REFERENCES zhiyu.document(id) ON DELETE SET NULL,
                    topic_id INTEGER REFERENCES zhiyu.topic(id) ON DELETE SET NULL,
                    question VARCHAR(240) NOT NULL CHECK (length(trim(question))>0),
                    weakness TEXT NOT NULL DEFAULT '',
                    answer TEXT NOT NULL DEFAULT '',
                    excerpt TEXT NOT NULL DEFAULT '',
                    source_title VARCHAR(100) NOT NULL DEFAULT '',
                    status VARCHAR(12) NOT NULL DEFAULT 'ACTIVE' CHECK(status IN ('ACTIVE','MASTERED','ARCHIVED')),
                    stage INTEGER NOT NULL DEFAULT 0 CHECK(stage BETWEEN 0 AND 5),
                    due_on DATE NOT NULL,
                    last_reviewed DATE,
                    version BIGINT NOT NULL DEFAULT 0,
                    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
                    update_time TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
                )
                """);
            sql.execute("""
                CREATE TABLE zhiyu.review_record (
                    id UUID PRIMARY KEY,
                    card_id UUID NOT NULL REFERENCES zhiyu.review_card(id),
                    question VARCHAR(240) NOT NULL,
                    action VARCHAR(16) NOT NULL,
                    before_stage INTEGER NOT NULL, after_stage INTEGER NOT NULL,
                    before_due DATE NOT NULL, after_due DATE NOT NULL,
                    rated_on DATE,
                    occurred_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
                    update_time TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
                    UNIQUE(card_id, rated_on)
                )
                """);
            sql.execute("CREATE INDEX review_queue ON zhiyu.review_card(status,due_on,id)");
            sql.execute("CREATE INDEX review_material ON zhiyu.review_card(document_id)");
            sql.execute("CREATE INDEX review_topic ON zhiyu.review_card(topic_id)");
            sql.execute("CREATE INDEX review_history ON zhiyu.review_record(card_id,occurred_at)");
            if (postgres) {
                sql.execute("""
                    CREATE FUNCTION zhiyu.touch_review_card() RETURNS trigger LANGUAGE plpgsql AS $$
                    BEGIN
                        NEW.update_time := clock_timestamp();
                        NEW.version := OLD.version + 1;
                        RETURN NEW;
                    END;
                    $$
                    """);
                sql.execute("CREATE TRIGGER review_card_touch BEFORE UPDATE ON zhiyu.review_card FOR EACH ROW EXECUTE FUNCTION zhiyu.touch_review_card()");
            }
            try (var rows = sql.executeQuery("""
                    SELECT r.*,d.title FROM zhiyu.review r JOIN zhiyu.document d ON r.document_id=d.id
                    """);
                 var insert = db.prepareStatement("""
                    INSERT INTO zhiyu.review_card(id,document_id,question,due_on,stage,last_reviewed,source_title)
                    VALUES (?,?,?,?,?,?,?)
                    """)) {
                while (rows.next()) {
                    long doc = rows.getLong("document_id");
                    insert.setObject(1, UUID.nameUUIDFromBytes(("zhiyu:review:"+doc).getBytes(StandardCharsets.UTF_8)));
                    insert.setLong(2,doc);
                    insert.setString(3,rows.getString("question"));
                    insert.setDate(4,rows.getDate("due_on"));
                    insert.setInt(5,rows.getInt("stage"));
                    insert.setDate(6,rows.getDate("last_reviewed"));
                    insert.setString(7,rows.getString("title"));
                    insert.executeUpdate();
                }
            }
            try (var count = sql.executeQuery("SELECT (SELECT count(*) FROM zhiyu.review)=(SELECT count(*) FROM zhiyu.review_card)")) {
                if (!count.next() || !count.getBoolean(1)) throw new IllegalStateException("Review migration incomplete");
            }
            // Detach the obsolete table so deleting a document cannot erase its snapshot.
            String fk;
            try (var names = sql.executeQuery("""
                SELECT constraint_name FROM information_schema.table_constraints
                WHERE table_schema='zhiyu' AND table_name='review' AND constraint_type='FOREIGN KEY'
                """)) {
                if (!names.next()) throw new IllegalStateException("Missing review FK");
                fk = names.getString(1);
                if (names.next()) throw new IllegalStateException("Unexpected review FK");
            }
            sql.execute("ALTER TABLE zhiyu.review DROP CONSTRAINT " + sql.enquoteIdentifier(fk,true));
        }
    }
}
