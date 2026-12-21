import { useState } from "react";
import {
  Bookmark,
  Clock3,
  Sparkles,
  RefreshCw,
  CalendarDays,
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
  const { show, star } = useApp();
  return (
    <article className="article">
      <Art scene={d.cat} />
      <div className="copy">
        <Meta doc={d} />
        <h3>
          <button onClick={() => show("read", { doc: d.id })}>{d.title}</button>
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
export function Feed() {
  const { page, filter, setFilter, topicList, db, show, go } = useApp();
  const [sort, setSort] = useState(false),
    [offset, setOffset] = useState(0);
  let list = db.docs.filter(
    (x) => (filter === -1 || x.cat === filter) && (page !== 2 || x.saved),
  );
  if (sort) list.sort((a, b) => a.min - b.min);
  else if (page === 0) {
    const finished = new Set(
      db.tasks.filter((t) => t.completedOn).map((t) => t.doc),
    );
    const priority = (d) =>
      d.score + (d.saved ? 6 : 0) - (finished.has(d.id) ? 45 : 0);
    list.sort((a, b) => priority(b) - priority(a));
  }
  const shown = page
    ? list
    : list.slice(offset).concat(list.slice(0, offset)).slice(0, 4);
  const Heading = page ? glyph[page] : Sparkles;
  return (
    <section className="feed">
      <div className="head">
        <h2>
          <Heading />
          {page ? pages[page] + " · " + list.length : "推荐阅读"}
        </h2>
        {list.length <= 1 ? null : page === 0 && list.length > 4 ? (
          <button
            className="small"
            onClick={() => setOffset((offset + 4) % list.length)}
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
          !db.docs.some((d) => d.cat === 4) &&
          filter !== 4 ? null : (
            <button
              key={id}
              className={filter === id ? "on" : ""}
              onClick={() => {
                setFilter(id);
                setOffset(0);
              }}
            >
              {name}
            </button>
          ),
        )}
      </div>
      {list.length ? (
        <div className={"stack " + (page ? "library" : "")}>
          {shown.map((d) => (
            <Article key={d.id} doc={d} />
          ))}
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
      {list.length > 0 && (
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
      <button className="taskText" onClick={() => start(t)}>
        {t.title}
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
function Plan({ full = false }) {
  const { daily, go, show } = useApp();
  const n = daily.filter((t) => t.completedOn).length;
  return (
    <section className="panel">
      <div className="head">
        <h2>
          <ListChecks />
          今日计划
        </h2>
        <span className="badge">
          {n} / {daily.length} 已完成
        </span>
      </div>
      <div className="progress">
        <div
          style={{ width: (daily.length ? (100 * n) / daily.length : 0) + "%" }}
        />
      </div>
      <Tasks items={daily} edit={full} />
      {full || !daily.length ? (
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
  const n = db.reviews.filter((r) => r.due <= today).length;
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
export function Planner() {
  const { today, db } = useApp();
  const dates = [...new Set(db.tasks.map((t) => t.date))]
    .filter((d) => d !== today)
    .sort();
  return (
    <div className="columns">
      <div className="stack">
        <Plan full />
        {dates.map((d) => (
          <section className="panel" key={d}>
            <h2>
              {d} · {d > today ? "待学习" : "往日计划"}
            </h2>
            <Tasks items={db.tasks.filter((t) => t.date === d)} edit />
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
  const { db, topicList, go } = useApp();
  const byDoc = new Map(db.docs.map((doc) => [doc.id, doc.cat]));
  const stats = new Map(
    topicList.map((t) => [t.id, { ...t, count: 0, minutes: 0 }]),
  );
  for (const doc of db.docs) stats.get(doc.cat).count++;
  for (const t of db.tasks) {
    const row = stats.get(byDoc.get(t.doc));
    if (t.completedOn && row) row.minutes += t.min;
  }
  const rows = Array.from(stats.values())
    .filter((t) => t.count)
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
    ["资料", db.docs.length, 1],
    ["收藏", db.docs.filter((d) => d.saved).length, 2],
    ["笔记", db.docs.filter((d) => d.notes.trim()).length, 1],
    ["复习卡", db.reviews.length, 5],
  ];
  return (
    <section className="panel counts" aria-label="知识统计">
      {items.map(([label, count, page]) => (
        <button key={label} onClick={() => go(page)}>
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
