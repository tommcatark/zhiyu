package com.zhiyu.review;

import java.util.*;
import java.time.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import static com.zhiyu.review.ReviewModels.*;

@Service
@Transactional
public class ReviewService {
    private final ReviewRepository store;
    private final Clock clock;
    ReviewService(ReviewRepository store, Clock clock){ this.store=store; this.clock=clock; }

    private String text(String value,int limit) {
        if(value==null) return "";
        if(value.length()>limit || value.indexOf(0)>=0)
            throw new IllegalArgumentException("内容超出 "+limit+" 字符或含无效字符");
        return value;
    }
    private void check(Card card,Long version) {
        if(version==null || version!=card.version())
            throw new IllegalStateException("知识点已变化，请刷新后再试");
    }

    public Card save(UUID id,Input in){
        Card old=id==null?null:store.lock(id);
        if(old!=null){
            check(old,in.version());
            if(old.status().equals("ARCHIVED")) throw new IllegalStateException("请先恢复知识点");
        }
        String question=text(in.question(),240).strip();
        if(question.isEmpty())throw new IllegalArgumentException("请填写知识点或问题");
        return store.save(old,new Input(question,text(in.weakness(),2000),text(in.answer(),35000),
                text(in.excerpt(),8000),in.doc(),in.topic(),Objects.requireNonNullElse(in.due(),LocalDate.now(clock)),in.version()));
    }

    public Card act(UUID id,Action a){
        if(a.action()==null || a.requestId()==null)throw new IllegalArgumentException("缺少操作或请求编号");
        var card=store.lock(id);
        var previous=store.findEvent(a.requestId());
        if(previous.isPresent()){
            var event=previous.get();
            if(event.cardId().equals(id) && event.action().equals(a.action()))return card;
            throw new IllegalStateException("请求编号已使用");
        }
        check(card,a.version());
        var today=LocalDate.now(clock);
        return store.change(card,a,ReviewScheduler.next(card,a,today),today);
    }

    @Transactional(readOnly=true)
    public Page<Summary> list(String scope,String q,Integer cat,Long doc,LocalDate date,int page){
        if(page<1) throw new IllegalArgumentException("无效页码");
        return store.list(scope,text(q,200),cat,doc,date,LocalDate.now(clock),page);
    }
    @Transactional(readOnly=true)
    public Card get(UUID id){return store.get(id);}
    @Transactional(readOnly=true)
    public Page<Event> history(UUID id,int page){
        if(page<1)throw new IllegalArgumentException("无效页码");
        return store.history(id,page);
    }
    @Transactional(readOnly=true, isolation=org.springframework.transaction.annotation.Isolation.REPEATABLE_READ)
    public Backup backup(){return store.backup();}
}
