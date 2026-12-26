package db.migration;

import java.nio.charset.StandardCharsets;
import java.util.UUID;
import org.flywaydb.core.api.migration.BaseJavaMigration;
import org.flywaydb.core.api.migration.Context;

public class V7__chat extends BaseJavaMigration {
    private UUID key(long id, String kind) {
        return UUID.nameUUIDFromBytes(("zhiyu:chat:"+id+":"+kind).getBytes(StandardCharsets.UTF_8));
    }

    @Override public void migrate(Context ctx) throws Exception {
        var db = ctx.getConnection();
        boolean pg = db.getMetaData().getDatabaseProductName().equals("PostgreSQL");
        try (var s = db.createStatement()) {
            if (pg) {
                s.execute("SET LOCAL lock_timeout='5s'");
                s.execute("LOCK TABLE zhiyu.conversation IN ACCESS EXCLUSIVE MODE");
                try (var keys=db.getMetaData().getImportedKeys(null,"zhiyu","conversation")) {
                    while(keys.next()) if ("document_id".equals(keys.getString("FKCOLUMN_NAME"))) {
                        s.execute("ALTER TABLE zhiyu.conversation DROP CONSTRAINT "+s.enquoteIdentifier(keys.getString("FK_NAME"),true));
                    }
                }
                s.execute("ALTER TABLE zhiyu.conversation ADD FOREIGN KEY(document_id) REFERENCES zhiyu.document(id) ON DELETE SET NULL");
            }
            String stamp = ",created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL, update_time timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL";
            s.execute("""
                CREATE TABLE zhiyu.chat_session(
                  id uuid PRIMARY KEY, title varchar(220) NOT NULL,
                  scope varchar(12) NOT NULL CHECK(scope IN ('ALL','TOPIC','DOC','GENERAL')),
                  topic_id integer REFERENCES zhiyu.topic(id) ON DELETE SET NULL,
                  document_id bigint REFERENCES zhiyu.document(id) ON DELETE SET NULL,
                  include_notes boolean NOT NULL DEFAULT false, archived boolean NOT NULL DEFAULT false,
                  legacy_id bigint UNIQUE
                """ + stamp + ")");
            s.execute("""
                CREATE TABLE zhiyu.chat_message(
                  id uuid PRIMARY KEY, session_id uuid NOT NULL REFERENCES zhiyu.chat_session(id),
                  seq integer NOT NULL, speaker varchar(12) NOT NULL, content text NOT NULL,
                  question_id uuid REFERENCES zhiyu.chat_message(id), request_id uuid UNIQUE,
                  status varchar(20) NOT NULL, source varchar(100) NOT NULL, model varchar(150),
                  selection text NOT NULL DEFAULT '', duration_ms bigint, tokens integer,
                  UNIQUE(session_id,seq)
                """ + stamp + ")");
            s.execute("""
                CREATE TABLE zhiyu.chat_citation(
                  id uuid PRIMARY KEY, message_id uuid NOT NULL REFERENCES zhiyu.chat_message(id),
                  ordinal integer NOT NULL, document_id bigint REFERENCES zhiyu.document(id) ON DELETE SET NULL,
                  title varchar(100) NOT NULL, kind varchar(12) NOT NULL, excerpt text NOT NULL,
                  UNIQUE(message_id,ordinal)
                """ + stamp + ")");
            s.execute("CREATE INDEX chat_recent ON zhiyu.chat_session(archived,update_time)");
            s.execute("CREATE INDEX chat_ref ON zhiyu.chat_citation(document_id)");
            if (pg) {
                s.execute("""
                    CREATE FUNCTION zhiyu.touch_chat() RETURNS trigger LANGUAGE plpgsql AS $$
                    BEGIN
                      IF NEW.update_time IS NOT DISTINCT FROM OLD.update_time THEN NEW.update_time := clock_timestamp(); END IF;
                      RETURN NEW;
                    END $$""");
                for(String name:new String[]{"session","message","citation"})
                    s.execute("CREATE TRIGGER touch_chat BEFORE UPDATE ON zhiyu.chat_"+name+
                              " FOR EACH ROW EXECUTE FUNCTION zhiyu.touch_chat()");
            }
            try(var rows=s.executeQuery("select c.*,d.title from zhiyu.conversation c left join zhiyu.document d on c.document_id=d.id order by c.id");
                var session=db.prepareStatement("insert into zhiyu.chat_session(id,title,scope,legacy_id,created_at,update_time) values(?,?,'ALL',?,?,?)");
                var msg=db.prepareStatement("insert into zhiyu.chat_message(id,session_id,seq,speaker,content,source,status,question_id,created_at,update_time) values(?,?,?,?,?,?,'DONE',?,?,?)");
                var ref=db.prepareStatement("insert into zhiyu.chat_citation(id,message_id,ordinal,document_id,title,kind,excerpt,created_at,update_time) values(?,?,1,?,?,'LEGACY','',?,?)")) {
                while(rows.next()) {
                    long id=rows.getLong("id");
                    var time=rows.getTimestamp("asked_at");
                    var sid=key(id,"session");
                    var q=key(id,"question");
                    var a=key(id,"answer");
                    session.setObject(1,sid); session.setString(2,rows.getString("question")); session.setLong(3,id);
                    session.setTimestamp(4,time); session.setTimestamp(5,time); session.executeUpdate();
                    for(int i=1;i<=2;i++) {
                        msg.setObject(1,i==1?q:a); msg.setObject(2,sid); msg.setInt(3,i);
                        msg.setString(4,i==1?"user":"assistant"); msg.setString(5,rows.getString(i==1?"question":"answer"));
                        msg.setString(6,i==1?"":rows.getString("source")); msg.setObject(7,i==1?null:q);
                        msg.setTimestamp(8,time); msg.setTimestamp(9,time); msg.executeUpdate();
                    }
                    if(rows.getString("title")!=null) {
                        ref.setObject(1,key(id,"ref")); ref.setObject(2,a); ref.setLong(3,rows.getLong("document_id"));
                        ref.setString(4,rows.getString("title")); ref.setTimestamp(5,time); ref.setTimestamp(6,time);
                        ref.executeUpdate();
                    }
                }
            }
        }
    }
}
