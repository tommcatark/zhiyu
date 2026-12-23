package com.zhiyu;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;
import static com.zhiyu.Models.*;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import com.zhiyu.review.ReviewService;
import com.zhiyu.review.ReviewModels.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.context.ActiveProfiles;
import org.junit.jupiter.api.Test;
import org.springframework.transaction.annotation.Transactional;

@SpringBootTest(properties={
    "spring.datasource.url=jdbc:h2:mem:testing;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DB_CLOSE_DELAY=-1",
    "spring.datasource.username=sa","spring.datasource.password=",
    "zhiyu.ai.url=","zhiyu.ai.key=","zhiyu.ai.model="
})
@ActiveProfiles("test")
@AutoConfigureMockMvc
@Transactional
class WorkspaceTest {
    @Autowired WorkspaceService service;
    @Autowired MockMvc mvc;
    @Autowired ReviewService reviews;

    private Card card(Long doc,String title) {
        return reviews.save(null,new Input(title,"薄弱点","**参考**","摘录",doc,null,null,null));
    }
    private Action action(Card c,String name) {
        return new Action(name,c.version(),null,UUID.randomUUID());
    }
    private Document create() {
        return service.save(null,new Material("Java 线程池","线程池的任务队列","",-1));
    }

    @Test void newWorkspaceContainsOnlyPreferences() {
        var w=service.snapshot();
        assertEquals(4,w.profile().topics().size());
        assertTrue(w.docs().isEmpty() && w.tasks().isEmpty() && w.history().isEmpty() && w.reviews().isEmpty());
    }

    @Test void staleNoteCannotOverwriteNewerText() throws Exception {
        var d=create();
        String path="/api/documents/"+d.id()+"/notes";
        String first="{\"notes\":\"窗口一\",\"noteVersion\":0}";
        mvc.perform(put(path).contentType("application/json").content(first))
                .andExpect(status().isOk()).andExpect(jsonPath("$.noteVersion").value(1));
        mvc.perform(put(path).contentType("application/json").content(first.replace("一","二")))
                .andExpect(status().isConflict()).andExpect(jsonPath("$.message").isString());
        assertEquals("窗口一",service.snapshot().docs().get(0).notes());
    }

    @Test void invalidVersionOrIdentifierReturnsReadableError() throws Exception {
        mvc.perform(put("/api/documents/1/notes").contentType("application/json").content("{\"notes\":\"旧请求\"}"))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.message").isString());
        mvc.perform(delete("/api/tasks/abc")).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").isString());
        mvc.perform(multipart("/api/import")).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").isString());
    }

    @Test void duplicateTopicCaseInsensitive() {
        var p=new Profile("学习者",List.of("Java","JAVA","AI","算法"));
        assertThrows(IllegalArgumentException.class,()->service.settings(p));
    }

    @Test void editingPreservesNotesAndFavorite(){
        long id=create().id();
        service.notes(id,"关注指标",0L);
        service.bookmark(id,true);
        Document item=service.save(id,new Material("RAG 知识库","向量检索","",-1));
        assertEquals(0,item.cat());
        assertTrue(item.saved());
        assertEquals("关注指标",item.notes());
    }

    @Test void customTopicsKeepStableIdsAndOriginalText() {
        var topic=service.saveTopic(null,new TopicInput("摄影","#3266fe","book"));
        assertTrue(topic.id()>4);
        String raw="  # 构图\n\n1. 留白\n2. 色彩\n";
        var doc=service.save(null,new Material("摄影基础",raw,"",-1));
        assertEquals(topic.id(),doc.cat());
        assertEquals(raw,doc.body());
        service.notes(doc.id(),"保留笔记",0L);
        service.bookmark(doc.id(),true);
        service.savePlan(null,new Plan("拍照",doc.id(),LocalDate.now(),20,null));
        service.saveTopic(topic.id(),new TopicInput("人像","#333333","pen"));
        assertEquals(topic.id(),service.snapshot().docs().get(0).cat());
        service.deleteTopic(topic.id());
        var w=service.snapshot();
        var saved=w.docs().get(0);
        assertEquals(4,saved.cat());
        assertTrue(saved.saved());
        assertEquals("保留笔记",saved.notes());
        assertEquals(doc.id(),w.tasks().get(0).doc());
        assertThrows(IllegalArgumentException.class,()->service.save(null,new Material("过期","", "",topic.id())));
    }

    @Test void topicGuardsAndGaps() {
        service.deleteTopic(1);
        var x=service.saveTopic(null,new TopicInput("Rust","#123456","code"));
        var item=service.save(null,new Material("借用","Rust", "",x.id()));
        assertEquals(x.id(),item.cat());
        assertEquals(4,service.save(null,new Material("JVM","java","",-1)).cat());
        assertThrows(IllegalArgumentException.class,()->service.deleteTopic(4));
        assertThrows(IllegalArgumentException.class,()->service.saveTopic(null,new TopicInput(" rust ","#123456","book")));
        assertThrows(IllegalArgumentException.class,()->service.saveTopic(null,new TopicInput("新主题","red","book")));
    }

