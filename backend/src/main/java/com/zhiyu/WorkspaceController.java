package com.zhiyu;

import java.util.Map;
import java.util.NoSuchElementException;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.bind.annotation.*;
import static com.zhiyu.Models.*;

@RestController
@RequestMapping("/api")
class WorkspaceController {
    private final WorkspaceService service;

    WorkspaceController(WorkspaceService service) { this.service=service; }

    @GetMapping("/workspace")
    Workspace workspace() { return service.snapshot(); }

    @PostMapping("/documents")
    Document add(@RequestBody Material input) { return service.save(null,input); }

    @PutMapping("/documents/{id}")
    Document editDoc(@PathVariable long id,@RequestBody Material input) { return service.save(id,input); }

    @PutMapping("/documents/{id}/bookmark")
    void bookmark(@PathVariable long id,@RequestBody Mark input) {
        service.bookmark(id,input.saved());
    }

    @PutMapping("/documents/{id}/notes")
    void notes(@PathVariable long id,@RequestBody Notes input) {
        if (input.notes()==null) throw new IllegalArgumentException("缺少笔记字段");
        service.notes(id,input.notes());
    }

    @DeleteMapping("/documents/{id}")
    void delete(@PathVariable long id) { service.deleteDoc(id); }

    @PostMapping("/tasks")
    Task addPlan(@RequestBody Plan input) { return service.savePlan(null,input); }

    @PutMapping("/tasks/{id}")
    Task edit(@PathVariable long id,@RequestBody Plan input) { return service.savePlan(id,input); }

    @PutMapping("/tasks/{id}/completion")
    void complete(@PathVariable long id,@RequestBody Completion input) {
        service.complete(id,input.done());
    }

    @DeleteMapping("/tasks/{id}")
    void remove(@PathVariable long id) { service.deleteTask(id); }

    @PutMapping("/profile")
    void settings(@RequestBody Profile input) { service.settings(input); }

    @PostMapping("/ask")
    Answer ask(@RequestBody Question input) { return service.ask(input); }

    @DeleteMapping("/history")
    void clearHistory() { service.clearHistory(); }

    @PostMapping("/reviews/{id}")
    void review(@PathVariable long id,@RequestBody Question input) { service.createReview(id,input); }

    @PutMapping("/reviews/{id}")
    void rate(@PathVariable long id,@RequestBody Rating input) { service.rate(id,input); }

    @DeleteMapping("/reviews/{id}")
    void removeReview(@PathVariable long id) { service.removeReview(id); }

    @ExceptionHandler(org.springframework.dao.DataIntegrityViolationException.class)
    ResponseEntity<Map<String,String>> conflict() {
        return ResponseEntity.status(409).body(Map.of("message","数据已发生变化，请刷新后重试"));
    }

    @ExceptionHandler({IllegalArgumentException.class,IllegalStateException.class,
            NoSuchElementException.class,HttpMessageNotReadableException.class})
    ResponseEntity<Map<String,String>> error(Exception e) {
        int code=e instanceof NoSuchElementException?404:e instanceof IllegalStateException?409:400;
        String message=code==404?"记录不存在，请刷新页面":
                e instanceof HttpMessageNotReadableException?"请求格式不正确":e.getMessage();
        return ResponseEntity.status(code).body(Map.of("message",message));
    }
}
