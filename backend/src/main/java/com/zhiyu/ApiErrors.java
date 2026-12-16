package com.zhiyu;

import java.util.Map;
import java.util.NoSuchElementException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataAccessException;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.transaction.CannotCreateTransactionException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;
import org.springframework.web.multipart.MaxUploadSizeExceededException;
import org.springframework.web.multipart.support.MissingServletRequestPartException;

@RestControllerAdvice
class ApiErrors {
    private static final Logger log = LoggerFactory.getLogger(ApiErrors.class);

    private ResponseEntity<Map<String, String>> error(int status, String message) {
        return ResponseEntity.status(status).body(Map.of("message", message));
    }

    @ExceptionHandler(IllegalArgumentException.class)
    ResponseEntity<?> invalid(IllegalArgumentException e) { return error(400, e.getMessage()); }

    @ExceptionHandler({MethodArgumentTypeMismatchException.class, HttpMessageNotReadableException.class,
            MissingServletRequestPartException.class})
    ResponseEntity<?> malformed() { return error(400, "请求格式不正确，请检查参数和文件"); }

    @ExceptionHandler(NoSuchElementException.class)
    ResponseEntity<?> missing() { return error(404, "记录不存在，请刷新页面"); }

    @ExceptionHandler(IllegalStateException.class)
    ResponseEntity<?> conflict(IllegalStateException e) { return error(409, e.getMessage()); }

    @ExceptionHandler(DataIntegrityViolationException.class)
    ResponseEntity<?> changed() { return error(409, "数据已发生变化，请刷新后重试"); }

    @ExceptionHandler(MaxUploadSizeExceededException.class)
    ResponseEntity<?> tooLarge() { return error(413, "请上传不超过 8 MB 的文件"); }

    @ExceptionHandler({CannotCreateTransactionException.class, DataAccessException.class})
    ResponseEntity<?> storage(Exception e) {
        log.error("工作区数据库操作失败，异常类型 {}", e.getClass().getSimpleName());
        return error(503, "数据库暂时不可用，请检查 PostgreSQL 连接后重试");
    }
}
