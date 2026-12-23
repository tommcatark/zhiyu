import java.sql.*;
import java.nio.charset.StandardCharsets;

// Compare the browser's API snapshot with the underlying PostgreSQL rows independently.
class VerifyWorkspace {
    public static void main(String[] args) throws Exception {
        String url = System.getenv("TEST_JDBC_URL");
        if (url == null || !url.matches("jdbc:postgresql://127[.]0[.]0[.]1:[0-9]+/[A-Za-z0-9_]+"))
            throw new IllegalArgumentException("Local test database required");
        String snapshot = new String(System.in.readAllBytes(), StandardCharsets.UTF_8);
        String sql = """
            WITH payload AS (SELECT CAST(? AS jsonb) AS j)
            SELECT
              j->'profile'->>'name' = (SELECT nickname FROM zhiyu.profile WHERE id=1)
              AND j->'profile'->'topics' = (SELECT coalesce(jsonb_agg(name ORDER BY id),'[]'::jsonb) FROM zhiyu.topic WHERE id<>4)
              AND j->'topics' = (SELECT jsonb_agg(jsonb_build_object('id',id,'name',name,'color',color,'icon',icon) ORDER BY id) FROM zhiyu.topic)
              AND j->'docs' = COALESCE((SELECT jsonb_agg(jsonb_build_object(
                'id',id,'title',title,'url',coalesce(url,''),'cat',topic_id,'min',minutes,'desc',summary,
                'body',body,'notes',notes,'noteVersion',note_version,'saved',saved,'tip',advice,'score',score)
                ORDER BY id DESC) FROM zhiyu.document),'[]'::jsonb)
              AND j->'tasks' = COALESCE((SELECT jsonb_agg(jsonb_build_object('id',id,'title',title,
                'content',content,'docTitle',(select title from zhiyu.document where id=task.document_id),
                'doc',document_id,'min',minutes,'date',planned_on,'completedOn',completed_on)
                ORDER BY planned_on,id) FROM zhiyu.task),'[]'::jsonb)
              AND j->'reviews' = COALESCE((SELECT jsonb_agg(jsonb_build_object('id',id,'status',status,'doc',document_id,
                'question',question,'due',due_on,'stage',stage,'lastReviewed',last_reviewed)
                ORDER BY due_on,id) FROM zhiyu.review_card WHERE status<>'ARCHIVED'),'[]'::jsonb)
              AND j->'history' = COALESCE((SELECT jsonb_agg(jsonb_build_object('id',id,'ref',document_id,
                'question',question,'text',answer,'source',source) ORDER BY id DESC)
                FROM (SELECT * FROM zhiyu.conversation ORDER BY id DESC LIMIT 100) h),'[]'::jsonb)
            FROM payload
            """;
        try (var c=DriverManager.getConnection(url+"?sslResponseTimeout=60000",System.getenv("TEST_DB_USER"),System.getenv("TEST_DB_PASSWORD"))) {
            c.setReadOnly(true);
            try (var stmt=c.prepareStatement(sql)) {
                stmt.setString(1,snapshot);
                try (var r=stmt.executeQuery()) {
                    if (!r.next() || !r.getBoolean(1)) throw new AssertionError("API and database differ");
                }
            }
        }
    }
}
