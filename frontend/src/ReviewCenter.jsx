import { Loading, useRemote } from "./Pagination";
import { useState } from "react";
import { Brain, CalendarDays, Check, RotateCcw, BookOpen } from "lucide-react";
import { useApp, Tag, Empty } from "./common";

export function ReviewCenter() {
  const { db, show, mutate, notify, today, go } = useApp();
  const [visible, setVisible] = useState(null);
  const due = db.reviews.filter((r) => r.due <= today);
  const later = db.reviews.filter((r) => r.due > today);
  const active = due[0],
    detail = useRemote(active ? "/documents/" + active.doc : null, db),
    doc = detail.data;
  function grade(remembered) {
    mutate("/reviews/" + doc.id, "PUT", { remembered }, () => {
      setVisible(null);
      notify(remembered ? "本次复习已完成" : "已安排明天再练");
    });
  }
  return (
    <div className="columns">
      <section className="panel">
        <div className="head">
          <h2>
            <Brain />
            今日复习
          </h2>
          <span className="badge">{due.length} 张待复习</span>
        </div>
        {active && !doc ? (
          <Loading result={detail} />
        ) : doc ? (
          <>
            <Tag cat={doc.cat} />
            <h3 className="pad">{active.question}</h3>
            <button
              className="plain reviewLink"
              onClick={() => show("read", { doc: doc.id })}
            >
              <BookOpen />
              {doc.title}
            </button>
            {visible === doc.id ? (
              <>
                <div className="note reviewContent">
                  {doc.notes || doc.body || doc.tip}
                </div>
                <div className="actions">
                  <button className="outline" onClick={() => grade(false)}>
                    <RotateCcw />
                    再练一次
                  </button>
                  <button className="primary" onClick={() => grade(true)}>
                    <Check />
                    已掌握
                  </button>
                </div>
              </>
            ) : (
              <div className="actions">
                <button className="primary" onClick={() => setVisible(doc.id)}>
                  查看参考答案
                </button>
              </div>
            )}
            <button
              className="small more"
              onClick={() => show("deleteReview", { doc: doc.id })}
            >
              移出复习
            </button>
          </>
        ) : (
          <Empty>
            {later.length
              ? "今天的复习已完成"
              : "阅读资料时，点击「制作复习卡」开始。"}
            <div>
              <button className="plain" onClick={() => go(1)}>
                浏览知识库
              </button>
            </div>
          </Empty>
        )}
      </section>
      <div className="rail">
        <section className="panel">
          <h2>
            <CalendarDays />
            后续复习
          </h2>
          {later.length ? (
            later.map((r) => (
              <div className="pad" key={r.doc}>
                <div className="between muted">
                  {r.due}
                  <button
                    className="small"
                    onClick={() => show("deleteReview", { doc: r.doc })}
                  >
                    移出复习
                  </button>
                </div>
                <button
                  className="reviewLink"
                  onClick={() => show("read", { doc: r.doc })}
                >
                  {r.question}
                </button>
              </div>
            ))
          ) : (
            <p className="hint pad">完成一张卡片后，在这里查看下次复习日期。</p>
          )}
        </section>
        <section className="panel">
          <h2>复习节奏</h2>
          <p className="hint pad">
            连续掌握后，间隔依次为 1、2、4、7、14、30
            天。选择「再练一次」会重置进度，明天再试。
          </p>
        </section>
      </div>
    </div>
  );
}
