package db.migration;

import java.sql.Statement;
import org.flywaydb.core.api.migration.BaseJavaMigration;
import org.flywaydb.core.api.migration.Context;

/** Keep existing IDs, including the fixed fallback topic (4). */
public class V3__custom_topics extends BaseJavaMigration {
    @Override
    public void migrate(Context context) throws Exception {
        try (Statement sql = context.getConnection().createStatement()) {
            // V1 used an unnamed ID check. PostgreSQL and H2 assign different names.
            String check;
            try (var rows = sql.executeQuery("""
                    SELECT constraint_name FROM information_schema.table_constraints
                    WHERE table_schema='zhiyu' AND table_name='topic' AND constraint_type='CHECK'
                    AND constraint_name NOT LIKE '%not_null'
                    """)) {
                if (!rows.next()) throw new IllegalStateException("Missing V1 topic constraint");
                check = rows.getString(1);
                if (rows.next() || !check.matches("[a-zA-Z0-9_]+"))
                    throw new IllegalStateException("Unexpected V1 topic constraints");
            }
            sql.execute("ALTER TABLE zhiyu.topic DROP CONSTRAINT \"" + check + "\"");
            sql.execute("ALTER TABLE zhiyu.topic ALTER COLUMN id TYPE INTEGER");
            sql.execute("ALTER TABLE zhiyu.document ALTER COLUMN topic_id TYPE INTEGER");
            sql.execute("CREATE SEQUENCE zhiyu.topic_seq START WITH 5");
            sql.execute("ALTER TABLE zhiyu.topic ADD COLUMN color VARCHAR(7) NOT NULL DEFAULT '#EC739C'");
            sql.execute("ALTER TABLE zhiyu.topic ADD COLUMN icon VARCHAR(20) NOT NULL DEFAULT 'folder'");
            String[] colors = {"#865EF5", "#E18A36", "#18AC94", "#4D8FF0"};
            String[] icons = {"brain", "coffee", "code", "layers"};
            try (var stmt = context.getConnection().prepareStatement(
                    "UPDATE zhiyu.topic SET color=?,icon=? WHERE id=?")) {
                for (int i=0; i<colors.length; i++) {
                    stmt.setString(1, colors[i]);
                    stmt.setString(2, icons[i]);
                    stmt.setInt(3, i);
                    stmt.executeUpdate();
                }
            }
        }
    }
}
