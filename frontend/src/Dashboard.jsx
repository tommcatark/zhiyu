import { Loading, Pagination, useDocuments } from "./Pagination";
import { useState } from "react";
import {
  Bookmark,
  Clock3,
  Sparkles,
  RefreshCw,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Play,
  Plus,
  Activity,
  ListChecks,
  Check,
  PencilLine,
} from "lucide-react";
import {
  useApp,
  Tag,
  Art,
  Empty,
  IconButton,
  dateKey,
  glyph,
  pages,
  TopicIcon,
} from "./common";

export function Meta({ doc: d }) {
  return (
    <div className="meta">
      <Tag cat={d.cat} />
      <span className="match">
        <Sparkles />
        {d.score}% 匹配
      </span>
      <span className="time">
        <Clock3 />
        {d.min} 分钟
      </span>
    </div>
  );
}
function Article({ doc: d }) {
  const { show, star, scope } = useApp();
  return (
    <article className="article">
      <Art scene={d.cat} />
      <div className="copy">
        <Meta doc={d} />
        <h3>
          <button
            onClick={() =>
              show("read", { doc: d.id, openNotes: scope === "notes" })
            }
          >
            {d.title}
          </button>
        </h3>
        <p>{d.desc}</p>
      </div>
      <IconButton
        icon={Bookmark}
        label={d.saved ? "取消收藏" : "收藏"}
        className={d.saved ? "saved" : ""}
        onClick={() => star(d)}
      />
    </article>
  );
}
const scopes = { all: "全部资料", notes: "有笔记", reviews: "有复习卡" };

