package com.zhiyu;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.dao.DuplicateKeyException;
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

    @Transactional(readOnly=true,isolation=Isolation.REPEATABLE_READ)
    public Workspace snapshot() {
        var topics=store.topics();
        return new Workspace(store.profile(topics),store.documents(),store.tasks(),knowledge.enabled(),
                store.reviews(),store.history(),topics);
    }

    @Transactional(readOnly=true,isolation=Isolation.REPEATABLE_READ)
    public Overview overview() {
        var topics=store.topics();
        return new Overview(store.profile(topics),topics,store.stats(),store.tasks(),store.reviews(),
                store.history(),store.references(),store.suggestions(),knowledge.enabled());
    }

    @Transactional(readOnly=true,isolation=Isolation.REPEATABLE_READ)
    public DocumentPage documents(int page,int size,int cat,String scope,String sort,String query) {
        if (page<1 || cat< -1 || !Set.of(4,12,24,48).contains(size)
                || !Set.of("newest","minutes","recommended").contains(sort)
                || query.length()>200 || query.indexOf(0)>=0)
            throw new IllegalArgumentException("无效的分页或筛选参数");
        return store.page(page,size,cat,scope,sort,query.strip());
    }

    @Transactional(readOnly=true)
    public Document document(long id) { return store.document(id); }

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
        String body=Objects.toString(input.body(),"");
        String url=Objects.toString(input.url(),"").strip();
        if(body.length()>MAX_BODY_LENGTH || body.indexOf(0)>=0 || url.length()>1500)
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
        var topics=store.topics();
        if(cat!=-1 && topics.stream().noneMatch(t -> t.id()==cat)) throw new IllegalArgumentException("无效主题");
        var material=new Material(title,body,url,cat);
        var result=knowledge.classify(material,topics);
        try {return store.write(id,result);}
        catch(DuplicateKeyException e){throw new IllegalStateException("已收录标题和链接都相同的资料");}
    }

    public void bookmark(long id, Boolean saved){store.bookmark(id,selected(saved));}
    public Notes notes(long id, String notes, Long version){
        if(notes==null || notes.length()>8000 || notes.indexOf(0)>=0)
            throw new IllegalArgumentException("请输入有效笔记，最多 8000 个字符");
        if(version==null || version<0) throw new IllegalArgumentException("请提供笔记版本号");
        return store.notes(id,notes,version);
    }
    public void deleteDoc(long id){store.removeDoc(id);}

    public Task savePlan(Long id,Plan input) {
        String title=required(input.title(),90);
        if(input.date()==null || input.min()<1 || input.min()>720)
            throw new IllegalArgumentException("请选择日期和 1 到 720 分钟的时长");
        String content=input.content();
        if(content!=null && (content.length()>8000 || content.indexOf(0)>=0))
            throw new IllegalArgumentException("学习内容最多 8000 个字符，不能包含空字符");
        if(input.doc()!=null) store.requireDocument(input.doc());
        try {return store.savePlan(id,new Plan(title,input.doc(),input.date(),input.min(),content));}
        catch(DuplicateKeyException e){throw new IllegalStateException("该资料已在当天的学习计划中");}
    }
    public void complete(long id,Boolean done){store.complete(id,selected(done),LocalDate.now(clock));}
    public void deleteTask(long id){store.removeTask(id);}

    private static final Set<String> ICONS=Set.of("folder","book","brain","coffee","code","layers",
            "globe","music","pen","flask","chart","star");

    private String topicName(String value) {
        String name=required(value,24);
        if (name.equals("其他资料") || name.equals("全部"))
            throw new IllegalArgumentException("请使用其他主题名称");
        return name;
    }

    public Topic saveTopic(Integer id,TopicInput input) {
        if (Objects.equals(id,4)) throw new IllegalArgumentException("其他资料为系统保留主题");
        String name=topicName(input.name());
        String color=required(input.color(),7);
        String icon=required(input.icon(),20);
        if (!color.matches("#[0-9a-fA-F]{6}") || !ICONS.contains(icon))
            throw new IllegalArgumentException("请选择有效的颜色和图标");
        store.lockTopics();
        if (store.topics().stream().anyMatch(t -> !Objects.equals(id,t.id()) && t.name().equalsIgnoreCase(name)))
            throw new IllegalArgumentException("已有同名主题");
        return store.saveTopic(id,name,color,icon);
    }

    public void deleteTopic(int id) {
        if (id==4) throw new IllegalArgumentException("其他资料为系统保留主题");
        store.lockTopics();
        store.deleteTopic(id);
    }

    public void settings(Profile input) {
        String name=required(input.name(),8);
        // Support existing profile clients. New clients edit individual topics by stable ID.
        if (input.topics()!=null) {
            store.lockTopics();
            var old=store.topics().stream().filter(t -> t.id()!=4).toList();
            var names=input.topics().stream().map(this::topicName).toList();
            if (old.size()!=names.size()) throw new IllegalStateException("主题已变化，请刷新后重试");
            if (names.stream().map(t -> t.toLowerCase(Locale.ROOT)).distinct().count()!=names.size())
                throw new IllegalArgumentException("主题不能重名");
            for (int i=0; i<names.size(); i++) {
                var topic=old.get(i);
                if (!topic.name().equals(names.get(i)))
                    store.saveTopic(topic.id(),names.get(i),topic.color(),topic.icon());
            }
        }
        store.nickname(name);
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
        store.requireDocument(id);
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
