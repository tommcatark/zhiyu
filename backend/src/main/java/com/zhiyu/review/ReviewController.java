package com.zhiyu.review;

import java.time.LocalDate;
import java.util.UUID;
import org.springframework.web.bind.annotation.*;
import static com.zhiyu.review.ReviewModels.*;

@RestController
@RequestMapping("/api/review-cards")
class ReviewController {
    private final ReviewService service;
    ReviewController(ReviewService service){this.service=service;}

    @GetMapping
    Page<Summary> list(@RequestParam(defaultValue="all") String scope,@RequestParam(defaultValue="") String q,
            @RequestParam(required=false) Integer cat,@RequestParam(required=false) Long doc,
            @RequestParam(required=false) LocalDate date,@RequestParam(defaultValue="1") int page){
        return service.list(scope,q,cat,doc,date,page);
    }
    @GetMapping("/{id}") Card get(@PathVariable UUID id){return service.get(id);}
    @PostMapping Card create(@RequestBody Input input){return service.save(null,input);}
    @PutMapping("/{id}") Card update(@PathVariable UUID id,@RequestBody Input input){return service.save(id,input);}
    @PostMapping("/{id}/actions") Card act(@PathVariable UUID id,@RequestBody Action action){return service.act(id,action);}
    @GetMapping("/{id}/records") Page<Event> history(@PathVariable UUID id,@RequestParam(defaultValue="1") int page){
        return service.history(id,page);
    }
    @GetMapping("/export") Backup export(){return service.backup();}
}