    @Test void sameTitleWithoutLinksStillConflicts(){
        create();
        assertThrows(IllegalStateException.class,()->service.save(null,new Material("java 线程池","","",-1)));
    }

    @Test void onlyMatchingTitleAndLinkConflict() {
        String url = "https://example.com/a";
        create();
        var first = service.save(null,new Material("Java 线程池","正文",url,-1));
        var second = service.save(null,new Material("java 线程池","正文","https://example.com/b",-1));
        service.save(null,new Material("另一篇","正文",url,-1));
        assertEquals(4,service.snapshot().docs().size());
        var duplicate = new Material("JAVA 线程池","新内容"," " + url + " ",-1);
        assertEquals(first.id(),service.save(first.id(),duplicate).id());
        assertThrows(IllegalStateException.class,()->service.save(second.id(),duplicate));
        assertThrows(IllegalStateException.class,()->service.save(null,duplicate));
    }

    @Test void deletingDocumentCascades(){
        long id=create().id();
        service.savePlan(null,new Plan("今日",id,LocalDate.now(),20,null));
        card(id,"解释原理");
        service.deleteDoc(id);
        var all=service.snapshot();
        assertTrue(all.docs().isEmpty() && all.tasks().isEmpty());
        assertNull(all.reviews().get(0).doc());
        assertEquals("摘录",reviews.get(all.reviews().get(0).id()).excerpt());
    }

    @Test void taskCompletionAndUndo(){
        var t=service.savePlan(null,new Plan("复习",null,LocalDate.now(),30,null));
        service.complete(t.id(),true);
        assertNotNull(service.snapshot().tasks().get(0).completedOn());
        service.complete(t.id(),false);
        assertNull(service.snapshot().tasks().get(0).completedOn());
    }

    @Test void duplicatePlan(){
        var task=new Plan("复习",create().id(),LocalDate.now(),10,null);
        service.savePlan(null,task);
        assertThrows(IllegalStateException.class,()->service.savePlan(null,task));
    }

    @Test void unknownDocumentCannotBeScheduledOrReviewed() {
        var plan=new Plan("学习",999999L,LocalDate.now(),20,null);
        assertThrows(java.util.NoSuchElementException.class,()->service.savePlan(null,plan));
        assertThrows(java.util.NoSuchElementException.class,()->card(999999L,"问题"));
    }

    @Test void taskContentCanBeEditedPreservedAndCleared() {
        var doc=create();
        var today=LocalDate.now();
        var t=service.savePlan(null,new Plan("练习",null,today,30,null));
        assertEquals("",t.content());
        assertNull(t.docTitle());
        String text="先读资料\n再练习";
        var linked=service.savePlan(t.id(),new Plan("学习",doc.id(),today,60,text));
        assertEquals(doc.title(),linked.docTitle());
        assertEquals(text,service.overview().tasks().get(0).content());
        service.complete(t.id(),true);
        var legacy=service.savePlan(t.id(),new Plan("改名",doc.id(),today,45,null));
        assertEquals(text,legacy.content());
        assertNotNull(legacy.completedOn());
        var cleared=service.savePlan(t.id(),new Plan("独立",null,today,45,""));
        assertNull(cleared.doc());
        assertEquals("",cleared.content());
    }

    @Test void invalidTaskContentIsRejected() {
        for (var value : List.of("a".repeat(8001),"a\0b"))
            assertThrows(IllegalArgumentException.class,()->service.savePlan(null,
                    new Plan("练习",null,LocalDate.now(),30,value)));
    }

    @Test void reviewIsScheduledOnce(){
        var first=card(null,"独立问题");
        var rate=action(first,"PASS");
        var next=reviews.act(first.id(),rate);
        assertEquals(next.lastReviewed().plusDays(1),next.due());
        assertEquals(1,next.stage());
        assertEquals(next,reviews.act(first.id(),rate));
        assertThrows(IllegalStateException.class,()->reviews.act(first.id(),action(next,"MISS")));
        assertEquals(1,reviews.history(first.id(),1).total());
        assertTrue(service.snapshot().tasks().isEmpty());
    }

    @Test void independentSchedulesAndHistory(){
        var doc=create();
        var a=card(doc.id(),"队列");
        var b=card(doc.id(),"拒绝策略");
        assertEquals(2,reviews.list("all","薄弱点",null,doc.id(),null,1).total());
        var master=reviews.act(a.id(),action(a,"MASTER"));
        var archived=reviews.act(master.id(),action(master,"ARCHIVE"));
        assertEquals(1,service.snapshot().reviews().size());
        var restored=reviews.act(archived.id(),action(archived,"RESTORE"));
        assertEquals("ACTIVE",restored.status());
        assertEquals(3,reviews.history(a.id(),1).total());
        assertEquals(b,reviews.get(b.id()));
        assertThrows(IllegalStateException.class,()->reviews.act(a.id(),action(a,"PASS")));
    }