export function Feed() {
  const { page, filter, scope, setFilter, topicList, db, show, go } = useApp();
  const [sort, setSort] = useState(false);
  const result = useDocuments(
    {
      cat: filter,
      scope: page === 2 ? "saved" : scope,
      sort: sort ? "minutes" : page ? "newest" : "recommended",
    },
    db,
    page ? 12 : 4,
  );
  const { total = 0, items: shown = [] } = result.data ?? {};
  const Heading = page ? glyph[page] : Sparkles;
  return (
    <section className="feed">
      <div className="head">
        {page === 1 ? (
          <div className="libraryScopes" role="group" aria-label="资料筛选">
            {Object.entries(scopes).map(([key, label]) => (
              <button
                key={key}
                aria-pressed={scope === key}
                onClick={() => go(1, filter, key)}
              >
                {label}
                {scope === key && <span>{total}</span>}
              </button>
            ))}
          </div>
        ) : (
          <h2>
            <Heading />
            {page ? pages[page] + " · " + total : "推荐阅读"}
          </h2>
        )}
        {total <= 1 ? null : page === 0 && total > 4 ? (
          <button
            className="small"
            onClick={() =>
              result.select(
                result.data.page === result.data.pages
                  ? 1
                  : result.data.page + 1,
              )
            }
          >
            <RefreshCw />
            换一批
          </button>
        ) : (
          <button className="small" onClick={() => setSort(!sort)}>
            <Clock3 />
            {sort ? "恢复排序" : "用时最短"}
          </button>
        )}
      </div>
      <div className="filters">
        {[{ id: -1, name: "全部" }, ...topicList].map(({ id, name }) =>
          id === 4 &&
          !db.stats.some((t) => t.cat === 4) &&
          filter !== 4 ? null : (
            <button
              key={id}
              className={filter === id ? "on" : ""}
              onClick={() => setFilter(id)}
            >
              {name}
            </button>
          ),
        )}
      </div>
      {!result.data ? (
        <Loading result={result} />
      ) : total ? (
        <div className={"stack " + (page ? "library" : "")}>
          {shown.map((d) => (
            <Article key={d.id} doc={d} />
          ))}
        </div>
      ) : scope !== "all" ? (
        <div className="panel welcome">
          <Empty>
            <h3>
              {filter !== -1 && "这个主题下"}还没有
              {scope === "notes" ? "笔记" : "复习卡"}
            </h3>
            <p>
              {scope === "notes"
                ? "在阅读页写下学习笔记后，资料会出现在这里。"
                : "在阅读页制作复习卡后，资料会出现在这里。"}
            </p>
            <button className="plain" onClick={() => go(1)}>
              查看全部资料
            </button>
          </Empty>
        </div>
      ) : (
        <div className="panel welcome">
          <Empty>
            <h3>
              {filter !== -1
                ? "这个主题暂时没有资料"
                : page === 2
                  ? "还没有收藏"
                  : "从第一篇资料开始"}
            </h3>
            <p>
              {page === 2
                ? "在知识库中点击书签，即可在这里找到它。"
                : "导入 PDF、Markdown、TXT，或粘贴链接和正文。"}
            </p>
            <button
              className="plain"
              onClick={() => (page === 2 ? go(1) : show("add"))}
            >
              {page === 2 ? "浏览知识库" : "添加第一篇资料"}
            </button>
          </Empty>
        </div>
      )}
      {page !== 0 && total > 0 && (
        <Pagination result={result} onChange={() => window.scrollTo(0, 0)} />
      )}
      {total > 0 && (
        <p className="muted pad">匹配度根据标题和正文中的主题关键词估算</p>
      )}
    </section>
  );
}
function Banner() {
  const { daily, db, start, show } = useApp(),
    a = daily.filter((t) => !t.completedOn);
  const date = new Date(),
    h = date.getHours(),
    g =
      h < 6
        ? "凌晨好"
        : h < 11
          ? "早上好"
          : h < 14
            ? "中午好"
            : h < 18
              ? "下午好"
              : "晚上好";
  return (
    <section className="banner">
      <Art scene="banner" />
      <div className="date">
        <CalendarDays />
        {date.getMonth() + 1} 月 {date.getDate()} 日　星期
        {"日一二三四五六"[date.getDay()]}
      </div>
      <h2>
        {g}，{db.profile.name}
      </h2>
      <p>
        {a.length ? (
          <>
            今天还有 <strong>{a.length}</strong> 项学习任务，预计需要{" "}
            <strong>{a.reduce((s, t) => s + t.min, 0)}</strong> 分钟。
          </>
        ) : daily.length ? (
          "今日计划已完成，给自己放个小假吧。"
        ) : (
          "挑一个感兴趣的主题，开始今天的学习。"
        )}
      </p>
      {a.length ? (
        <button className="primary" onClick={() => start(a[0])}>
          <Play />
          继续学习
        </button>
      ) : (
        <button className="primary" onClick={() => show("task")}>
          <Plus />
          添加任务
        </button>
      )}
    </section>
  );
}
export function Tasks({ items, edit = false }) {
  const { show, start, toggle } = useApp();
  return items.map((t) => (
    <div key={t.id} className={"task " + (t.completedOn ? "done" : "")}>
      <button
        className="tick"
        aria-pressed={!!t.completedOn}
        aria-label={(t.completedOn ? "撤销完成 " : "完成任务 ") + t.title}
        onClick={() => toggle(t)}
      >
        {t.completedOn && <Check />}
      </button>
      <button
        className="taskText"
        aria-label={t.title}
        onClick={() => start(t)}
      >
        <span>{t.title}</span>
        {t.content?.trim() && (
          <small>{t.content.trim().replace(/\s+/g, " ").slice(0, 80)}</small>
        )}
      </button>
      <small>{t.min} 分钟</small>
      {edit && (
        <IconButton
          icon={PencilLine}
          label="编辑任务"
          onClick={() => show("task", { task: t.id })}
        />
      )}
    </div>
  ));
}
function Plan({ full = false, items, date }) {
  const { daily, today, go, show } = useApp();
  const tasks = items ?? daily;
  const n = tasks.filter((t) => t.completedOn).length;
  return (
    <section className="panel">
      <div className="head">
        <h2>
          <ListChecks />
          {date && date !== today ? date + " 的计划" : "今日计划"}
        </h2>
        <span className="badge">
          {n} / {tasks.length} 已完成
        </span>
      </div>
      <div className="progress">
        <div
          style={{ width: (tasks.length ? (100 * n) / tasks.length : 0) + "%" }}
        />
      </div>
      {full && !tasks.length && (
        <p className="plan-empty">这一天还没有学习任务</p>
      )}
      <Tasks items={tasks} edit={full} />
      {full || !tasks.length ? (
        <button className="plain more" onClick={() => show("task")}>
          <Plus />
          添加任务
        </button>
      ) : (
        <button className="plain more" onClick={() => go(3)}>
          查看全部计划
        </button>
      )}
    </section>
  );
}
function ReviewHint() {
  const { db, today, go } = useApp();
  const n = db.reviews.filter(
    (r) => r.status === "ACTIVE" && r.due <= today,
  ).length;
  const overdue = db.tasks.filter(
    (t) => !t.completedOn && t.date < today,
  ).length;
  if (!n && !overdue) return null;
  return (
    <section className="panel">
      <h2>
        <ListChecks />
        学习提醒
      </h2>
      {n > 0 && (
        <button className="plain more" onClick={() => go(5)}>
          {n} 张复习卡待回顾
        </button>
      )}
      {overdue > 0 && (
        <button className="plain more" onClick={() => go(3)}>
          {overdue} 项往日任务尚未完成
        </button>
      )}
    </section>
  );
}
function Heat() {
  const { db } = useApp();
  let cells = [],
    days = 0;
  for (let i = 118; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const dt = dateKey(d),
      count = db.tasks.filter((t) => t.completedOn === dt).length;
    if (count) days++;
    cells.push(
      <div
        key={dt}
        title={dt + " · " + count + " 项已完成"}
        className={"cell l" + Math.min(4, count)}
      />,
    );
  }
  return (
    <section className="panel">
      <div className="head">
        <h2>
          <Activity />
          学习足迹
        </h2>
        <span className="muted">近 17 周</span>
      </div>
      <div className="heat">{cells}</div>
      <div className="between muted pad" style={{ marginBottom: 0 }}>
        <span>
          期间学习 <b style={{ color: "var(--violet)" }}>{days}</b> 天
        </span>
        <div className="legend">
          少{" "}
          {[0, 1, 2, 3, 4].map((i) => (
            <i key={i} className={"cell l" + i} />
          ))}{" "}
          多
        </div>
      </div>
    </section>
  );
}
function shiftDay(key, offset) {
  // 按本地日历加减天数，避免 UTC 日期和本地日期不一致。
  const day = new Date(key + "T12:00:00");
  day.setDate(day.getDate() + offset);
  return dateKey(day);
}

