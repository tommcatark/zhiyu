package com.zhiyu;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.dao.DuplicateKeyException;
import java.io.IOException;
import java.net.URI;
import java.time.*;
import java.util.*;
import static com.zhiyu.Models.*;

@Service
@Transactional
class WorkspaceService {
    private final WorkspaceRepository store;
    private final Knowledge knowledge;
    private final Clock clock;
    private static final int[] DAYS = {1,2,4,7,14,30};

    WorkspaceService(WorkspaceRepository store, Knowledge knowledge, Clock clock) {
        this.store=store;
        this.knowledge=knowledge;
        this.clock=clock;
    }

    public void initialize(boolean starter, ObjectMapper mapper) throws IOException {
        if (store.initialized()) return;
        var profile=new Profile("小林",List.of("AI 应用","Java 后端","算法刷题","系统设计"));
        Reading[] readings;
        try(var input=new ClassPathResource("reading.json").getInputStream()) {
            readings=mapper.readValue(input, Reading[].class);
        }
        store.initialize(profile);
        if(!starter) return;
        var docs=new Document[readings.length];
        for(int i=readings.length-1;i>=0;i--){
            var r=readings[i];
            var m=new Material(r.title(),r.body(),"",r.cat());
            docs[i]=store.write(null,knowledge.classify(0,m,profile.topics(),r));
        }
        var today=LocalDate.now(clock);
        for(int i:List.of(5,0,2)){
            var title=switch(i){
                case 5 -> "复习 MySQL 索引";
                case 0 -> "Spring AI 知识库实战";
                default -> "滑动窗口专项练习";
            };
            store.savePlan(null,new Plan(title,docs[i].id(),today,docs[i].min()));
        }
    }

    @Transactional(readOnly=true,isolation=Isolation.REPEATABLE_READ)
    public Workspace snapshot() {
        return new Workspace(store.profile(),store.documents(),store.tasks(),knowledge.enabled(),
                store.reviews(),store.history());
    }

    private String required(String s,int max) {
        if(s==null || s.isBlank() || s.strip().length()>max || s.indexOf(0)>=0)
            throw new IllegalArgumentException("必填内容不能为空，最多 "+max+" 个字符");
        return s.strip();
    }

    private boolean selected(Boolean value) {
        if(value==null) throw new IllegalArgumentException("请选择操作状态");
        return value;
    }

    public Document save(Long id,Material input) {
        String title=required(input.title(),80);
        String body=Objects.toString(input.body(),"").strip();
        String url=Objects.toString(input.url(),"").strip();
        if(body.length()>35000 || body.indexOf(0)>=0 || url.length()>1500)
            throw new IllegalArgumentException("内容过长或含有无效字符");
        if(!url.isBlank()) {
            try {
                URI uri=URI.create(url);
                if(uri.getHost()==null || uri.getUserInfo()!=null || uri.getScheme()==null ||
                        !Set.of("http","https").contains(uri.getScheme().toLowerCase(Locale.ROOT)))
                    throw new IllegalArgumentException();
            } catch(IllegalArgumentException e) {throw new IllegalArgumentException("请填写有效的 HTTP 或 HTTPS 链接");}
        }
        int cat=input.cat()==null?-1:input.cat();
        if(cat< -1 || cat>4) throw new IllegalArgumentException("无效主题");
        var material=new Material(title,body,url,cat);
        var result=knowledge.classify(0,material,store.profile().topics(),null);
        try {return store.write(id,result);}
        catch(DuplicateKeyException e){throw new IllegalStateException("已收录相同标题或链接");}
    }

    public void bookmark(long id, Boolean saved){store.bookmark(id,selected(saved));}
    public void notes(long id,String notes){
        if(notes==null || notes.length()>8000 || notes.indexOf(0)>=0)
            throw new IllegalArgumentException("请输入有效笔记，最多 8000 个字符");
        store.notes(id,notes);
    }
    public void deleteDoc(long id){store.removeDoc(id);}

    public Task savePlan(Long id,Plan input) {
        String title=required(input.title(),90);
        if(input.date()==null || input.min()<1 || input.min()>720)
            throw new IllegalArgumentException("请选择日期和 1 到 720 分钟的时长");
        if(input.doc()!=null) store.document(input.doc());
        try {return store.savePlan(id,new Plan(title,input.doc(),input.date(),input.min()));}
        catch(DuplicateKeyException e){throw new IllegalStateException("该资料已在当天的学习计划中");}
    }
    public void complete(long id,Boolean done){store.complete(id,selected(done),LocalDate.now(clock));}
    public void deleteTask(long id){store.removeTask(id);}

    public void settings(Profile input) {
        String name=required(input.name(),8);
        if(input.topics()==null || input.topics().size()!=4)
            throw new IllegalArgumentException("请填写四个学习主题");
        var topics=input.topics().stream().map(t->required(t,9)).toList();
        if(topics.stream().distinct().count()!=4 || topics.contains("其他资料"))
            throw new IllegalArgumentException("主题不能重名或使用保留名称");
        store.profile(new Profile(name,topics));
    }

    // 请求外部模型时不占用数据库连接。
    @Transactional(propagation=Propagation.NOT_SUPPORTED)
    public Answer ask(Question q) {
        String query=required(q.text(),200);
        Answer a=knowledge.ask(query,store.documents());
        store.remember(query,a);
        return a;
    }
    public void clearHistory(){store.clearHistory();}

    public void createReview(long id,Question q) {
        store.document(id);
        try {store.review(id,required(q.text(),220),LocalDate.now(clock));}
        catch(DuplicateKeyException e){throw new IllegalStateException("已经加入复习列表");}
    }
    public void rate(long id,Rating rating){
        var r=store.lockReview(id);
        var today=LocalDate.now(clock);
        if(r.due().isAfter(today)) throw new IllegalStateException("尚未到复习时间");
        boolean ok=selected(rating.remembered());
        int next=ok?Math.min(r.stage()+1,DAYS.length-1):0;
        store.rate(id,today,next,today.plusDays(ok?DAYS[r.stage()]:1));
    }
    public void removeReview(long id){store.removeReview(id);}
}
