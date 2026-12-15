package com.zhiyu;

import java.io.IOException;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.util.Locale;
import java.util.Map;
import org.apache.pdfbox.Loader;
import org.apache.pdfbox.text.PDFTextStripper;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MaxUploadSizeExceededException;
import org.springframework.web.multipart.MultipartFile;

@RestController
class ImportController {
    @PostMapping("/api/import")
    Map<String,Object> extract(@RequestParam("file") MultipartFile file) {
        String name = file.getOriginalFilename();
        if (name==null || file.isEmpty()) throw new IllegalArgumentException("请选择有内容的文件");
        name=name.replace('\\','/');
        name=name.substring(name.lastIndexOf('/')+1);
        int dot=name.lastIndexOf('.');
        if(dot<1) throw new IllegalArgumentException("请上传 PDF、Markdown 或 TXT 文件");
        String title=name.substring(0,Math.min(dot,80));
        String text;
        try {
            text=switch(name.substring(dot+1).toLowerCase(Locale.ROOT)){
                case "txt","md","markdown" -> StandardCharsets.UTF_8.newDecoder()
                        .decode(ByteBuffer.wrap(file.getBytes())).toString();
                case "pdf" -> {
                    try(var pdf=Loader.loadPDF(file.getBytes())){
                        if(pdf.getNumberOfPages()>150 || pdf.isEncrypted())
                            throw new IllegalArgumentException("请使用不超过 150 页的未加密 PDF");
                        yield new PDFTextStripper().getText(pdf);
                    }
                }
                default -> throw new IllegalArgumentException("仅支持 PDF、Markdown 和 TXT");
            };
        } catch(IOException e){
            throw new IllegalArgumentException("无法读取文件，请确认 PDF 未加密或文本采用 UTF-8 编码");
        }
        text=text.replace("\uFEFF","").strip();
        if(text.isBlank() || text.indexOf(0)>=0) throw new IllegalArgumentException("未提取到有效文字，扫描件请先识别文字");
        if(text.length()>35000) throw new IllegalArgumentException("正文超过 35000 字符，请拆分文件");
        return Map.of("title",title,"body",text);
    }
}

@RestControllerAdvice
class UploadErrors {
    @ExceptionHandler(MaxUploadSizeExceededException.class)
    @ResponseStatus(HttpStatus.PAYLOAD_TOO_LARGE)
    Map<String,String> tooLarge() { return Map.of("message","请上传不超过 8 MB 的文件"); }

    @ExceptionHandler(IllegalArgumentException.class)
    @ResponseStatus(HttpStatus.BAD_REQUEST)
    Map<String,String> invalid(IllegalArgumentException e) {return Map.of("message",e.getMessage());}
}
