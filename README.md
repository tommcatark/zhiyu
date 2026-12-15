# 知屿 · 个人学习与知识管理

用知屿整理技术资料、保存学习笔记、制定每日计划，也可以向自己的知识库提问。前端使用 React 19 和 Vite，后端使用 Spring Boot 3.4.4 和 Java 17。

![知屿学习概览](docs/overview.png)

## 从源码启动

准备 JDK 17 和 Node.js 22.12 或 24。在 Windows PowerShell 中运行以下命令。首次构建会下载依赖，如果系统缺少 Maven，构建脚本会自动下载并校验。

```powershell
git clone https://github.com/tommcatark/zhiyu.git
cd zhiyu
.\build.ps1
.\start.cmd
```

在 macOS 或 Linux 上安装 Maven 3.9，在项目根目录执行以下命令。

```sh
(cd frontend && npm ci && npm run build)
(cd backend && mvn clean package)
java -jar backend/target/zhiyu.jar
```

浏览器打开 [知屿](http://127.0.0.1:8820/)，按 Ctrl+C 停止。构建完成后，Windows 用户可以直接双击 `start.cmd` 再次启动。服务默认只监听本机。当前没有登录或用户隔离，同一进程的所有浏览器窗口共享资料。

## 临时数据

所有修改只保存在后端进程内存中。刷新网页后仍然保留，重启服务后恢复初始状态。旧版浏览器数据不会自动导入。未接入数据库，也不会创建数据表。

默认载入 reading.json 中的 12 篇入门资料，并为当天安排 3 项待办。学习足迹按任务实际完成日期统计。要从空工作区开始，请在服务未启动时运行以下命令。

```powershell
.\start.cmd --zhiyu.starter=false
```

## 开发与构建

前端建议使用 Node.js 22.12 以上的长期支持版本或 Node.js 24。后端需要 JDK 17 和 Maven 3.9。可以将 backend/pom.xml 作为 Maven 工程导入开发工具。

- 在 frontend 中运行 `npm ci`、`npm run dev`。开发地址为 http://127.0.0.1:5173/ ，接口会代理到本机 8820 端口。
- 在 backend 中运行 `mvn spring-boot:run`，也可以直接启动 ZhiyuApplication。若已有 JAR 在运行，请先停止以释放端口。
- 在 backend 中运行 `mvn test` 检查资料、去重、问答、笔记和任务流程。
- 重新打包时先停止服务，在根目录用 PowerShell 执行 `.\build.ps1`。该脚本会安装前端依赖、构建静态文件并执行 Maven 测试和打包。若系统找不到 Maven，将从 Maven Central 下载 3.9.9，校验 SHA-512 后解压到项目的 .tools。
- 也可以手动在 frontend 下运行 `npm run build`，然后在 backend 下运行 `mvn clean package`。生成的文件为 backend/target/zhiyu.jar。

## 功能与接口

| 路径 | 用途 |
| --- | --- |
| GET /api/workspace | 返回资料、任务、个人设置和模型可用配置 |
| POST /api/documents | 添加资料并按关键词分类，检查重复标题与链接 |
| PUT /api/documents/{id}/bookmark | 传入 saved 布尔值以更新收藏 |
| PUT /api/documents/{id}/notes | 传入 notes 字符串以自动保存笔记 |
| DELETE /api/documents/{id} | 删除资料及关联任务 |
| POST /api/tasks | 新建计划，指定 title、date、min，可选 doc 资料编号 |
| PUT 或 DELETE /api/tasks/{id} | 修改或删除任务 |
| PUT /api/tasks/{id}/completion | 传入 done 布尔值以更新完成状态 |
| PUT /api/profile | 更新昵称和四个主题名称 |
| POST /api/ask | 传入 text 问题，获取内容、来源类型与资料编号 |

界面使用 Ctrl+K 搜索当前工作区。资料链接仅用于打开来源页，需粘贴正文才能分析正文。卡片分数根据关键词估算，主题重命名不清空原有分类。

## 可选大模型

默认问答只在资料和笔记中检索，返回相关原文。若要调用兼容 Chat Completions 的服务，在启动前为后端设置以下三个环境变量。

- ZHIYU_AI_URL 填写完整请求地址，包含 /chat/completions。
- ZHIYU_AI_MODEL 填写模型名。
- ZHIYU_AI_KEY 填写密钥，仅放在后端环境变量中。

三个变量均有值时，提问会将问题和匹配片段发往所配置的模型服务。若服务不可用，页面会改为显示原文。请使用公开或脱敏资料。
