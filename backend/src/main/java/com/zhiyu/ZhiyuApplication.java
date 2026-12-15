package com.zhiyu;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.time.Clock;
import java.time.ZoneId;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.context.annotation.Bean;

@SpringBootApplication
public class ZhiyuApplication {
    @Bean
    Clock clock() {
        return Clock.system(ZoneId.of("Asia/Shanghai"));
    }

    @Bean
    ApplicationRunner initialize(WorkspaceService service, ObjectMapper mapper,
                                 @Value("${zhiyu.starter}") boolean starter) {
        return args -> service.initialize(starter,mapper);
    }

    public static void main(String[] args) {
        SpringApplication.run(ZhiyuApplication.class, args);
    }
}
