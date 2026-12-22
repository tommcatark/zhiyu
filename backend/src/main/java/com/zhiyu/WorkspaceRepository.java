package com.zhiyu;

import java.time.LocalDate;
import java.util.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.jdbc.support.GeneratedKeyHolder;
import org.springframework.stereotype.Repository;
import static com.zhiyu.Models.*;

@Repository
class WorkspaceRepository {
    private final JdbcTemplate db;

    WorkspaceRepository(JdbcTemplate db) {
        this.db = db;
    }

    private static final RowMapper<Document> DOCUMENT = (r, i) -> new Document(
            r.getLong("id"), r.getInt("topic_id"), r.getInt("minutes"), r.getInt("score"),
            r.getString("title"), r.getString("summary"), r.getString("body"),
            Objects.toString(r.getString("url"), ""), r.getString("advice"), r.getBoolean("saved"),
            r.getString("notes"), r.getLong("note_version"));
    private static final String TASK_QUERY = """
            select t.id,t.title,t.document_id,t.planned_on,t.minutes,t.completed_on,t.content,d.title as doc_title
            from zhiyu.task t left join zhiyu.document d on d.id=t.document_id
            """;
    private static final RowMapper<Task> TASK = (r, i) -> new Task(r.getLong("id"), r.getString("title"),
            r.getObject("document_id", Long.class), r.getObject("planned_on", LocalDate.class),
            r.getInt("minutes"), r.getObject("completed_on", LocalDate.class),
            r.getString("content"), r.getString("doc_title"));
    private static final RowMapper<Review> REVIEW = (r, i) -> new Review(r.getLong("document_id"),
            r.getString("question"), r.getObject("due_on", LocalDate.class), r.getInt("stage"),
            r.getObject("last_reviewed", LocalDate.class));

    private long insert(String sql, Object... values) {
        var keys = new GeneratedKeyHolder();
        db.update(connection -> {
            var statement = connection.prepareStatement(sql, new String[]{"id"});
            for (int i=0; i<values.length; i++) statement.setObject(i+1, values[i]);
            return statement;
        }, keys);
        return Objects.requireNonNull(keys.getKey()).longValue();
    }

    private void requireRow(int affected) {
        if (affected == 0) throw new NoSuchElementException();
    }

    List<Topic> topics() {
        return db.query("select id,name,color,icon from zhiyu.topic order by id",
                (r,i) -> new Topic(r.getInt(1),r.getString(2),r.getString(3),r.getString(4)));
    }

    // Serialize topic changes, including name uniqueness checks and document reassignment.
    void lockTopics() {
        db.queryForObject("select id from zhiyu.profile where id=1 for update", Integer.class);
    }

    Profile profile(List<Topic> topics) {
        return new Profile(db.queryForObject("select nickname from zhiyu.profile where id=1",String.class),
                topics.stream().filter(t -> t.id()!=4).map(Topic::name).toList());
    }

    void nickname(String name) {
        db.update("update zhiyu.profile set nickname=? where id=1",name);
    }

    Topic saveTopic(Integer id, String name, String color, String icon) {
        if (id == null) {
            id = db.queryForObject("select nextval('zhiyu.topic_seq')",Integer.class);
            db.update("insert into zhiyu.topic(id,name,color,icon) values (?,?,?,?)",id,name,color,icon);
        } else {
            requireRow(db.update("update zhiyu.topic set name=?,color=?,icon=? where id=?",name,color,icon,id));
        }
        return new Topic(id,name,color,icon);
    }

    void deleteTopic(int id) {
        db.update("update zhiyu.document set topic_id=4, score=35, advice=? where topic_id=?",
                "原主题已删除，可在编辑资料中重新选择学习主题。",id);
        requireRow(db.update("delete from zhiyu.topic where id=?",id));
    }

