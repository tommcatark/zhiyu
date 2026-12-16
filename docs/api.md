# 知屿 2.1 HTTP 接口

服务默认位于 `http://127.0.0.1:8820`。以下路径都以 `/api` 开头。开发服务器 5173 将该前缀代理到 8820。生产构建由 Spring Boot 同源提供静态页面。应用仅限本机单人使用，没有用户登录与租户隔离。

除文件解析外，请求体为 UTF-8 JSON。成功返回 HTTP 200，读取或保存时返回下表指定的 JSON，其他成功操作可返回空响应。日期使用 `YYYY-MM-DD`。客户端读取工作区后使用真实记录的 id，不能假定编号连续。

| 方法和路径 | 输入 | 结果 |
| --- | --- | --- |
| GET /workspace | 无 | profile、docs、tasks、reviews、history、aiEnabled |
| POST /import | multipart/form-data，字段 file | title、body。仅预览，确认后再提交资料 |
| POST /documents | title、body、url、cat | 新建的资料，含 id 和 noteVersion |
| PUT /documents/{id} | 同上 | 更新后的资料，保留收藏和笔记 |
| PUT /documents/{id}/notes | notes、noteVersion | notes 和递增后的 noteVersion |
| PUT /documents/{id}/bookmark | saved 布尔值 | 更新收藏状态 |
| DELETE /documents/{id} | 无 | 删除资料及其关联记录 |
| POST /tasks | title、doc、date、min | 创建的计划，doc 可为空 |
| PUT /tasks/{id} | 同上 | 更新后的计划 |
| PUT /tasks/{id}/completion | done 布尔值 | 完成或撤销 |
| DELETE /tasks/{id} | 无 | 移除计划 |
| PUT /profile | name、topics | 昵称最多 8 字，四个主题各最多 9 字，不能重复 |
| POST /reviews/{id} | text | 为资料创建复习卡，路径参数是资料 ID |
| PUT /reviews/{id} | remembered 布尔值 | 评分并排期，未到期返回 409 |
| DELETE /reviews/{id} | 无 | 仅移出复习 |
| POST /ask | text | text、ref、source，ref 指向命中资料 |
| DELETE /history | 无 | 清空全部问答历史 |

## 保存资料和笔记

资料标题最多 80 个字符，正文最多 35000 个字符，链接可留空。cat 为 -1 时自动分类，0 至 4 指定主题。向 `POST /api/documents` 发送以下内容。

```json
{"title":"线程池调优","body":"先观察队列长度和拒绝次数。","url":"","cat":-1}
```

使用响应中的 id 请求 `PUT /api/documents/{id}/notes`。下例假设当前版本为 0。笔记上限为 8000 个字符。

```json
{"notes":"补充一次排查记录","noteVersion":0}
```

成功时服务端返回新版本号。下一次写入需传入这个新值。遇到版本冲突要先保存草稿并重新获取当前笔记，再由用户合并。

## 失败处理

常见业务错误返回 JSON，前端读取 `message`。例如 `{"message":"已收录相同标题或链接"}`。

| 状态 | 场景 |
| --- | --- |
| 400 | 参数类型、范围、请求格式、文件内容或格式不合法 |
| 404 | 资料、计划或复习卡不存在 |
| 409 | 重复标题、重复链接、重复计划、笔记版本冲突、重复评分 |
| 413 | 上传超过 8 MB |
| 503 | 数据库暂时无法使用，恢复后可重试读取，写入前先核实是否已生效 |

本地问答按关键词检索资料和笔记。外部模型配置齐全时，仅发送问题及命中片段。模型不可用时返回本地摘录。
