package com.zhiyu;

import static org.junit.jupiter.api.Assertions.*;
import com.sun.net.httpserver.HttpServer;
import java.io.ByteArrayOutputStream;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.concurrent.atomic.AtomicReference;
import org.apache.pdfbox.pdmodel.*;
import org.apache.pdfbox.pdmodel.font.*;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockMultipartFile;

class KnowledgeTest {
    private final Models.Document item = new Models.Document(5,1,10,80,
            "线程池","原理","池中任务等待队列","", "测试",false,"提交任务有序执行",0);

    @Test void localMatchingUsesNotesOrDeclines(){
        var knowledge=new Knowledge("","","");
        assertFalse(knowledge.enabled());
        assertEquals("笔记摘录",knowledge.ask("有序执行",List.of(item)).source());
        assertNull(knowledge.ask("单调栈",List.of(item)).ref());
    }

    @Test void modelUsesExcerptAndFallsBackWhenUnavailable() throws Exception {
        var server=HttpServer.create(new InetSocketAddress("127.0.0.1",0),0);
        var received=new AtomicReference<String>();
        server.createContext("/chat",request->{
            received.set(new String(request.getRequestBody().readAllBytes(),StandardCharsets.UTF_8));
            var result="""
                {"choices":[{"message":{"content":"已经找到相关资料"}}]}
                """.getBytes(StandardCharsets.UTF_8);
            request.getResponseHeaders().set("Content-Type","application/json");
            request.sendResponseHeaders(200,result.length);
            try(var out=request.getResponseBody()){out.write(result);}
        });
        server.start();
        var knowledge=new Knowledge("http://127.0.0.1:"+server.getAddress().getPort()+"/chat","test","local-only");
        try {
            var result=knowledge.ask("等待队列",List.of(item));
            assertEquals("已经找到相关资料",result.text());
            assertEquals(item.id(),result.ref());
            assertTrue(received.get().contains(item.body()));
            assertFalse(received.get().contains(item.notes()));
        } finally {
            server.stop(0);
        }
        assertEquals(item.body(),knowledge.ask("等待队列",List.of(item)).text());
    }

    @Test void extractsPdfText() throws Exception {
        var bytes=new ByteArrayOutputStream();
        try(var pdf=new PDDocument()){
            var page=new PDPage();
            pdf.addPage(page);
            try(var contents=new PDPageContentStream(pdf,page)){
                contents.beginText();
                contents.setFont(new PDType1Font(Standard14Fonts.FontName.HELVETICA),12);
                contents.newLineAtOffset(36,720);
                contents.showText("Java concurrency");
                contents.endText();
            }
            pdf.save(bytes);
        }
        var file=new MockMultipartFile("file","notes.pdf","application/pdf",bytes.toByteArray());
        assertEquals("Java concurrency",new ImportController().extract(file).get("body"));
    }
}
