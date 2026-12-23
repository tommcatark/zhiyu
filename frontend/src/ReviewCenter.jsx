import { useState, useEffect } from "react";
import {
  Brain,
  Plus,
  BookOpen,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  History,
  Archive,
  PencilLine,
  Search,
  X,
  Lightbulb,
} from "lucide-react";
import { useApp, Tag, Empty } from "./common";
import { Loading, useRemote } from "./Pagination";
import { TextBlocks } from "./ReadingBlocks";
import { parseReading } from "./reading.mjs";
import "./review.css";

const api = "/review-cards";
const tabs = {
  due: "待复习",
  later: "计划中",
  mastered: "已掌握",
  all: "全部",
  archived: "已归档",
};
const events = {
  MISS: "没想起",
  HINT: "看提示才会",
  PASS: "独立答出",
  MASTER: "标记已掌握",
  ARCHIVE: "归档",
  RESTORE: "恢复复习",
  RESTART: "重新学习",
  RESCHEDULE: "调整日期",
};
const dayLabel = (c, today) =>
  c.status === "MASTERED"
    ? "已掌握"
    : c.status === "ARCHIVED"
      ? "已归档"
      : c.due === today
        ? "今天"
        : c.due < today
          ? "已逾期 · " + c.due
          : c.due;

function Pages({ data, select }) {
  if (!data || data.pages <= 1) return null;
  return (
    <div className="rc-pages">
      <button
        disabled={data.page <= 1}
        aria-label="上一页"
        onClick={() => select(data.page - 1)}
      >
        <ChevronLeft />
      </button>
      {data.page} / {data.pages}
      <button
        disabled={data.page === data.pages}
        aria-label="下一页"
        onClick={() => select(data.page + 1)}
      >
        <ChevronRight />
      </button>
    </div>
  );
}

function Records({ id }) {
  const { db } = useApp();
  const [page, setPage] = useState(1);
  const result = useRemote(api + "/" + id + "/records?page=" + page, db);
  if (!result.data) return <Loading result={result} />;
  return (
    <div className="rc-events">
      {!result.data.total && <p className="hint">还没有复习记录</p>}
      {result.data.items.map((event) => (
        <div key={event.id}>
          <span>
            {new Date(event.at).toLocaleDateString("zh-CN", {
              timeZone: "Asia/Shanghai",
            })}
          </span>
          <b>{events[event.action]}</b>
          <span>
            {["MASTER", "ARCHIVE"].includes(event.action)
              ? "暂停提醒"
              : "下次 " + event.afterDue}
          </span>
        </div>
      ))}
      <Pages data={result.data} select={setPage} />
    </div>
  );
}

function Reference({ card }) {
  const { db } = useApp();
  const fallback = useRemote(
    !card.answer.trim() && !card.excerpt.trim() && card.doc
      ? "/documents/" + card.doc
      : null,
    db,
  );
  if (card.doc && !card.answer.trim() && !card.excerpt.trim() && !fallback.data)
    return <Loading result={fallback} />;
  const text = card.answer.trim()
    ? card.answer
    : fallback.data?.notes || fallback.data?.body;
  return (
    <div className="rc-ref">
      {card.excerpt && (
        <>
          <h3>原文摘录</h3>
          <blockquote>{card.excerpt}</blockquote>
        </>
      )}
      {text ? (
        <>
          <h3>
            {card.answer.trim()
              ? "参考答案与学习笔记"
              : fallback.data.notes
                ? "原资料笔记"
                : "原资料正文"}
          </h3>
          <div className="read-prose">
            <TextBlocks blocks={parseReading(text).blocks} />
          </div>
        </>
      ) : (
        !card.excerpt && (
          <p className="hint">还没有参考内容，可以编辑知识点补充。</p>
        )
      )}
    </div>
  );
}

