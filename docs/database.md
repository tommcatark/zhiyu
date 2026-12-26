# 知屿 2.1 数据库设计

## 连接和版本

本地默认使用 `jdbc:postgresql://localhost:5432/chirp`，所有项目表都在 `zhiyu` 架构下。数据库名可以调整，应用 SQL 显式指定架构名。用户需具备目标库连接权限及该架构内建表、维护表的权限。Flyway 禁用 clean，迁移脚本位于 [db/migration](../backend/src/main/resources/db/migration)。

- V1 定义 6 张业务表、索引及外键。
- V2 增加笔记版本、标题和问题的非空白检查、任务完成日期索引，仅在缺失时写入个人设置与主题。业务记录按实际操作创建。
- `flyway_schema_history` 保存迁移结果。升级时追加迁移，保留已应用脚本的内容和校验值。

- V3 位于 `backend/src/main/java/db/migration/V3__custom_topics.java`。升级时扩展主题与资料外键为整数，移除原有主题编号范围限制，添加图标、颜色和从 5 开始的独立序列。既有资料、主题编号和名称保留。升级前建议备份数据库，重启新版后端运行迁移。

- V4 使用标准化标题和链接的联合唯一约束。空链接视为相同。迁移保留已使用的动态主题编号，并避免序列分配已有编号。

- V5 为 `zhiyu.task` 增加 `content TEXT NOT NULL DEFAULT ''`。旧记录的学习内容默认为空。只修改正式任务表，跨库同步任务内容时需将相应中转表和字段映射同步更新。

- V6 将原 review 逐行复制到 review_card，按原资料编号生成稳定 UUID，核对数量后解除旧外键。旧表只保留为升级快照，工作区读写已改用新表。升级前请停止旧版写入、备份并同步更新两台主机，升级后不再用旧接口写入。
- 新复习数据中转需要单独配置 review_card 和 review_record，先同步资料与主题，再同步知识点及历史。请先确认两端旧资料编号及内容一致，勿直接用旧 review 表覆盖。PostgreSQL 更新卡片时自动增加 version 并刷新 update_time；历史按事件 UUID 去重。

- V7 新增三张问答表，将 conversation 的每条旧问答导入独立历史会话，保留原表。PostgreSQL 删除资料时解除引用，已保存的回答与原文快照仍会保留。
- 两台主机均需升级。中转时先同步主题、资料，再依次同步 chat_session、chat_message（按会话内 seq 顺序）、chat_citation，按 UUID 合并，保留源 update_time。新表使用带时区时间戳和更新触发器。归档保留所有消息；同一会话请避免两台机器同时编辑。中间库不会自动升级。

- V8 为 chat_message 增加 scope、document_id、topic_id、include_notes、scope_title。按原会话回填存量消息，PostgreSQL 更新触发器会刷新这些消息的 update_time。同步前请在两台主机和中转表补齐字段，按 UUID 更新已有行。历史消息的资料编号、主题编号和名称仅用于快照，不随来源删除而丢失。chat_session 中的设置代表最近一次提交的选择。

## 表与关联

| 表 | 主键及关键字段 | 约束与用途 |
| --- | --- | --- |
| profile | id、nickname | 单人工作区，id 固定为 1 |
| topic | id、name、color、icon | 4 固定为其他资料，其余主题可增删改，删除时在同一事务中转移资料 |
| document | id、topic_id、title、title_key、url、body、saved、notes、note_version | topic_id 关联主题。标题转为小写后与链接组合唯一。相同标题且都无链接也视为重复。每篇资料只有一份当前笔记 |
| task | id、title、content、document_id、planned_on、minutes、completed_on | 可不关联资料。同一资料同一天至多一项计划。完成日期为空表示未完成 |
| review_card | id、document_id、topic_id、question、weakness、answer、excerpt、source_title、status、stage、due_on、last_reviewed、version | 资料和主题可选，删除来源仅解除关联；按计划、掌握、归档管理 |
| review_record | id、card_id、question、action、before_stage、after_stage、before_due、after_due、rated_on、occurred_at | 操作历史。正式评分按卡片与业务日期唯一，其余操作 rated_on 为空 |
| conversation | id、question、answer、source、document_id、asked_at | 保留旧版单轮接口记录，V7 后新会话独立保存 |
| chat_session | id、title、scope、document_id、topic_id、include_notes、archived | 检索范围、笔记授权与归档 |
| chat_message | id、session_id、seq、request_id、question_id、content、status | 会话内序号唯一，请求编号唯一，保留中断记录 |
| chat_citation | id、message_id、ordinal、document_id、title、excerpt | 消息内编号唯一，原文快照可独立保留 |

`document.topic_id`、`task.planned_on`、`task.completed_on`、`review_card.due_on` 和 `conversation.document_id` 均有索引。任务的组合唯一索引以 document_id 开头。删除资料会级联删除相关计划和问答，笔记随资料一同删除。

工作区快照在只读可重复读事务中获取。笔记写入同时匹配资料 ID 和 note_version，成功时版本加一。版本冲突返回 409。外部模型调用不占用数据库事务。业务日期按上海时区记录，前端按浏览器本地日期展示今日计划。

## 旧版示例的可选归档

新版启动不会自动清除既有数据。升级自 2.0 且工作区仍为全套原始示例时，可在项目根目录通过 `tools/ArchiveStarter.java` 归档。使用 JDK 17，设置 `TEST_JDBC_DRIVER` 指向 PostgreSQL JDBC 驱动 JAR。该工具以本地文件 `backend/zhiyu-local.properties` 指定的本机数据库为目标。

```powershell
java "-Dfile.encoding=UTF-8" -cp $env:TEST_JDBC_DRIVER tools/ArchiveStarter.java
```

默认执行校验和回滚。只有确认目标为原始样例工作区，才可在命令末尾追加 `--archive`。工具核对正文、标题、备注、收藏、关联任务、日期、复习及问答后，将原始记录保存在 `zhiyu.legacy_starter_archive`，校验归档与原始行一致后移出活动表。已有此表或校验未通过，操作将失败并回滚。全新安装无需运行此工具。

可用以下只读查询查看存档数量。若要恢复，可在备份并检查主键、标题和日期冲突后，用 PostgreSQL 的 `jsonb_populate_recordset` 先还原资料，再还原任务。不可覆盖归档后新增的数据。

```sql
SELECT archived_at, jsonb_array_length(documents) AS docs,
       jsonb_array_length(tasks) AS tasks
FROM zhiyu.legacy_starter_archive;
```

工作区 JSON 便于阅读和导出，完整恢复仍需要 PostgreSQL 备份。
