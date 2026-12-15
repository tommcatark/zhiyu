package com.zhiyu;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Service;
import java.io.IOException;
import java.net.URI;
import java.time.LocalDate;
import java.util.*;
import static com.zhiyu.Models.*;

@Service
class WorkspaceService {
    private final Knowledge knowledge;
    private final List<Document> docs = new ArrayList<>();
    private final Map<Long,Task> tasks = new LinkedHashMap<>();
    private Profile profile = new Profile("小林", List.of("AI 应用","Java 后端","算法刷题","系统设计"));
    private long sequence;

    WorkspaceService(Knowledge knowledge, ObjectMapper mapper,
                     @Value("${zhiyu.starter}") boolean starter) throws IOException {
        this.knowledge=knowledge;
        if (!starter) return;
        try (var input = new ClassPathResource("reading.json").getInputStream()) {
            for (var r:mapper.readValue(input, Reading[].class)) {
                var material = new Material(r.title(),r.body(),"",r.cat());
                docs.add(knowledge.classify(++sequence,material,profile.topics(),r));
            }
        }
        for (int i:List.of(5,0,2)) {
            var d=docs.get(i);
            String title=switch(i) {
                case 5 -> "复习 MySQL 索引";
                case 0 -> "Spring AI 知识库实战";
                default -> "滑动窗口专项练习";
            };
            savePlan(null,new Plan(title,d.id(),LocalDate.now(),d.min()));
        }
    }

    synchronized Workspace snapshot() {
        return new Workspace(profile,List.copyOf(docs),List.copyOf(tasks.values()),knowledge.enabled());
    }

    private String required(String s, int max) {
        if (s==null || s.isBlank() || s.strip().length()>max)
            throw new IllegalArgumentException("必填内容不能为空，最多 "+max+" 个字符");
        return s.strip();
    }

    private int index(long id) {
        for (int i=0;i<docs.size();i++) if(docs.get(i).id()==id) return i;
        throw new NoSuchElementException();
    }

    synchronized Document add(Material input) {
        String title=required(input.title(),80);
        String body=Objects.toString(input.body(),"").strip();
        String url=Objects.toString(input.url(),"").strip();
        if (body.length()>35000 || url.length()>1500) throw new IllegalArgumentException("资料内容过长");
        if(!url.isBlank()) {
            try {
                URI uri=URI.create(url);
                if (uri.getHost()==null || !Set.of("http","https").contains(uri.getScheme().toLowerCase(Locale.ROOT)))
                    throw new IllegalArgumentException();
            } catch (IllegalArgumentException ex) { throw new IllegalArgumentException("请输入有效的 HTTP 或 HTTPS 地址"); }
        }
        int cat=input.cat()==null?-1:input.cat();
        if(cat < -1 || cat>4) throw new IllegalArgumentException("无效主题");
        if(docs.stream().anyMatch(d->d.title().equalsIgnoreCase(title)||(!url.isEmpty() && d.url().equals(url))))
            throw new IllegalStateException("已收录相同标题或链接");
        var result=knowledge.classify(++sequence,new Material(title,body,url,cat),profile.topics(),null);
        docs.add(0,result);
        return result;
    }

    synchronized void updateDoc(long id, Boolean saved, String notes) {
        int i=index(id);
        var d=docs.get(i);
        if (notes!=null && notes.length()>8000) throw new IllegalArgumentException("笔记最多 8000 个字符");
        docs.set(i,d.update(saved==null?d.saved():saved,notes==null?d.notes():notes));
    }

    synchronized void deleteDoc(long id) {
        docs.remove(index(id));
        tasks.values().removeIf(t->Objects.equals(t.doc(),id));
    }

    private Task task(long id) {
        var value=tasks.get(id);
        if(value==null) throw new NoSuchElementException();
        return value;
    }

    synchronized Task savePlan(Long id, Plan input) {
        Task old=id==null?null:task(id);
        String title=required(input.title(),90);
        if(input.date()==null || input.min()<1 || input.min()>720)
            throw new IllegalArgumentException("请选择日期和 1 到 720 分钟的时长");
        if(input.doc()!=null) {
            index(input.doc());
            if(tasks.values().stream().anyMatch(t->!Objects.equals(t.id(),id)
                    && input.doc().equals(t.doc()) && input.date().equals(t.date())))
                throw new IllegalStateException("该资料已在当天的学习计划中");
        }
        var result=new Task(id==null?++sequence:id,title,input.doc(),input.date(),input.min(),
                old==null?null:old.completedOn());
        tasks.put(result.id(),result);
        return result;
    }

    synchronized void complete(long id, boolean done) {
        var t=task(id);
        var date=done?Objects.requireNonNullElse(t.completedOn(), LocalDate.now()):null;
        tasks.put(id,new Task(id,t.title(),t.doc(),t.date(),t.min(),date));
    }

    synchronized void deleteTask(long id) {
        if(tasks.remove(id)==null) throw new NoSuchElementException();
    }

    synchronized void settings(Profile input) {
        String name=required(input.name(),8);
        if(input.topics()==null || input.topics().size()!=4)
            throw new IllegalArgumentException("请填写四个学习主题");
        var topics=input.topics().stream().map(t->required(t,9)).toList();
        if(topics.stream().distinct().count()!=4 || topics.contains("其他资料"))
            throw new IllegalArgumentException("主题不能重名或使用保留名称");
        profile=new Profile(name,topics);
    }

    Answer ask(Question q) {
        return knowledge.ask(required(q.text(),200),snapshot().docs());
    }
}