    @Test void earlyAndInvalidReviews(){
        var c=card(null,"复习");
        var later=reviews.act(c.id(),new Action("RESCHEDULE",0L,c.due().plusDays(3),UUID.randomUUID()));
        assertThrows(IllegalStateException.class,()->reviews.act(c.id(),action(later,"PASS")));
        assertThrows(IllegalArgumentException.class,()->card(null," "));
        assertEquals(1,reviews.list("later","",null,null,later.due(),1).total());
        assertTrue(service.snapshot().tasks().isEmpty());
    }

    @Test void profileAndTopics(){
        var profile=new Profile("阿明",List.of("模型","后端","前端","架构"));
        var before=service.snapshot().topics();
        service.settings(profile);
        var result=service.snapshot();
        assertEquals(profile,result.profile());
        for (var topic : before) {
            var updated=result.topics().stream().filter(t->t.id()==topic.id()).findFirst().orElseThrow();
            assertEquals(topic.color(),updated.color());
            assertEquals(topic.icon(),updated.icon());
        }
    }

    @Test void pagesUseFilteredTotalsAndFetchContentOnlyOnDemand() throws Exception {
        var first=service.save(null,new Material("资料0","x".repeat(500)+"罕见片段","",0));
        service.notes(first.id(),"测试%_笔记",0L);
        service.bookmark(first.id(),true);
        card(first.id(),"如何复习");
        for(int i=1;i<=24;i++) {
            var d=service.save(null,new Material("资料"+i,"文本","",i%2));
            if(i==1)service.notes(d.id()," \n\t　",0L);
        }
        mvc.perform(get("/api/workspace/overview")).andExpect(status().isOk())
                .andExpect(jsonPath("$.docs").doesNotExist())
                .andExpect(jsonPath("$.stats[0].count").value(13))
                .andExpect(jsonPath("$.stats[0].notes").value(1))
                .andExpect(jsonPath("$.stats[1].notes").value(0));
        mvc.perform(get("/api/documents")).andExpect(status().isOk())
                .andExpect(jsonPath("$.total").value(25)).andExpect(jsonPath("$.pages").value(3))
                .andExpect(jsonPath("$.items.length()").value(12))
                .andExpect(jsonPath("$.items[0].title").value("资料24"))
                .andExpect(jsonPath("$.items[0].body").doesNotExist())
                .andExpect(jsonPath("$.items[0].notes").doesNotExist());
        for(String scope:List.of("notes","reviews","saved")) {
            var page=service.documents(2,12,0,scope,"newest","");
            assertEquals(1,page.total());
            assertEquals(first.id(),page.items().get(0).id());
            assertEquals(0,service.documents(1,12,1,scope,"newest","").total());
        }
        assertEquals(1,service.documents(1,12,-1,"all","newest","%_").total());
        assertEquals(1,service.documents(1,12,-1,"all","newest","罕见片段").total());
        assertEquals(13,service.documents(1,12,-1,"all","newest","AI 应用").total());
        assertEquals(4,service.documents(1,4,-1,"all","recommended","").items().size());
        assertEquals(24,service.documents(1,24,-1,"all","minutes","").items().size());
        assertEquals(25,service.documents(1,48,-1,"all","minutes","").items().size());
        mvc.perform(get("/api/documents/"+first.id())).andExpect(status().isOk())
                .andExpect(jsonPath("$.notes").value("测试%_笔记"));
        service.deleteDoc(first.id());
        var page=service.documents(3,12,-1,"all","newest","");
        assertEquals(2,page.page());
        assertEquals(12,page.items().size());
        mvc.perform(get("/api/documents/"+first.id())).andExpect(status().isNotFound());
        for(String params:List.of("page=0","size=100","sort=random","scope=unknown","cat=-2"))
            mvc.perform(get("/api/documents?"+params)).andExpect(status().isBadRequest());
    }

    @Test void invalidRequests() throws Exception {
        mvc.perform(post("/api/documents").contentType("application/json")
                .content("{\"title\":\"测试\",\"url\":\"file:///test\"}")).andExpect(status().isBadRequest());
        mvc.perform(put("/api/tasks/5/completion").contentType("application/json")
                .content("{}")).andExpect(status().isBadRequest());
        mvc.perform(delete("/api/documents/999999")).andExpect(status().isNotFound());
        mvc.perform(post("/api/tasks").contentType("application/json")
                .content("{\"title\":\"测试\",\"date\":\"2026-11-01\",\"min\":0}")).andExpect(status().isBadRequest());
    }

    @Test void importTextAndRejectBinary() throws Exception {
        var md=new MockMultipartFile("file","要点.md","text/markdown","正文".getBytes(StandardCharsets.UTF_8));
        mvc.perform(multipart("/api/import").file(md)).andExpect(status().isOk())
                .andExpect(jsonPath("$.title").value("要点")).andExpect(jsonPath("$.body").value("正文"));
        mvc.perform(multipart("/api/import").file(new MockMultipartFile("file","bad.pdf","application/pdf",new byte[]{1,2})))
                .andExpect(status().isBadRequest());
    }
}
