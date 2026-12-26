# 知屿 2.1 HTTP 接口

服务默认位于 `http://127.0.0.1:8820`。以下路径都以 `/api` 开头。开发服务器 5174 将该前缀代理到 8820。生产构建由 Spring Boot 同源提供静态页面。应用仅限本机单人使用，没有用户登录与租户隔离。

除文件解析外，请求体为 UTF-8 JSON。成功返回 HTTP 200，读取或保存时返回下表指定的 JSON，其他成功操作可返回空响应。日期使用 `YYYY-MM-DD`。客户端读取工作区后使用真实记录的 id，不能假定编号连续。

| 方法和路径 | 输入 | 结果 |
| --- | --- | --- |
| GET /workspace/overview | 无 | 工作区概览，含主题统计 stats、计划、复习、问答记录、引用标题和建议，不含资料正文 |
| GET /workspace | 无 | 完整快照，仅用于导出和兼容旧版客户端 |
| GET /documents | page、size、scope、cat、sort、q | items 为当前页摘要，另含 total、page、size、pages |
| GET /documents/{id} | 资料 ID | 完整资料，含正文、笔记和版本号 |
| POST /import | multipart/form-data，字段 file | title、body。仅预览，确认后再提交资料 |
| POST /documents | title、body、url、cat | 新建的资料，含 id 和 noteVersion |
| PUT /documents/{id} | 同上 | 更新后的资料，保留收藏和笔记 |
| PUT /documents/{id}/notes | notes、noteVersion | notes 和递增后的 noteVersion |
| PUT /documents/{id}/bookmark | saved 布尔值 | 更新收藏状态 |
| DELETE /documents/{id} | 无 | 删除资料及其关联记录，保留复习卡和复习历史，解除卡片与资料的关联 |
| POST /tasks | title、doc、date、min、content | doc 可为空。content 为选填纯文本，最多 8000 字符，保留换行。返回任务含 content 和关联资料标题 docTitle |
| PUT /tasks/{id} | 同上 | content 省略或传 null 时保留原文，传空字符串清空。doc 传 null 可取消关联 |
| PUT /tasks/{id}/completion | done 布尔值 | 完成或撤销 |
| DELETE /tasks/{id} | 无 | 移除计划 |
| PUT /profile | name | 昵称最多 8 字。兼容同数量的旧版 topics 名称数组 |
| POST /topics、PUT /topics/{id} | name、color、icon | 新增或更新，返回含 id 的主题。名称 1 至 24 字符，忽略大小写去重。颜色为 #RRGGBB |
| DELETE /topics/{id} | 无 | 资料转至「其他资料」，保留笔记和关联记录 |

工作区的 topics 按 id 排列，含系统主题 4。profile.topics 是不含系统主题的名称列表，不能用作编号。icon 可选 folder、book、brain、coffee、code、layers、globe、music、pen、flask、chart、star。
| GET /review-cards | scope、cat、doc、date、q、page | 按到期日和 UUID 分页，每页 12 项。scope 支持 due、later、mastered、all（默认，不含归档）、archived。日期筛选只查询进行中的知识点。 |
| POST /review-cards | question、weakness、answer、excerpt、doc、topic、due | 仅问题必填（240 字符）。薄弱点、答案、摘录分别上限 2000、35000、8000。首次复习默认上海当天。 |
| GET /review-cards/{id} | 卡片 UUID | 详情，关联资料可为空 |
| PUT /review-cards/{id} | 完整可编辑内容、version | 修改正文与关联。改期单独提交 |
| POST /review-cards/{id}/actions | action、requestId（UUID）、version、due（改期时） | MISS、HINT、PASS、MASTER、RESTART、ARCHIVE、RESTORE、RESCHEDULE。正式评分同卡每天一次，过期版本返回 409。 |
| GET /review-cards/{id}/records | page | 分页查看复习记录 |
| GET /review-cards/export | 无 | 全部知识点（含归档）与复习记录 |
| POST /ask | text | text、ref、source，ref 指向命中资料 |
| DELETE /history | 无 | 清空旧版单轮记录，不影响新版会话 |

