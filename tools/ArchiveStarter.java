import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.*;
import java.util.Properties;

/** Optional local upgrade for an untouched 2.0 starter workspace. Never run at application startup. */
class ArchiveStarter {
    private static void require(boolean ok) {
        if (!ok) throw new IllegalStateException("Workspace differs from the original starter. No changes committed.");
    }

    public static void main(String[] args) throws Exception {
        Properties config = new Properties();
        try (var stream = Files.newInputStream(Path.of("backend/zhiyu-local.properties"))) {
            config.load(stream);
        }
        String url = config.getProperty("spring.datasource.url");
        require(url.matches("jdbc:postgresql://(localhost|127[.]0[.]0[.]1):[0-9]+/[A-Za-z0-9_]+"));
        String fixture = Files.readString(Path.of("backend/src/test/resources/legacy-reading.json"));
        try (var c = DriverManager.getConnection(url, config.getProperty("spring.datasource.username"),
                config.getProperty("spring.datasource.password")); var s = c.createStatement()) {
            c.setAutoCommit(false);
            try {
                s.execute("SET LOCAL lock_timeout='3s'");
                s.execute("LOCK TABLE zhiyu.document, zhiyu.task, zhiyu.review_card, zhiyu.conversation, zhiyu.profile, zhiyu.topic IN SHARE ROW EXCLUSIVE MODE");
                try (var check = c.prepareStatement("""
                    SELECT (SELECT count(*) FROM zhiyu.document)=12
                       AND (SELECT count(*) FROM zhiyu.task)=3
                       AND NOT EXISTS (SELECT 1 FROM zhiyu.review_card)
                       AND NOT EXISTS (SELECT 1 FROM zhiyu.conversation)
                       AND (SELECT count(*) FROM zhiyu.document d
                         JOIN jsonb_array_elements(CAST(? AS jsonb)) WITH ORDINALITY AS f(item,n)
                           ON d.id=13-f.n AND d.title=f.item->>'title' AND d.body=f.item->>'body'
                           AND d.summary=f.item->>'desc' AND d.advice=f.item->>'tip'
                           AND d.minutes=(f.item->>'min')::integer AND d.topic_id=(f.item->>'cat')::integer
                         WHERE NOT d.saved AND d.notes='' AND d.note_version=0 AND d.url IS NULL)=12
                       AND (SELECT count(*) FROM zhiyu.task t JOIN zhiyu.document d ON d.id=t.document_id
                         WHERE (t.id,t.document_id,t.title) IN
                           ((1,7,'复习 MySQL 索引'),(2,12,'Spring AI 知识库实战'),(3,10,'滑动窗口专项练习'))
                         AND coalesce(to_jsonb(t)->>'content','')='' AND t.completed_on IS NULL AND t.minutes=d.minutes
                         AND t.planned_on=(d.created_at AT TIME ZONE 'Asia/Shanghai')::date)=3
                    """)) {
                    check.setString(1,fixture);
                    try (var result = check.executeQuery()) { require(result.next() && result.getBoolean(1)); }
                }
                s.execute("""
                    CREATE TABLE zhiyu.legacy_starter_archive AS
                    SELECT CURRENT_TIMESTAMP AS archived_at,
                      (SELECT jsonb_agg(d ORDER BY id) FROM zhiyu.document d) AS documents,
                      (SELECT jsonb_agg(t ORDER BY id) FROM zhiyu.task t) AS tasks,
                      (SELECT to_jsonb(p) FROM zhiyu.profile p WHERE id=1) AS profile
                    """);
                try (var r=s.executeQuery("""
                    SELECT jsonb_array_length(documents)=12 AND jsonb_array_length(tasks)=3
                      AND NOT EXISTS (SELECT * FROM zhiyu.document EXCEPT SELECT * FROM jsonb_populate_recordset(NULL::zhiyu.document,documents))
                      AND NOT EXISTS (SELECT * FROM zhiyu.task EXCEPT SELECT * FROM jsonb_populate_recordset(NULL::zhiyu.task,tasks))
                    FROM zhiyu.legacy_starter_archive
                    """)) { require(r.next() && r.getBoolean(1)); }
                require(s.executeUpdate("DELETE FROM zhiyu.task WHERE id BETWEEN 1 AND 3")==3);
                require(s.executeUpdate("DELETE FROM zhiyu.document WHERE id BETWEEN 1 AND 12")==12);
                s.executeUpdate("UPDATE zhiyu.profile SET nickname='学习者' WHERE id=1 AND nickname='小林'");
                if (args.length==1 && args[0].equals("--archive")) {
                    c.commit();
                    System.out.println("Archived 12 starter documents and 3 starter tasks in zhiyu.legacy_starter_archive.");
                } else {
                    c.rollback();
                    System.out.println("Dry run OK. Rollback complete.");
                }
            } catch (Exception e) {
                c.rollback();
                throw e;
            }
        }
    }
}
