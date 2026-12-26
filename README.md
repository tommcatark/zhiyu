# 知屿 2.1 · 个人学习与知识管理

知屿把技术资料、学习笔记、任务和复习卡片放在同一个个人工作区里。前端使用 React 19 和 Vite，后端使用 Java 17、Spring Boot 3.4、Spring JDBC 和 PostgreSQL。Flyway 负责数据库迁移。

![知屿学习概览](docs/overview.png)

## 可以做什么

- 收藏链接、粘贴正文，或从文字版 PDF、UTF-8 Markdown、TXT 中提取正文，检查后再保存。单个文件不超过 8 MB，PDF 最多 150 页，正文最多 35000 字符。不抓取网页、不保存上传的原始文件、不做图片 OCR。
- 自动归类，按关键词、收藏和任务完成情况推荐资料。侧栏的「管理主题」可新增、改名、配色、选图标或删除主题。删除时，资料转入「其他资料」。在学习概览和计划页查看每个主题的资料数及关联任务累计完成时长。
- 新增和编辑资料时，点击「放大编辑」可切换编辑与排版预览。Esc 收起编辑器并保留草稿，回到表单点击保存后写入数据库。阅读器自动处理长段落、章节、列表、引用、Markdown 表格与代码块，支持复制代码。原始正文可在编辑资料中查看。Ctrl+K 可搜索标题、正文、笔记和主题。
- 学习计划支持按日期查看、切换前后一天或查看全部日期。周历显示每日任务数，选定日期后新建任务会默认安排在该日。任务可填写多行学习内容，并搜索、关联或更换资料。点击任务查看详情，选择「去学习」打开资料。相同资料同一天只安排一次，支持完成与撤销。学习足迹按实际完成日期统计。
- 从复习中心、资料阅读页（支持选段）或任务详情添加知识点。同一篇资料可建多张卡，也可不关联资料。参考答案支持 Markdown、标注与代码块，无需输入作答。复习进度与今日计划独立。
- 在 AI 问答中新建、搜索、重命名或归档会话。支持多轮追问、停止、重新生成、引用定位和导出全部会话。资料阅读页可选段提问，回答可追加至笔记或加入复习。
- 初始工作区只有昵称和主题。资料、任务、笔记、问答和复习卡均由用户创建。首页按真实记录计算资料数、收藏数、含笔记的资料数和复习卡数。旧版升级和表结构见[数据库说明](docs/database.md)。
- 笔记自动保存时检查版本。同一篇资料在多个窗口编辑时，较旧的窗口会提示冲突，保留当前草稿供复制。请等到页面显示“已保存到数据库”再退出。

## 运行环境

默认只监听 127.0.0.1，适合单人本地使用。访问同一服务的客户端共享数据，没有登录和多用户隔离。请勿直接将服务暴露到公网。

准备 JDK 17、Node.js 22.12 或 24、Maven 3.9 和 PostgreSQL。Windows 的 build.ps1 在找不到 Maven 时会自动下载并校验。

```sh
git clone https://github.com/tommcatark/zhiyu.git
cd zhiyu
```

### 连接数据库

在目标 PostgreSQL 数据库中选择项目专用的 zhiyu 架构。应用账号需要连接数据库，并在该架构中创建和维护表。若账号没有建架构权限，由库所有者执行下面的 SQL，先将示例角色名替换为实际应用角色。

```sql
CREATE SCHEMA IF NOT EXISTS zhiyu;
GRANT USAGE, CREATE ON SCHEMA zhiyu TO zhiyu_app;
```

默认启动 `local`。在本机已创建的 PostgreSQL 数据库 `chirp` 上执行以下步骤。

1. 复制 `backend/zhiyu-local.properties.example` 为同目录的 `zhiyu-local.properties`。若已有此文件，请保留原配置。
2. 填写 `spring.datasource.username`、`spring.datasource.password`，核对 JDBC 地址 `jdbc:postgresql://localhost:5432/chirp`。可使用其他专用数据库。连接参数单独填写，不要将密码放进地址。
3. 启动后 Flyway 只在 `zhiyu` 架构中管理项目表。已有标准版本会按顺序升级至 V8，首次启动不会插入任何示例资料或任务。

| 环境 | 如何选择 | 数据库配置 |
| --- | --- | --- |
| 本机 | 默认，或 `SPRING_PROFILES_ACTIVE=local` | `SPRING_DATASOURCE_URL`、`SPRING_DATASOURCE_USERNAME`、`SPRING_DATASOURCE_PASSWORD` 优先于本机文件。本机模式忽略 `ZHIYU_DB_*` |
| 云端 | `SPRING_PROFILES_ACTIVE=cloud` | 只在该模式下使用 `ZHIYU_DB_URL`、`ZHIYU_DB_USER`、`ZHIYU_DB_PASSWORD`，不导入本机文件。若设置了标准的 `SPRING_DATASOURCE_*`，其优先级更高 |
| 自动测试 | `test` | 单元测试使用内存 H2，集成测试脚本显式传入隔离库 |

云端需要以 `jdbc:postgresql://` 开头的地址，并按数据库提供商要求配置 TLS。选择云端仅切换数据源，不会自动复制数据。不要提交本地配置、IDE 私人运行参数或密钥。

### 构建和启动

Windows PowerShell 在项目根目录执行以下命令。

```powershell
.\build.ps1
.\start.cmd
```

