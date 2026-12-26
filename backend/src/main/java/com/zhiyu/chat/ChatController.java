package com.zhiyu.chat;

import java.util.*;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;
import static com.zhiyu.chat.ChatRepository.*;

@RestController
@RequestMapping("/api/chat")
class ChatController {
    private final ChatService service;
    private final ChatRepository repo;
    private final ModelGateway gateway;
    ChatController(ChatService service,ChatRepository repo,ModelGateway gateway) {
        this.service=service;this.repo=repo;this.gateway=gateway;
    }
    @GetMapping("/capabilities") Map<String,Object> capabilities() {
        return Map.of("enabled",gateway.enabled(),"model",gateway.model,"last",gateway.last);
    }
    @GetMapping("/sessions") List<Map<String,Object>> sessions(){return repo.sessions();}
    @PostMapping("/sessions") UUID create(@RequestBody Setup in){return repo.create(in);}
    @PatchMapping("/sessions/{id}") void change(@PathVariable UUID id,@RequestBody Change patch){repo.change(id,patch);}
    @GetMapping("/sessions/{id}/messages")
    List<Map<String,Object>> messages(@PathVariable UUID id,@RequestParam(defaultValue="2147483647") int before){
        return repo.messages(id,before);
    }
    @PostMapping(value="/sessions/{id}/messages",produces="text/event-stream")
    SseEmitter ask(@PathVariable UUID id,@RequestBody Prompt in){return service.start(id,in);}
    @PostMapping("/requests/{id}/cancel") void cancel(@PathVariable UUID id){service.cancel(id);}
    @GetMapping("/export") Map<String,Object> export(){return repo.export();}
}
