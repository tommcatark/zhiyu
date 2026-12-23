package com.zhiyu.review;

import java.time.*;
import java.util.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.stereotype.Repository;
import static com.zhiyu.review.ReviewModels.*;

@Repository
public class ReviewRepository {
    private final JdbcTemplate db;
    public ReviewRepository(JdbcTemplate db) { this.db=db; }

    private static final String FROM = " from zhiyu.review_card c left join zhiyu.document d on c.document_id=d.id ";
    private static final String DETAIL = "select c.*,coalesce(c.topic_id,d.topic_id) cat,coalesce(d.title,c.source_title) source"+FROM;
    private static final RowMapper<Card> CARD=(r,i)->new Card(
            r.getObject("id",UUID.class),r.getObject("document_id",Long.class),
            r.getObject("topic_id",Integer.class),r.getObject("cat",Integer.class),
            r.getString("question"),r.getString("weakness"),r.getString("answer"),
            r.getString("excerpt"),r.getString("source"),r.getString("status"),r.getInt("stage"),
            r.getObject("due_on",LocalDate.class),r.getObject("last_reviewed",LocalDate.class),r.getLong("version"));
    private static final RowMapper<Event> EVENT=(r,i)->new Event(
            r.getObject("id",UUID.class),r.getObject("card_id",UUID.class),r.getString("question"),
            r.getString("action"),r.getInt("before_stage"),r.getInt("after_stage"),
            r.getObject("before_due",LocalDate.class),r.getObject("after_due",LocalDate.class),
            r.getObject("occurred_at",OffsetDateTime.class));
    private static final String SUMMARY="select c.id,c.document_id,c.question,c.due_on,c.stage,c.last_reviewed,c.status ";
    private static final RowMapper<Summary> ROW=(r,i)->new Summary(r.getObject(1,UUID.class),
            r.getObject(2,Long.class),r.getString(3),r.getObject(4,LocalDate.class),
            r.getInt(5),r.getObject(6,LocalDate.class),r.getString(7));

    public List<Summary> summaries() {
        return db.query(SUMMARY+"from zhiyu.review_card c where status<>'ARCHIVED' order by due_on,id",ROW);
    }

    <T> Page<T> page(String select,String from,String order,List<Object> args,int page,RowMapper<T> mapper) {
        long total=db.queryForObject("select count(*)"+from,Long.class,args.toArray());
        int pages=Math.max(1,(int)((total+11)/12));
        int current=Math.min(page,pages);
        args.add((current-1)*12L);
        return new Page<>(db.query(select+from+order+" limit 12 offset ?",mapper,args.toArray()),total,current,pages);
    }

    Page<Summary> list(String scope,String query,Integer cat,Long doc,LocalDate date,LocalDate today,int page) {
        List<Object> args=new ArrayList<>();
        String where=FROM+"where "+switch(scope) {
            case "due","later" -> {
                args.add(today);
                yield "c.status='ACTIVE' and c.due_on"+(scope.equals("due")?"<=?":">?");
            }
            case "mastered" -> "c.status='MASTERED'";
            case "archived" -> "c.status='ARCHIVED'";
            case "all" -> "c.status<>'ARCHIVED'";
            default -> throw new IllegalArgumentException("无效的复习范围");
        };
        if(!query.isBlank()){
            where+=" and position(lower(?) in lower(c.question||' '||c.weakness))>0";
            args.add(query.strip());
        }
        if(cat!=null){where+=" and coalesce(c.topic_id,d.topic_id)=?";args.add(cat);}
        if(doc!=null){where+=" and c.document_id=?";args.add(doc);}
        if(date!=null){where+=" and c.status='ACTIVE' and c.due_on=?";args.add(date);}
        return page(SUMMARY,where," order by c.due_on,c.id",args,page,ROW);
    }

    Card get(UUID id) {
        return db.query(DETAIL+"where c.id=?",CARD,id).stream().findFirst().orElseThrow();
    }

    Card lock(UUID id) {
        db.query("select id from zhiyu.review_card where id=? for update",
            (r,i)->r.getObject(1,UUID.class),id).stream().findFirst().orElseThrow();
        return get(id);
    }

    Card save(Card old,Input in) {
        String title=in.doc()==null ? (old!=null && old.doc()==null ? old.sourceTitle() : "") :
            db.query("select title from zhiyu.document where id=?",(r,i)->r.getString(1),in.doc())
                .stream().findFirst().orElseThrow();
        UUID id=old==null?UUID.randomUUID():old.id();
        if(old==null) {
            db.update("""
                insert into zhiyu.review_card(id,document_id,topic_id,question,weakness,answer,excerpt,source_title,due_on)
                values(?,?,?,?,?,?,?,?,?)
                """,id,in.doc(),in.topic(),in.question(),in.weakness(),in.answer(),in.excerpt(),title,in.due());
        } else {
            db.update("""
                update zhiyu.review_card set document_id=?,topic_id=?,question=?,weakness=?,answer=?,excerpt=?,
                source_title=?,version=version+1,update_time=current_timestamp where id=?
                """,in.doc(),in.topic(),in.question(),in.weakness(),in.answer(),in.excerpt(),title,id);
        }
        return get(id);
    }

    Optional<Event> findEvent(UUID id){
        return db.query("select * from zhiyu.review_record where id=?",EVENT,id).stream().findFirst();
    }

    Card change(Card c,Action a,ReviewScheduler.Next n,LocalDate today){
        db.update("""
            insert into zhiyu.review_record(id,card_id,question,action,before_stage,after_stage,before_due,after_due,rated_on)
            values(?,?,?,?,?,?,?,?,?)
            """,a.requestId(),c.id(),c.question(),a.action(),c.stage(),n.stage(),c.due(),n.due(),n.rating()?today:null);
        db.update("""
            update zhiyu.review_card set stage=?,due_on=?,last_reviewed=?,status=?,version=version+1,
            update_time=current_timestamp where id=?
            """,n.stage(),n.due(),n.rating()?today:c.lastReviewed(),n.status(),c.id());
        return get(c.id());
    }

    Page<Event> history(UUID id,int page) {
        return page("select *"," from zhiyu.review_record where card_id=?"," order by occurred_at desc,id",
            new ArrayList<>(List.of(id)),page,EVENT);
    }

    Backup backup() {
        return new Backup(db.query(DETAIL+"order by c.id",CARD),
                db.query("select * from zhiyu.review_record order by occurred_at,id",EVENT));
    }
}