function TaskCalendar({ groups }) {
  const { today, planDate, setPlanDate } = useApp();
  const anchor = planDate || today;
  const weekday = new Date(anchor + "T12:00:00").getDay();
  const monday = shiftDay(anchor, -((weekday + 6) % 7));
  return (
    <section className="panel task-calendar" aria-label="任务日历">
      <div className="date-toolbar">
        <div className="date-step">
          <button
            aria-label="前一天"
            title="前一天"
            onClick={() => setPlanDate(shiftDay(anchor, -1))}
          >
            <ChevronLeft />
          </button>
          <input
            type="date"
            aria-label="查看日期"
            value={planDate}
            onChange={(e) => setPlanDate(e.target.value)}
          />
          <button
            aria-label="后一天"
            title="后一天"
            onClick={() => setPlanDate(shiftDay(anchor, 1))}
          >
            <ChevronRight />
          </button>
        </div>
        <div className="date-modes">
          <button
            aria-pressed={planDate === today}
            onClick={() => setPlanDate(today)}
          >
            今天
          </button>
          <button aria-pressed={!planDate} onClick={() => setPlanDate("")}>
            全部日期
          </button>
        </div>
      </div>
      <div className="week-days">
        {Array.from("一二三四五六日", (name, i) => {
          const day = shiftDay(monday, i);
          const count = groups.get(day)?.length ?? 0;
          return (
            <button
              key={day}
              aria-current={day === today ? "date" : undefined}
              aria-pressed={day === planDate}
              aria-label={day + "，" + count + " 项任务"}
              onClick={() => setPlanDate(day)}
            >
              <span>{day === today ? "今天" : "周" + name}</span>
              <strong>{Number(day.slice(-2))}</strong>
              <small>{count ? count + " 项" : "—"}</small>
            </button>
          );
        })}
      </div>
    </section>
  );
}

export function Planner() {
  const { today, db, planDate } = useApp();
  const groups = new Map();
  for (const t of db.tasks) {
    if (!groups.has(t.date)) groups.set(t.date, []);
    groups.get(t.date).push(t);
  }
  const selected = planDate || today;
  return (
    <div className="columns">
      <div className="stack plan-days">
        <TaskCalendar groups={groups} />
        <Plan full items={groups.get(selected) ?? []} date={selected} />
        {!planDate &&
          [...groups.keys()]
            .filter((d) => d !== today)
            .sort()
            .map((d) => (
              <section className="panel" key={d}>
                <h2>
                  {d} · {d > today ? "待学习" : "往日计划"}
                </h2>
                <Tasks items={groups.get(d)} edit />
              </section>
            ))}
      </div>
      <div className="stack">
        <Heat />
        <TopicStats />
      </div>
    </div>
  );
}
function TopicStats() {
  const { db, topicMap, go } = useApp();
  const rows = db.stats
    .map((row) => ({ ...topicMap[row.cat], ...row }))
    .sort((a, b) => b.minutes - a.minutes || b.count - a.count);
  if (!rows.length) return null;
  return (
    <section className="panel">
      <div className="head">
        <h2>
          <Activity />
          主题统计
        </h2>
        <span className="muted">累计已完成</span>
      </div>
      <div className="topicStats">
        {rows.map((t) => (
          <button key={t.id} onClick={() => go(1, t.id)}>
            <TopicIcon topic={t} />
            <span title={t.name}>{t.name}</span>
            <small>{t.count} 篇</small>
            <strong>{t.minutes} 分钟</strong>
          </button>
        ))}
      </div>
    </section>
  );
}
function Overview() {
  const { db, go } = useApp();
  const items = [
    ["资料", db.total, 1],
    ["收藏", db.stats.reduce((n, t) => n + t.saved, 0), 2],
    ["笔记", db.stats.reduce((n, t) => n + t.notes, 0), 1, "notes"],
    ["复习卡", db.reviews.length, 5, "reviews"],
  ];
  return (
    <section className="panel counts" aria-label="知识统计">
      {items.map(([label, count, page, scope]) => (
        <button key={label} onClick={() => go(page, -1, scope)}>
          <b>{count}</b>
          <span>{label}</span>
        </button>
      ))}
    </section>
  );
}
export function Dashboard() {
  return (
    <>
      <Banner />
      <div className="columns">
        <Feed />
        <div className="rail">
          <Overview />
          <Plan />
          <ReviewHint />
          <div className="stack">
            <Heat />
            <TopicStats />
          </div>
        </div>
      </div>
    </>
  );
}
