package com.zhiyu.chat;

import java.util.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;

@Repository
class ChatRepository {
    record Setup(String title,String scope,Long doc,Integer topic,Boolean notes) {}
    record Change(String title,Boolean archived) {}
    record Range(String scope,Long doc,Integer topic,Boolean notes) {
        static Range from(Map<String,Object> row) {
            return new Range((String)row.get("scope"),(Long)row.get("document_id"),
                    (Integer)row.get("topic_id"),(Boolean)row.get("include_notes"));
        }
        Range validated() {
            if(scope==null || !Set.of("DOC","TOPIC","ALL","GENERAL").contains(scope) ||
               ("DOC".equals(scope)!=(doc!=null)) || ("TOPIC".equals(scope)!=(topic!=null)))
                throw new IllegalArgumentException("请重新选择有效的问答范围");
            return new Range(scope,doc,topic,Boolean.TRUE.equals(notes) && !"GENERAL".equals(scope));
        }
    }
    record Prompt(UUID requestId,String text,String selection,UUID retry,Range range) {}
    record Turn(UUID id,UUID session,Prompt prompt,Map<String,Object> settings,List<Map<String,String>> context) {}
    private final JdbcTemplate db;
    ChatRepository(JdbcTemplate db){this.db=db;}

    private String title(String s) {
        if(s==null || s.isBlank() || s.length()>220) throw new IllegalArgumentException("会话标题需为 1 至 220 字");
        return s.strip();
    }

    UUID create(Setup in) {
        var range=new Range(in.scope(),in.doc(),in.topic(),in.notes()).validated();
        UUID id=UUID.randomUUID();
        db.update("insert into zhiyu.chat_session(id,title,scope,topic_id,document_id,include_notes) values(?,?,?,?,?,?)",
            id,title(in.title()),in.scope(),in.topic(),in.doc(),range.notes());
        return id;
    }

    void change(UUID id,Change patch) {
        if(db.update("update zhiyu.chat_session set title=coalesce(?,title), archived=coalesce(?,archived),update_time=current_timestamp where id=?",
                patch.title()==null?null:title(patch.title()),patch.archived(),id)==0) throw new NoSuchElementException();
    }

    List<Map<String,Object>> sessions() {
        return db.queryForList("""
            select s.*,d.title as doc_title,t.name as topic_name from zhiyu.chat_session s
            left join zhiyu.document d on d.id=s.document_id left join zhiyu.topic t on t.id=s.topic_id
            order by s.update_time desc,s.id
            """);
    }

    List<Map<String,Object>> messages(UUID id,int before) {
        var rows=db.queryForList("select * from zhiyu.chat_message where session_id=? and seq<? order by seq desc limit 40",id,before);
        Collections.reverse(rows);
        if(!rows.isEmpty()) {
            var refs=db.queryForList("""
                select c.* from zhiyu.chat_citation c join zhiyu.chat_message m on m.id=c.message_id
                where m.session_id=? and m.seq>=? and m.seq<? order by c.ordinal
                """,id,rows.get(0).get("seq"),before);
            rows.forEach(m->m.put("refs",refs.stream().filter(r->r.get("message_id").equals(m.get("id"))).toList()));
        }
        return rows;
    }

    @Transactional(readOnly=true,isolation=org.springframework.transaction.annotation.Isolation.REPEATABLE_READ)
    public Map<String,Object> export() {
        return Map.of("sessions",sessions(),"messages",db.queryForList("select * from zhiyu.chat_message order by session_id,seq"),
            "citations",db.queryForList("select * from zhiyu.chat_citation order by message_id,ordinal"));
    }