    // Match blank notes the same way in both counts and filtered pages.
    private static final String HAS_NOTES =
            "length(regexp_replace(d.notes, '^[\\s\u00A0\u1680\u2000\u2001\u2002\u2003\u2004\u2005"
            + "\u2006\u2007\u2008\u2009\u200A\u2028\u2029\u202F\u205F\u3000\uFEFF]+', '')) > 0";

    List<TopicStats> stats() {
        String sql = """
                select d.topic_id, count(*), count(case when d.saved then 1 end),
                       count(case when %s then 1 end), coalesce(sum(t.minutes),0)
                from zhiyu.document d
                left join (select document_id, sum(minutes) as minutes from zhiyu.task
                           where completed_on is not null group by document_id) t on t.document_id=d.id
                group by d.topic_id order by d.topic_id
                """.formatted(HAS_NOTES);
        return db.query(sql,(r,i)->new TopicStats(r.getInt(1),r.getLong(2),r.getLong(3),r.getLong(4),r.getLong(5)));
    }

    List<Link> references() {
        return db.query("""
                select id,title from zhiyu.document where id in
                (select document_id from zhiyu.conversation order by id desc limit 100)
                """,(r,i)->new Link(r.getLong(1),r.getString(2)));
    }

    List<Link> suggestions() {
        return db.query("""
                select id,title from zhiyu.document where body<>'' or notes<>'' order by id desc limit 3
                """,(r,i)->new Link(r.getLong(1),r.getString(2)));
    }

    DocumentPage page(int requested,int size,int cat,String scope,String sort,String query) {
        var args = new ArrayList<Object>();
        String where = " from zhiyu.document d where " + switch (scope) {
            case "all" -> "1=1";
            case "saved" -> "d.saved";
            case "notes" -> HAS_NOTES;
            case "reviews" -> "exists (select 1 from zhiyu.review r where r.document_id=d.id)";
            default -> throw new IllegalArgumentException("无效的资料范围");
        };
        if (cat>=0) {
            where += " and d.topic_id=?";
            args.add(cat);
        }
        if (!query.isEmpty()) {
            where += """
                     and lower(concat_ws(' ', d.title,d.summary,d.body,d.notes,
                         (select name from zhiyu.topic where id=d.topic_id))) like lower(?) escape '!'
                    """;
            args.add("%"+query.replace("!","!!").replace("%","!%").replace("_","!_")+"%");
        }
        long total=db.queryForObject("select count(*)"+where,Long.class,args.toArray());
        int pages=Math.max(1,Math.toIntExact((total+size-1)/size));
        int page=Math.min(requested,pages);
        String order=switch (sort) {
            case "minutes" -> "d.minutes asc, d.id desc";
            case "recommended" -> """
                    (d.score + case when d.saved then 6 else 0 end -
                     case when exists (select 1 from zhiyu.task t where t.document_id=d.id
                                        and t.completed_on is not null) then 45 else 0 end) desc, d.id desc
                    """;
            default -> "d.id desc";
        };
        String sql="select d.id,d.topic_id,d.minutes,d.score,d.title,d.summary,d.saved"+where
                +" order by "+order+" limit ? offset ?";
        args.add(size);
        args.add((long)(page-1)*size);
        var items=db.query(sql,(r,i)->new DocumentSummary(r.getLong(1),r.getInt(2),r.getInt(3),
                r.getInt(4),r.getString(5),r.getString(6),r.getBoolean(7)),args.toArray());
        return new DocumentPage(items,total,page,size,pages);
    }

    List<Document> documents() {
        return db.query("select * from zhiyu.document order by id desc",DOCUMENT);
    }

    void requireDocument(long id) {
        if (!Boolean.TRUE.equals(db.queryForObject(
                "select exists(select 1 from zhiyu.document where id=?)", Boolean.class, id)))
            throw new NoSuchElementException();
    }

    Document document(long id) {
        return db.query("select * from zhiyu.document where id=?",DOCUMENT,id)
                .stream().findFirst().orElseThrow();
    }

