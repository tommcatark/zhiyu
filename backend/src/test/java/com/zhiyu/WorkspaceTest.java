package com.zhiyu;

import static org.junit.jupiter.api.Assertions.*;
import static com.zhiyu.Models.*;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.IOException;
import java.time.LocalDate;
import org.junit.jupiter.api.Test;

class WorkspaceTest {
    @Test void flow() throws IOException {
        var db = new WorkspaceService(new Knowledge("","",""), new ObjectMapper(),false);
        assertTrue(db.snapshot().docs().isEmpty());
        var data=new Material("Java 并发","线程池的任务队列","",-1);
        var record=db.add(data);
        assertEquals(1,record.cat());
        assertThrows(IllegalStateException.class,()->db.add(data));
        db.updateDoc(record.id(),true,"关注监控指标");
        assertTrue(db.snapshot().docs().get(0).saved());
        assertEquals("关注监控指标",db.ask(new Question("监控指标")).text());
        var input=new Plan("Java",record.id(),LocalDate.now(),30);
        var task=db.savePlan(null,input);
        assertThrows(IllegalStateException.class,()->db.savePlan(null,input));
        db.complete(task.id(),true);
        assertEquals(LocalDate.now(),db.snapshot().tasks().get(0).completedOn());
        db.deleteDoc(record.id());
        assertTrue(db.snapshot().tasks().isEmpty());
    }

    @Test void validation() throws IOException {
        var db = new WorkspaceService(new Knowledge("","",""), new ObjectMapper(),true);
        assertEquals(12,db.snapshot().docs().size());
        assertEquals(3,db.snapshot().tasks().size());
        assertThrows(IllegalArgumentException.class,()->db.add(new Material("x","","file:///x",-1)));
        assertThrows(IllegalArgumentException.class,()->db.savePlan(null,new Plan("test",null,LocalDate.now(),0)));
        assertTrue(db.ask(new Question("如何排查接口超时？")).text().contains("请求 ID"));
    }
}