已构建的压缩包可跳过构建步骤，配置数据库后双击 start.cmd。其他系统可直接运行以下命令。

```sh
(cd frontend && npm ci && npm run build)
(cd backend && mvn clean package)
java -jar backend/target/zhiyu.jar
```

打开 [知屿](http://127.0.0.1:8820/)，按 Ctrl+C 停止。请先停止旧进程再重新构建 JAR。

### IntelliJ IDEA 开发

1. 用 IDEA 打开 backend/pom.xml，选择作为 Maven 项目加载，项目 SDK 选择 17。
2. 重新加载 Maven 项目，选择「知屿后端」运行配置，或直接运行 com.zhiyu.ZhiyuApplication。工作目录为 backend。JDBC 连接信息只放本机配置里。
3. 前端在 frontend 下运行 npm ci、npm run dev，打开 http://127.0.0.1:5174/ 。若端口已被占用，Vite 会报错并停止启动。Vite 将 /api 请求代理至 8820。若已生成 frontend/dist，Maven 打包时会把它放入 JAR 的静态资源目录。

## 可选模型

未配置密钥时，知识库问答按关键词显示原文及来源。配置后重启后端，新建对话可选择普通问答或知识库问答。普通问答仅发送本会话的问题和近期上下文。知识库模式还会发送命中的资料片段和选段，笔记需显式勾选。在同一会话中可以随时更改下一次提问的模式、主题、资料和笔记权限。发送后保存本轮设置，历史回答保留原标签。模式或检索范围变化后，不向模型发送此前的对话。请使用脱敏资料。

可在已忽略的 backend/zhiyu-local.properties 追加 zhiyu.ai.key=你的密钥，或设置下列后端环境变量。默认连接 [DeepSeek](https://api-docs.deepseek.com/zh-cn/)，仅需配置密钥。

| 环境变量 | 含义 |
| --- | --- |
| ZHIYU_AI_URL | 可选，默认 https://api.deepseek.com/chat/completions |
| ZHIYU_AI_MODEL | 可选，默认 deepseek-flash |
| ZHIYU_AI_KEY | 后端密钥，不能写入前端或提交至 Git |

## 数据与接口

[数据库设计和升级](docs/database.md) · [HTTP 接口说明](docs/api.md) · [验收结果](docs/acceptance.md)

工作区使用 profile、topic、document、task、review_card、review_record、conversation 七张业务表。删除资料同时移除关联任务、笔记和问答，保留复习卡和历史。资料仅在标题和链接都相同时判重。标题忽略大小写，未填链接的同名资料也会判重。每篇资料每天只能安排一次计划。复习评分在事务中锁定对应卡片，防止并发重复推进。

| 路径 | 用途 |
| --- | --- |
| GET /api/workspace/overview | 加载首页统计、计划、主题、复习与问答信息 |
| GET /api/workspace | 导出完整工作区和最近 100 条问答 |
| GET /api/documents | 分页查询资料摘要，支持主题、收藏、笔记、复习卡筛选和跨页搜索 |
| GET /api/documents/{id} | 读取指定资料的正文与笔记 |
| POST /api/import | 提取上传文件的标题和正文，不直接入库 |
| POST /api/documents | 添加资料并分类 |
| PUT、DELETE /api/documents/{id} | 修改或删除资料 |
| PUT /api/documents/{id}/bookmark | 设置收藏状态 |
| PUT /api/documents/{id}/notes | 保存笔记 |
| POST /api/tasks | 创建学习任务 |
| PUT、DELETE /api/tasks/{id} | 修改或删除任务 |
| PUT /api/tasks/{id}/completion | 完成或撤销任务 |
| PUT /api/profile | 更新昵称 |
| POST /api/topics、PUT 和 DELETE /api/topics/{id} | 新增、编辑和删除主题 |
| POST /api/ask | 提问并保存问答 |
| DELETE /api/history | 清空所有问答 |
| GET、POST、PUT /api/review-cards | 知识点管理、排期与复习历史，详见 docs/api.md |

## 测试

- 在 frontend 目录执行 `npm run build`，再执行 `node --test tests/library.cjs tests/reading.test.mjs`。分页测试使用模拟资料和本机浏览器，可用 CHROME_PATH 指定 Chrome，无需数据库。

- 后端在 backend 目录运行 `mvn test`，使用 H2 的 PostgreSQL 模式以及本机临时模拟模型服务，无需外部密钥。
- PostgreSQL 集成测试先构建 JAR，设置 TEST_JDBC_URL、TEST_DB_USER、TEST_DB_PASSWORD，地址须为本机专用测试库，格式如 `jdbc:postgresql://127.0.0.1:5432/zhiyu_test`。根目录执行 `node tests/postgres.mjs`，脚本在 18824 端口启动并重启应用，验证并发去重、评分互斥、数据持久化和关联删除。
- 浏览器测试需要空白的专用测试工作区，关闭外部模型。安装 Playwright Chromium 或设置 CHROME_PATH，另需设置 ZHIYU_E2E=isolated。沿用上一步的 TEST_JDBC_URL、TEST_DB_USER、TEST_DB_PASSWORD，设置 TEST_JDBC_DRIVER 为 PostgreSQL JDBC 驱动 JAR 的绝对路径。在 frontend 下执行 `npm run test:e2e -- --managed`。脚本在 18820 启动、重启和停止测试实例，并逐项比较 API 与 SQL。测试会修改昵称、删除测试资料、清空问答，严禁连接日常工作区。
