# 知屿 · 个人学习与知识管理

知屿把技术资料、学习笔记、任务和复习卡片放在同一个个人工作区里。前端使用 React 19 和 Vite，后端使用 Java 17、Spring Boot 3.4、Spring JDBC 和 PostgreSQL。Flyway 负责数据库迁移。

![知屿学习概览](docs/overview.png)

## 可以做什么

- 收藏链接、粘贴正文，或从文字版 PDF、UTF-8 Markdown、TXT 中提取正文，检查后再保存。单个文件不超过 8 MB，PDF 最多 150 页，正文最多 35000 字符。不抓取网页、不保存上传的原始文件、不做图片 OCR。
- 自动归类，按关键词、收藏和任务完成情况推荐资料。主题名称可改。Ctrl+K 可搜索标题、正文、笔记和主题。
- 添加、编辑、删除学习计划。相同资料同一天只安排一次，支持完成与撤销。学习足迹按实际完成日期统计。
- 阅读时写笔记、制作复习卡。先尝试回答，再查看笔记或原文。掌握后延长间隔，忘记后回到次日复习。
- 在知识库提问并打开命中来源。问答历史保存在数据库，可查看最近 100 条或清空全部。设置中可以导出当前工作区 JSON，包含最近 100 条问答。
- 首次启动默认加入 12 篇入门资料和 3 项待办。不会在重启后重复插入。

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

将 backend/zhiyu-local.properties.example 复制为同目录的 zhiyu-local.properties，填写 JDBC 地址、用户名和密码。该文件已被 Git 忽略，不在应用资源目录内。也可不创建本机文件，改用环境变量 ZHIYU_DB_URL、ZHIYU_DB_USER、ZHIYU_DB_PASSWORD。远程 PostgreSQL 应按提供商要求使用 TLS，使用连接池时请确认它支持数据库迁移。

首次连接空架构会自动建表，脚本位于 backend/src/main/resources/db/migration。若希望从空白工作区开始，请在首次启动前设置 zhiyu.starter=false。对已初始化的数据库修改这个开关不会清空数据。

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
3. 前端在 frontend 下运行 npm ci、npm run dev，打开 http://127.0.0.1:5173/ 。Vite 将 /api 请求代理至 8820。若已生成 frontend/dist，Maven 打包时会把它放入 JAR 的静态资源目录。

## 可选模型

不配置时只在本地匹配资料和笔记，返回原文摘录和来源。填写以下三个后端环境变量后，系统会把问题和命中的一个资料片段发送给兼容 Chat Completions 的模型。模型不可用时回退到检索结果。请使用脱敏材料。

| 环境变量 | 含义 |
| --- | --- |
| ZHIYU_AI_URL | 包含 /chat/completions 的完整请求地址 |
| ZHIYU_AI_MODEL | 模型名称 |
| ZHIYU_AI_KEY | 后端密钥，不能写入前端或提交至 Git |

## 数据与接口

工作区使用 profile、topic、document、task、review、conversation 六张业务表。删除资料会同时删除关联任务、笔记、复习卡和相关问答。资料标题、非空链接和资料当天计划均有唯一约束。复习评分在事务中锁定对应卡片，防止并发重复推进。

| 路径 | 用途 |
| --- | --- |
| GET /api/workspace | 返回工作区和问答历史 |
| POST /api/import | 提取上传文件的标题和正文，不直接入库 |
| POST /api/documents | 添加资料并分类 |
| PUT、DELETE /api/documents/{id} | 修改或删除资料 |
| PUT /api/documents/{id}/bookmark | 设置收藏状态 |
| PUT /api/documents/{id}/notes | 保存笔记 |
| POST /api/tasks | 创建学习任务 |
| PUT、DELETE /api/tasks/{id} | 修改或删除任务 |
| PUT /api/tasks/{id}/completion | 完成或撤销任务 |
| PUT /api/profile | 更新昵称和学习主题 |
| POST /api/ask | 提问并保存问答 |
| DELETE /api/history | 清空所有问答 |
| POST、PUT、DELETE /api/reviews/{文档编号} | 创建复习卡、评分或移出复习 |

## 测试

- 后端在 backend 目录运行 `mvn test`，使用 H2 的 PostgreSQL 模式以及本机临时模拟模型服务，无需外部密钥。
- PostgreSQL 集成测试先构建 JAR，设置 TEST_JDBC_URL、TEST_DB_USER、TEST_DB_PASSWORD，地址须为本机专用测试库，格式如 `jdbc:postgresql://127.0.0.1:5432/zhiyu_test`。根目录执行 `node tests/postgres.mjs`，脚本在 18824 端口启动并重启应用，验证并发去重、评分互斥、数据持久化和关联删除。
- 浏览器测试必须单独使用一个启用了初始资料、无外部模型的空测试库，启动 JAR 时加 `--server.port=18820`。在 frontend 下运行 `npx playwright install chromium` 或将 CHROME_PATH 指向本机 Chrome。设置 ZHIYU_E2E=isolated 后运行 `npm run test:e2e`。测试会写入记录并清空问答，禁止使用个人工作区。
