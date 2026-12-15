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
            r.getString("notes"));
    private static final RowMapper<Task> TASK = (r, i) -> new Task(r.getLong("id"), r.getString("title"),
            r.getObject("document_id", Long.class), r.getObject("planned_on", LocalDate.class),
            r.getInt("minutes"), r.getObject("completed_on", LocalDate.class));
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

    boolean initialized() {
        return db.queryForObject("select count(*) from zhiyu.profile", Integer.class) != 0;
    }

    void initialize(Profile p) {
        db.update("insert into zhiyu.profile(id,nickname) values(1,?)",p.name());
        for (int i=0;i<4;i++) db.update("insert into zhiyu.topic(id,name) values(?,?)",i,p.topics().get(i));
        db.update("insert into zhiyu.topic(id,name) values(4,'其他资料')");
    }

    Profile profile() {
        return new Profile(db.queryForObject("select nickname from zhiyu.profile where id=1",String.class),
                db.queryForList("select name from zhiyu.topic where id<4 order by id",String.class));
    }

    void profile(Profile p) {
        db.update("update zhiyu.profile set nickname=? where id=1",p.name());
        for(int i=0;i<4;i++) db.update("update zhiyu.topic set name=? where id=?",p.topics().get(i),i);
    }

    List<Document> documents() {
        return db.query("select * from zhiyu.document order by id desc",DOCUMENT);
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

    void notes(long id, String value) {
        requireRow(db.update("update zhiyu.document set notes=? where id=?",value,id));
    }

    void removeDoc(long id) {
        requireRow(db.update("delete from zhiyu.document where id=?",id));
    }

    List<Task> tasks() {
        return db.query("select * from zhiyu.task order by planned_on,id",TASK);
    }

    Task savePlan(Long id, Plan p) {
        if (id==null) {
            id=insert("insert into zhiyu.task(title,document_id,planned_on,minutes) values(?,?,?,?)",
                    p.title(),p.doc(),p.date(),p.min());
        } else {
            requireRow(db.update("update zhiyu.task set title=?,document_id=?,planned_on=?,minutes=? where id=?",
                    p.title(),p.doc(),p.date(),p.min(),id));
        }
        return db.queryForObject("select * from zhiyu.task where id=?",TASK,id);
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