    @Transactional
    public Turn begin(UUID sid,Prompt in) {
        if(in.requestId()==null) throw new IllegalArgumentException("需要请求编号");
        var s=db.queryForList("select * from zhiyu.chat_session where id=? for update",sid)
            .stream().findFirst().orElseThrow();
        if(Boolean.TRUE.equals(s.get("archived"))) throw new IllegalStateException("请先恢复会话");
        var range=(in.range()==null ? Range.from(s) : in.range()).validated();
        if(!db.queryForList("select id from zhiyu.chat_message where request_id=?",in.requestId()).isEmpty())
            throw new IllegalStateException("该请求已提交，请刷新会话");
        var last=db.queryForList("select seq,status from zhiyu.chat_message where session_id=? order by seq desc limit 1",sid);
        if(!last.isEmpty() && last.get(0).get("status").equals("RUNNING")) throw new IllegalStateException("请等待本轮回答完成");
        int seq=last.isEmpty()?1:((int)last.get(0).get("seq"))+1;
        String text=Objects.toString(in.text(),"").strip(),selection=Objects.toString(in.selection(),"").strip();
        UUID q=in.retry();
        if(q!=null) {
            var old=db.queryForList("select * from zhiyu.chat_message where session_id=? and id=? and speaker='user'",sid,q)
                .stream().findFirst().orElseThrow();
            text=(String)old.get("content");
            // Retry uses the currently selected mode. Never carry a quote across documents.
            selection=range.doc()!=null && range.doc().equals(old.get("document_id")) ? (String)old.get("selection") : "";
        }
        if(text.isEmpty() || text.length()>4000 || selection.length()>3000 ||
           (!selection.isBlank() && !"DOC".equals(range.scope()))) throw new IllegalArgumentException("问题限 4000 字，正文选段限 3000 字");
        String name=switch(range.scope()) {
            case "DOC" -> db.queryForList("select title from zhiyu.document where id=?",String.class,range.doc())
                    .stream().findFirst().orElseThrow();
            case "TOPIC" -> db.queryForList("select name from zhiyu.topic where id=?",String.class,range.topic())
                    .stream().findFirst().orElseThrow();
            default -> null;
        };
        var context=history(sid,range,q);
        // The session stores only the default for the next request.
        db.update("update zhiyu.chat_session set scope=?,document_id=?,topic_id=?,include_notes=?,update_time=current_timestamp where id=?",
                range.scope(),range.doc(),range.topic(),range.notes(),sid);
        s.put("scope",range.scope());
        s.put("document_id",range.doc());
        s.put("topic_id",range.topic());
        s.put("include_notes",range.notes());
        if(q==null) {
            q=UUID.randomUUID();
            db.update("""
                insert into zhiyu.chat_message(id,session_id,seq,speaker,content,status,source,selection,
                    scope,document_id,topic_id,include_notes,scope_title)
                values(?,?,?,'user',?,'DONE','',?,?,?,?,?,?)
                """,q,sid,seq++,text,selection,range.scope(),range.doc(),range.topic(),range.notes(),name);
        }
        var id=UUID.randomUUID();
        db.update("""
            insert into zhiyu.chat_message(id,session_id,seq,speaker,content,question_id,request_id,status,source,
                scope,document_id,topic_id,include_notes,scope_title)
            values(?,?,?,'assistant','',?,?,'RUNNING','',?,?,?,?,?)
            """,id,sid,seq,q,in.requestId(),range.scope(),range.doc(),range.topic(),range.notes(),name);
        return new Turn(id,sid,new Prompt(in.requestId(),text,selection,in.retry(),range),s,context);
    }

    // A switch is a hard boundary, even if the intervening answer failed or was stopped.
    private List<Map<String,String>> history(UUID sid,Range range,UUID retry) {
        var rows=db.queryForList("""
            select a.scope,a.document_id,a.topic_id,a.include_notes,a.status,a.question_id,
                   q.content as question,a.content as answer
            from zhiyu.chat_message a join zhiyu.chat_message q on a.question_id=q.id and q.session_id=a.session_id
            where a.session_id=? order by a.seq desc limit 4
            """,sid);
        var context=new LinkedList<Map<String,String>>();
        var seen=new HashSet<UUID>();
        if(retry!=null) seen.add(retry);
        for(var pair:rows) {
            if(!range.equals(Range.from(pair))) break;
            if(!seen.add((UUID)pair.get("question_id")) || !"DONE".equals(pair.get("status"))) continue;
            context.addFirst(Map.of("role","assistant","content",clip((String)pair.get("answer"),1800)));
            context.addFirst(Map.of("role","user","content",clip((String)pair.get("question"),1000)));
        }
        return context;
    }

    private String clip(String text,int n) {return text.substring(0,Math.min(n,text.length()));}

    @Transactional
    public void finish(Turn turn,String content,String status,String source,String model,int tokens,long ms,List<Retriever.Hit> hits) {
        if(db.update("""
            update zhiyu.chat_message set content=?,status=?,source=?,model=?,tokens=?,duration_ms=?,update_time=current_timestamp
            where id=? and status='RUNNING'
            """,content,status,source,model,tokens,ms,turn.id())==0) return;
        int n=0;
        for(var h:hits) db.update("""
            insert into zhiyu.chat_citation(id,message_id,ordinal,document_id,title,kind,excerpt)
            values(?,?,?,(select id from zhiyu.document where id=?),?,?,?)
            """,UUID.randomUUID(),turn.id(),++n,h.doc(),h.title(),h.kind(),h.excerpt());
        db.update("update zhiyu.chat_session set update_time=current_timestamp where id=?",turn.session());
    }

    void recover() {
        db.update("update zhiyu.chat_message set status='INTERRUPTED',source='服务中断' where status='RUNNING' and created_at<?",
            java.sql.Timestamp.from(java.time.Instant.now().minusSeconds(180)));
    }
}