    Document write(Long id, Document d) {
        String key=d.title().toLowerCase(Locale.ROOT);
        String url=d.url().isBlank()?null:d.url();
        if(id==null) {
            id=insert("""
                insert into zhiyu.document(topic_id,title,title_key,url,summary,body,advice,minutes,score)
                values(?,?,?,?,?,?,?,?,?)
                """,d.cat(),d.title(),key,url,d.desc(),d.body(),d.tip(),d.min(),d.score());
        } else {
            requireRow(db.update("""
                update zhiyu.document set topic_id=?,title=?,title_key=?,url=?,summary=?,body=?,
                  advice=?,minutes=?,score=? where id=?
                """,d.cat(),d.title(),key,url,d.desc(),d.body(),d.tip(),d.min(),d.score(),id));
        }
        return document(id);
    }

    void bookmark(long id, boolean value) {
        requireRow(db.update("update zhiyu.document set saved=? where id=?",value,id));
    }

    Notes notes(long id, String value, long version) {
        int changed=db.update("""
            update zhiyu.document set notes=?,note_version=note_version+1
            where id=? and note_version=?
            """,value,id,version);
        if (changed==0) {
            document(id); // 已删除的资料应返回 404。
            throw new IllegalStateException("另一窗口已修改笔记。请先复制草稿，再刷新页面合并修改。");
        }
        return new Notes(value,version+1);
    }

    void removeDoc(long id) {
        requireRow(db.update("delete from zhiyu.document where id=?",id));
    }

    List<Task> tasks() {
        return db.query(TASK_QUERY+"order by t.planned_on,t.id",TASK);
    }

    Task savePlan(Long id, Plan p) {
        if (id==null) {
            id=insert("insert into zhiyu.task(title,document_id,planned_on,minutes,content) values(?,?,?,?,?)",
                    p.title(),p.doc(),p.date(),p.min(),Objects.toString(p.content(),""));
        } else {
            requireRow(db.update("update zhiyu.task set title=?,document_id=?,planned_on=?,minutes=?,content=coalesce(?,content) where id=?",
                    p.title(),p.doc(),p.date(),p.min(),p.content(),id));
        }
        return db.queryForObject(TASK_QUERY+"where t.id=?",TASK,id);
    }

    void complete(long id, boolean done, LocalDate today) {
        requireRow(db.update("update zhiyu.task set completed_on=case when ? then coalesce(completed_on,?) else null end where id=?",
                done,today,id));
    }

    void removeTask(long id) {
        requireRow(db.update("delete from zhiyu.task where id=?",id));
    }

    void remember(String q, Answer a) {
        db.update("insert into zhiyu.conversation(question,answer,source,document_id) values(?,?,?,?)",
                q,a.text(),a.source(),a.ref());
    }

    List<Exchange> history() {
        return db.query("select * from zhiyu.conversation order by id desc limit 100",
                (r,i)->new Exchange(r.getLong("id"),r.getString("question"),r.getString("answer"),
                        r.getObject("document_id",Long.class),r.getString("source")));
    }

    void clearHistory() {
        db.update("delete from zhiyu.conversation");
    }

    List<Review> reviews() {
        return db.query("select * from zhiyu.review order by due_on,document_id",REVIEW);
    }

    void review(long id, String question, LocalDate date) {
        db.update("insert into zhiyu.review(document_id,question,due_on) values(?,?,?)",id,question,date);
    }

    Review lockReview(long id) {
        return db.query("select * from zhiyu.review where document_id=? for update",REVIEW,id)
                .stream().findFirst().orElseThrow();
    }

    void rate(long id, LocalDate today, int stage, LocalDate next) {
        requireRow(db.update("update zhiyu.review set due_on=?,stage=?,last_reviewed=? where document_id=?",
                next,stage,today,id));
    }

    void removeReview(long id) {
        requireRow(db.update("delete from zhiyu.review where document_id=?",id));
    }
}
