package com.zhiyu;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;
import static com.zhiyu.Models.*;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.List;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.web.servlet.MockMvc;
import org.junit.jupiter.api.Test;
import org.springframework.transaction.annotation.Transactional;

@SpringBootTest(properties={
    "spring.datasource.url=jdbc:h2:mem:testing;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DB_CLOSE_DELAY=-1",
    "spring.datasource.username=sa","spring.datasource.password=",
    "zhiyu.starter=false","zhiyu.ai.url=","zhiyu.ai.key=","zhiyu.ai.model="
})
@AutoConfigureMockMvc
@Transactional
class WorkspaceTest {
    @Autowired WorkspaceService service;
    @Autowired ObjectMapper mapper;
    @Autowired MockMvc mvc;
    private Document create() {
        return service.save(null,new Material("Java 线程池","线程池的任务队列","",-1));
    }

    @Test void initializationIsIdempotent() throws Exception {
        assertTrue(service.snapshot().docs().isEmpty());
        service.initialize(true,mapper);
        assertTrue(service.snapshot().docs().isEmpty());
    }

    @Test void editingPreservesNotesAndFavorite(){
        long id=create().id();
        service.notes(id,"关注指标");
        service.bookmark(id,true);
        Document item=service.save(id,new Material("RAG 知识库","向量检索","",-1));
        assertEquals(0,item.cat());
        assertTrue(item.saved());
        assertEquals("关注指标",item.notes());
    }

    @Test void duplicateTitle(){
        create();
        assertThrows(IllegalStateException.class,()->service.save(null,new Material("java 线程池","","",-1)));
    }

    @Test void deletingDocumentCascades(){
        long id=create().id();
        service.savePlan(null,new Plan("今日",id,LocalDate.now(),20));
        service.createReview(id,new Question("解释原理"));
        service.deleteDoc(id);
        var all=service.snapshot();
        assertTrue(all.docs().isEmpty() && all.tasks().isEmpty() && all.reviews().isEmpty());
    }

    @Test void taskCompletionAndUndo(){
        var t=service.savePlan(null,new Plan("复习",null,LocalDate.now(),30));
        service.complete(t.id(),true);
        assertNotNull(service.snapshot().tasks().get(0).completedOn());
        service.complete(t.id(),false);
        assertNull(service.snapshot().tasks().get(0).completedOn());
    }

    @Test void duplicatePlan(){
        var task=new Plan("复习",create().id(),LocalDate.now(),10);
        service.savePlan(null,task);
        assertThrows(IllegalStateException.class,()->service.savePlan(null,task));
    }

    @Test void reviewIsScheduledOnce(){
        long id=create().id();
        service.createReview(id,new Question("为什么会积压？"));
        service.rate(id,new Rating(true));
        var review=service.snapshot().reviews().get(0);
        assertEquals(review.lastReviewed().plusDays(1),review.due());
        assertThrows(IllegalStateException.class,()->service.rate(id,new Rating(false)));
    }

    @Test void profileAndTopics(){
        var profile=new Profile("阿明",List.of("模型","后端","前端","架构"));
        service.settings(profile);
        assertEquals(profile,service.snapshot().profile());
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
