package com.zhiyu.chat;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.util.*;
import java.util.concurrent.CancellationException;
import java.util.function.Consumer;

@Component
class ModelGateway {
    private final ObjectMapper json;
    private final String url,key;
    final String model;
    volatile String last="尚未调用";
    ModelGateway(ObjectMapper json,@Value("${zhiyu.ai.url}") String url,
            @Value("${zhiyu.ai.model}") String model,@Value("${zhiyu.ai.key}") String key) {
        this.json=json;
        this.url=url.isBlank()?"https://api.deepseek.com/chat/completions":url;
        this.model=model.isBlank()?"deepseek-flash":model;
        this.key=key.strip();
    }
    boolean enabled(){return !key.isBlank();}

    static class ServiceError extends IOException { ServiceError(String message){super(message);} }
    static class Call {
        volatile boolean cancelled;
        volatile HttpURLConnection connection;
        void stop() {
            cancelled=true;
            var c=connection;
            if(c!=null) c.disconnect();
        }
        void check(){if(cancelled) throw new CancellationException();}
    }

    int stream(List<Map<String,String>> messages,Call call,Consumer<String> emit) throws IOException {
        call.check();
        var c=(HttpURLConnection)URI.create(url).toURL().openConnection();
        call.connection=c;
        try {
            c.setConnectTimeout(6000);
            c.setReadTimeout(45000);
            c.setInstanceFollowRedirects(false);
            c.setRequestMethod("POST");
            c.setRequestProperty("Content-Type","application/json");
            c.setRequestProperty("Authorization","Bearer "+key);
            c.setDoOutput(true);
            var body=new HashMap<String,Object>();
            body.put("model",model);
            body.put("messages",messages);
            body.put("stream",true);
            body.put("max_tokens",4096);
            if("api.deepseek.com".equals(c.getURL().getHost())) body.put("thinking",Map.of("type","disabled"));
            call.check();
            try(var out=c.getOutputStream()){out.write(json.writeValueAsBytes(body));}
            int status=c.getResponseCode();
            if(status!=200) {
                last=switch(status) {
                    case 401,403 -> "认证失败";
                    case 402 -> "余额不足";
                    case 429 -> "请求过于频繁";
                    default -> "模型服务异常";
                };
                throw new ServiceError(last);
            }
            boolean done=false,hasText=false;
            int tokens=0;
            try(var input=new BufferedReader(new InputStreamReader(c.getInputStream(),StandardCharsets.UTF_8))) {
                String line;
                while((line=input.readLine())!=null) {
                    call.check();
                    if(line.isBlank() || line.startsWith(":")) continue;
                    if(line.startsWith("data:")) line=line.substring(5).strip();
                    else if(!line.startsWith("{")) continue;
                    if("[DONE]".equals(line)) {done=true;break;}
                    var chunk=json.readTree(line);
                    tokens=chunk.at("/usage/total_tokens").asInt(tokens);
                    var choice=chunk.at("/choices/0");
                    String text=choice.at("/delta/content").asText("");
                    if(choice.has("message")) {
                        text=choice.at("/message/content").asText("");
                        done=true;
                    }
                    if(!text.isEmpty()) {emit.accept(text);hasText=true;}
                    if("length".equals(choice.path("finish_reason").asText())) throw new EOFException();
                }
            }
            if(!done || !hasText) throw new EOFException();
            last="调用成功";
            return tokens;
        } finally {
            call.connection=null;
            c.disconnect();
        }
    }
}