## 资料分页

知识库默认从第 1 页起，每页 12 条，支持 24 和 48 条。首页推荐使用 4 条。页码超出范围时返回最后一页，空结果的页码和总页数均为 1。摘要包含 id、cat、min、score、title、desc 和 saved。

- scope 可选 all、saved、notes、reviews，默认 all。cat 默认 -1 表示全部主题。
- sort 可选 newest、minutes、recommended，默认按 id 倒序，同分按 id 倒序。
- q 是最长 200 字的关键词，按字面值在标题、摘要、正文、笔记及主题中查找。
- 例如 `GET /api/documents?page=2&size=12&scope=notes&cat=1&sort=minutes`。

## 保存资料和笔记

资料标题最多 80 个字符，正文最多 35000 个字符，链接可留空。cat 为 -1 时自动分类，其他值使用 topics 返回的有效 id 指定主题。向 `POST /api/documents` 发送以下内容。

```json
{"title":"线程池调优","body":"先观察队列长度和拒绝次数。","url":"","cat":-1}
```

使用响应中的 id 请求 `PUT /api/documents/{id}/notes`。下例假设当前版本为 0。笔记上限为 8000 个字符。

```json
{"notes":"补充一次排查记录","noteVersion":0}
```

成功时服务端返回新版本号。下一次写入需传入这个新值。遇到版本冲突要先保存草稿并重新获取当前笔记，再由用户合并。

## 失败处理

常见业务错误返回 JSON，前端读取 `message`。例如 `{"message":"已收录标题和链接都相同的资料"}`。同名不同链接、同链接不同标题都可保存。标题忽略大小写，两个空链接视为相同。

| 状态 | 场景 |
| --- | --- |
| 400 | 参数类型、范围、请求格式、文件内容或格式不合法 |
| 404 | 资料、计划或复习卡不存在 |
| 409 | 资料标题和链接组合重复、重复计划、笔记版本冲突、重复评分 |
| 413 | 上传超过 8 MB |
| 503 | 数据库暂时无法使用，恢复后可重试读取，写入前先核实是否已生效 |

本地问答按关键词检索资料和笔记。外部模型配置齐全时，仅发送问题及命中片段。模型不可用时返回本地摘录。

## 多轮问答

每次提问分别记录问题和回答的范围快照。模式、资料、主题或笔记权限变更时，历史记录仍显示，后端只读取最近连续相同范围内的上下文。

新前端使用 /api/chat 下的接口，旧版 /api/ask 与 /api/history 只处理旧版记录。新版会话独立加载，导出 JSON 的 chat 包含已归档会话。

| 路径 | 行为 |
|---|---|
| GET /api/chat/capabilities | 模型配置状态、模型名称及本进程最近调用结果 |
| GET /api/chat/sessions | 按最近更新排序，包含归档 |
| POST /api/chat/sessions | title、scope（ALL、GENERAL、TOPIC、DOC）。TOPIC 传 topic，DOC 传 doc，可选 notes，默认关闭。返回 UUID |
| PATCH /api/chat/sessions/{id} | title 或 archived |
| GET /api/chat/sessions/{id}/messages | 可选 before（不含该序号），最多 40 条，按升序返回，refs 为引用 |
| POST /api/chat/sessions/{id}/messages | requestId 为唯一 UUID。text 最长 4000 字，DOC 可带 selection（最多 3000 字）。可带 range 对象（scope、doc、topic、notes，校验规则同创建会话）。省略 range 时沿用会话最近一次设置。重新生成时 retry 为原问题 UUID，使用当前范围，仅在指向原资料时沿用选段。SSE 的 data 包含 type 和 data，事件为 start、delta、done 或 failed。完成后重新加载消息以获取状态与引用 |
| POST /api/chat/requests/{id}/cancel | 按 requestId 请求停止 |
| GET /api/chat/export | sessions、messages、citations 的一致性快照 |