function Study({ card: c, after, back }) {
  const { show, mutate, today, notify } = useApp();
  const [visible, reveal] = useState(false),
    [history, setHistory] = useState(false),
    [scheduling, schedule] = useState(false),
    [busy, setBusy] = useState(false);
  const active = c.status === "ACTIVE",
    archived = c.status === "ARCHIVED";
  const due = active && c.due <= today && c.lastReviewed !== today;
  async function act(action, date) {
    if (busy) return;
    setBusy(true);
    try {
      await mutate(
        api + "/" + c.id + "/actions",
        "POST",
        {
          action,
          due: date,
          version: c.version,
          requestId: crypto.randomUUID(),
        },
        (saved) => {
          notify(
            saved.status === "ACTIVE"
              ? "下次复习 · " + saved.due
              : events[action] + "成功",
          );
          after(saved, action);
        },
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="panel rc-study">
      <div className="rc-line">
        <button className="rc-back" onClick={back}>
          <ChevronLeft />
          列表
        </button>
        {c.cat != null ? (
          <Tag cat={c.cat} />
        ) : (
          <span className="badge">独立知识点</span>
        )}
        <span className="hint">{dayLabel(c, today)}</span>
        {!archived && (
          <button
            className="plain rc-edit"
            onClick={() => show("review", { card: c })}
          >
            <PencilLine />
            编辑知识点
          </button>
        )}
      </div>
      <h2>{c.question}</h2>
      {c.weakness && (
        <div className="rc-weak">
          <strong>
            <Lightbulb />
            还没掌握的地方
          </strong>
          <p>{c.weakness}</p>
        </div>
      )}
      {c.doc ? (
        <button
          className="task-link"
          onClick={() => show("read", { doc: c.doc })}
        >
          <BookOpen />
          <span>{c.sourceTitle}</span>查看原资料
          <ChevronRight />
        </button>
      ) : (
        c.sourceTitle && <p className="hint">原资料已删除 · {c.sourceTitle}</p>
      )}
      <button
        className="outline rc-reveal"
        aria-expanded={visible}
        onClick={() => reveal(!visible)}
      >
        <BookOpen />
        {visible ? "收起参考答案" : "查看参考答案"}
      </button>
      {visible && <Reference card={c} />}
      {due ? (
        <div className="rc-grade">
          <h3>这次回忆得怎么样？</h3>
          <div>
            {["MISS", "HINT", "PASS"].map((action) => (
              <button disabled={busy} key={action} onClick={() => act(action)}>
                {events[action]}
              </button>
            ))}
          </div>
        </div>
      ) : (
        active && <p className="hint">下次评分在 {c.due}，现在可以提前学习。</p>
      )}
      <div className="rc-controls">
        {active && (
          <>
            <button disabled={busy} onClick={() => schedule(!scheduling)}>
              <CalendarDays />
              改期
            </button>
            <button disabled={busy} onClick={() => act("MASTER")}>
              <Check />
              标记已掌握
            </button>
          </>
        )}
        {c.status === "MASTERED" && (
          <button disabled={busy} onClick={() => act("RESTART")}>
            <RotateCcw />
            重新学习
          </button>
        )}
        {archived ? (
          <button disabled={busy} onClick={() => act("RESTORE")}>
            <RotateCcw />
            恢复复习
          </button>
        ) : (
          <button disabled={busy} onClick={() => act("ARCHIVE")}>
            <Archive />
            归档
          </button>
        )}
      </div>
      {scheduling && (
        <form
          className="rc-line"
          onSubmit={(e) => {
            e.preventDefault();
            act("RESCHEDULE", e.currentTarget.elements.due.value);
          }}
        >
          <input
            type="date"
            aria-label="下次复习日期"
            name="due"
            min={today}
            defaultValue={c.due < today ? today : c.due}
            required
          />
          <button disabled={busy} className="outline">
            确认改期
          </button>
        </form>
      )}
      <button
        className="plain more"
        aria-expanded={history}
        onClick={() => setHistory(!history)}
      >
        <History />
        复习历史
      </button>
      {history && <Records id={c.id} />}
    </section>
  );
}

export function ReviewCenter() {
  const { db, show, today, topicList, reviewDoc, setReviewDoc, scope } =
    useApp();
  const [mode, setMode] = useState(
    reviewDoc || scope === "reviews" ? "all" : "due",
  );
  const [q, setQ] = useState(""),
    [query, setQuery] = useState(""),
    [cat, setCat] = useState(""),
    [date, setDate] = useState(""),
    [page, setPage] = useState(1),
    [picked, pick] = useState(null);
  useEffect(() => {
    const timer = setTimeout(() => {
      setQuery(q.trim());
      setPage(1);
    }, 220);
    return () => clearTimeout(timer);
  }, [q]);
  useEffect(() => {
    if (reviewDoc) {
      setMode("all");
      pick(null);
      setPage(1);
    }
  }, [reviewDoc]);
  const params = new URLSearchParams({ scope: mode, q: query, page });
  if (cat) params.set("cat", cat);
  if (date) params.set("date", date);
  if (reviewDoc) params.set("doc", reviewDoc);
  const result = useRemote(api + "?" + params, db),
    list = result.data;
  const selected = list?.items.find((x) => x.id === picked) || list?.items[0];
  const detail = useRemote(selected ? api + "/" + selected.id : null, db);
  const count = db.reviews.filter(
    (r) => r.status === "ACTIVE" && r.due <= today,
  ).length;
  function reset() {
    setPage(1);
    pick(null);
  }
  function switchMode(m) {
    reset();
    setMode(m);
    setDate("");
  }
  function after(card, action) {
    if (action === "RESTORE" || action === "RESTART") {
      switchMode(card.due <= today ? "due" : "later");
    } else if (["MISS", "HINT", "PASS"].includes(action)) {
      const index = list.items.findIndex((x) => x.id === card.id);
      pick(list.items[index + 1]?.id ?? null);
    } else pick(null);
  }
  function added(card) {
    setReviewDoc(null);
    setCat("");
    setQ("");
    setQuery("");
    switchMode(card.due <= today ? "due" : "later");
  }
  const restricted = q || date || cat || reviewDoc;
  return (
    <div className="rc">
      <div className="rc-head">
        <div>
          <Brain />
          <strong>待复习 {count} 项</strong>
          <span>含往日未复习的知识点</span>
        </div>
        <button
          className="primary"
          onClick={() => show("review", { onSaved: added })}
        >
          <Plus />
          新增知识点
        </button>
      </div>
      <div className="rc-tabs">
        {Object.entries(tabs).map(([key, label]) => (
          <button
            key={key}
            aria-pressed={mode === key}
            onClick={() => switchMode(key)}
          >
            {label}
          </button>
        ))}
      </div>
      <div className="rc-filters">
        <label>
          <Search />
          <input
            type="search"
            aria-label="搜索知识点"
            value={q}
            maxLength={200}
            placeholder="搜索当前分组的问题或薄弱点"
            onChange={(e) => {
              setQ(e.target.value);
              reset();
            }}
          />
        </label>
        <select
          aria-label="筛选主题"
          value={cat}
          onChange={(e) => {
            setCat(e.target.value);
            reset();
          }}
        >
          <option value="">全部主题</option>
          {topicList.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </select>
        {["all", "due", "later"].includes(mode) && (
          <input
            type="date"
            aria-label="按复习日期筛选"
            value={date}
            onChange={(e) => {
              setDate(e.target.value);
              reset();
            }}
          />
        )}
        {restricted && (
          <button
            className="plain"
            onClick={() => {
              setReviewDoc(null);
              setDate("");
              setCat("");
              setQ("");
              setQuery("");
              reset();
            }}
          >
            <X />
            {reviewDoc ? "取消资料筛选" : "重置筛选"}
          </button>
        )}
      </div>
      {!list ? (
        <Loading result={result} />
      ) : !list.total ? (
        <section className="panel">
          <Empty>
            {restricted
              ? "没有符合条件的知识点"
              : mode === "due"
                ? count
                  ? "暂无匹配项"
                  : "今天没有待复习的知识点"
                : "这个分组暂时没有知识点"}
            {mode !== "all" && (
              <button className="plain" onClick={() => switchMode("all")}>
                查看全部知识点
              </button>
            )}
          </Empty>
        </section>
      ) : (
        <div
          className={
            "rc-grid" + (picked && selected?.id === picked ? " rc-open" : "")
          }
        >
          <section className="panel rc-list">
            <div className="between">
              <strong>{tabs[mode]}</strong>
              <span className="hint">{list.total} 项</span>
            </div>
            {list.items.map((item) => (
              <button
                key={item.id}
                aria-pressed={selected?.id === item.id}
                onClick={() => pick(item.id)}
              >
                <b>{item.question}</b>
                <small>{dayLabel(item, today)}</small>
              </button>
            ))}
            <Pages
              data={list}
              select={(n) => {
                setPage(n);
                pick(null);
              }}
            />
          </section>
          {detail.data ? (
            <Study
              card={detail.data}
              key={detail.data.id}
              after={after}
              back={() => pick(null)}
            />
          ) : (
            <Loading result={detail} />
          )}
        </div>
      )}
    </div>
  );
}
