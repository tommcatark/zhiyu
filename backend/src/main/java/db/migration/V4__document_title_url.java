package db.migration;

import org.flywaydb.core.api.migration.BaseJavaMigration;
import org.flywaydb.core.api.migration.Context;

import java.sql.SQLException;
import java.util.ArrayList;

/** Preserve the original missing-link rule, but allow a title or a URL to be reused separately. */
public final class V4__document_title_url extends BaseJavaMigration {
    @Override
    public void migrate(Context context) throws SQLException {
        var db = context.getConnection();
        // PostgreSQL and H2 generate different names for the two inline V1 constraints.
        var old = new ArrayList<String>();
        try (var statement = db.createStatement();
             var rows = statement.executeQuery("""
                     SELECT c.constraint_name
                     FROM information_schema.table_constraints c
                     JOIN information_schema.key_column_usage k
                       ON k.constraint_schema = c.constraint_schema AND k.constraint_name = c.constraint_name
                      AND k.table_schema = c.table_schema AND k.table_name = c.table_name
                     WHERE c.table_schema = 'zhiyu' AND c.table_name = 'document'
                       AND c.constraint_type = 'UNIQUE'
                     GROUP BY c.constraint_name
                     HAVING count(*) = 1 AND min(k.column_name) IN ('title_key', 'url')
                     """)) {
            while (rows.next()) old.add(rows.getString(1));
        }
        try (var statement = db.createStatement()) {
            boolean postgres = db.getMetaData().getDatabaseProductName().equals("PostgreSQL");
            boolean reuseIndex = false;
            if (postgres) statement.execute("SET LOCAL lock_timeout = '5s'");
            if (postgres) {
                // Older local builds already created the joint constraint and may have used topic 5.
                try (var rows = statement.executeQuery("""
                        SELECT max(id), (SELECT last_value FROM zhiyu.topic_seq),
                               (SELECT is_called FROM zhiyu.topic_seq) FROM zhiyu.topic
                        """)) {
                    rows.next();
                    long max = rows.getLong(1);
                    long next = rows.getLong(2) + (rows.getBoolean(3) ? 1 : 0);
                    if (max >= next) {
                        try (var adjust = db.createStatement()) {
                            adjust.execute("ALTER SEQUENCE zhiyu.topic_seq RESTART WITH " + (max + 1));
                        }
                    }
                }
                try (var rows = statement.executeQuery("""
                        SELECT pg_get_constraintdef(oid) FROM pg_constraint
                        WHERE conrelid='zhiyu.document'::regclass AND conname='document_title_key_url_key'
                        """)) {
                    if (rows.next()) {
                        if (!"UNIQUE NULLS NOT DISTINCT (title_key, url)".equals(rows.getString(1)) || !old.isEmpty())
                            throw new SQLException("Unexpected document uniqueness constraints");
                        return;
                    }
                }
                // Some installations have only the standalone index, not a pg_constraint row.
                if (db.getMetaData().getDatabaseMajorVersion() >= 15) {
                    try (var rows = statement.executeQuery("""
                            SELECT indisunique AND indisvalid AND indisready AND indnullsnotdistinct
                                   AND indrelid = 'zhiyu.document'::regclass AND indpred IS NULL
                                   AND indnkeyatts = 2 AND indnatts = 2
                                   AND pg_get_indexdef(indexrelid, 1, false) = 'title_key'
                                   AND pg_get_indexdef(indexrelid, 2, false) = 'url'
                            FROM pg_index WHERE indexrelid = to_regclass('zhiyu.document_title_key_url_key')
                            """)) {
                        if (rows.next()) {
                            if (!rows.getBoolean(1))
                                throw new SQLException("Incompatible index zhiyu.document_title_key_url_key");
                            reuseIndex = true;
                        }
                    }
                }
            }
            if (reuseIndex) {
                statement.execute("""
                        ALTER TABLE zhiyu.document ADD CONSTRAINT document_title_key_url_key
                        UNIQUE USING INDEX document_title_key_url_key
                        """);
            } else if (postgres && db.getMetaData().getDatabaseMajorVersion() < 15) {
                statement.execute("ALTER TABLE zhiyu.document ADD CONSTRAINT document_title_key_url_key UNIQUE (title_key, url)");
                statement.execute("CREATE UNIQUE INDEX document_without_url ON zhiyu.document (title_key) WHERE url IS NULL");
            } else {
                statement.execute("""
                        ALTER TABLE zhiyu.document ADD CONSTRAINT document_title_key_url_key
                        UNIQUE NULLS NOT DISTINCT (title_key, url)
                        """);
            }
            for (String name : old) {
                statement.execute("ALTER TABLE zhiyu.document DROP CONSTRAINT " + statement.enquoteIdentifier(name, true));
            }
        }
    }
}
