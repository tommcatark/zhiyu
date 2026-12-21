package com.zhiyu;

import org.springframework.web.bind.annotation.*;
import static com.zhiyu.Models.*;

@RestController
@RequestMapping("/api")
class WorkspaceController {
    private final WorkspaceService service;

    WorkspaceController(WorkspaceService service) { this.service=service; }

    @GetMapping("/workspace")
    Workspace workspace() { return service.snapshot(); }

    @GetMapping("/workspace/overview")
    Overview overview() { return service.overview(); }

    @GetMapping("/documents")
    DocumentPage documents(@RequestParam(defaultValue="1") int page,
                           @RequestParam(defaultValue="12") int size,
                           @RequestParam(defaultValue="-1") int cat,
                           @RequestParam(defaultValue="all") String scope,
                           @RequestParam(defaultValue="newest") String sort,
                           @RequestParam(defaultValue="") String q) {
        return service.documents(page,size,cat,scope,sort,q);
    }

    @GetMapping("/documents/{id}")
    Document document(@PathVariable long id) { return service.document(id); }

    @PostMapping("/documents")
    Document add(@RequestBody Material input) { return service.save(null,input); }

    @PutMapping("/documents/{id}")
    Document editDoc(@PathVariable long id,@RequestBody Material input) { return service.save(id,input); }

    @PutMapping("/documents/{id}/bookmark")
    void bookmark(@PathVariable long id,@RequestBody Mark input) {
        service.bookmark(id,input.saved());
    }

    @PutMapping("/documents/{id}/notes")
    Notes notes(@PathVariable long id,@RequestBody Notes input) {
        if (input.notes()==null) throw new IllegalArgumentException("缺少笔记字段");
        return service.notes(id,input.notes(),input.noteVersion());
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

    @PostMapping("/topics")
    Topic addTopic(@RequestBody TopicInput input) { return service.saveTopic(null, input); }

    @PutMapping("/topics/{id}")
    Topic editTopic(@PathVariable int id, @RequestBody TopicInput input) {
        return service.saveTopic(id, input);
    }

    @DeleteMapping("/topics/{id}")
    void deleteTopic(@PathVariable int id) { service.deleteTopic(id); }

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
}
