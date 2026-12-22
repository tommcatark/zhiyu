import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { request } from "./common";
import "./pagination.css";

export function useRemote(path, revision) {
  const [attempt, retry] = useState(0);
  const [record, setRecord] = useState(null);
  useEffect(() => {
    if (!path) return;
    const controller = new AbortController();
    const update = (result) => {
      if (!controller.signal.aborted)
        setRecord({ path, revision, attempt, ...result });
    };
    request(path, "GET", undefined, controller.signal).then(
      (data) => update({ data }),
      (e) => update({ error: e.message }),
    );
    return () => controller.abort();
  }, [path, revision, attempt]);
  const current =
    record &&
    record.path === path &&
    record.revision === revision &&
    record.attempt === attempt
      ? record
      : null;
  return {
    data: current?.data,
    error: current?.error,
    retry: () => retry((n) => n + 1),
  };
}

export function useDocuments(params, revision, initialSize = 12) {
  const [size, setSize] = useState(initialSize);
  const query = new URLSearchParams({ ...params, size }).toString();
  const [cursor, setCursor] = useState({ query, page: 1 });
  const page = query === cursor.query ? cursor.page : 1;
  const result = useRemote("/documents?" + query + "&page=" + page, revision);
  const actual = result.data?.page ?? page;
  useEffect(() => {
    if (cursor.query !== query || cursor.page !== actual)
      setCursor({ query, page: actual });
  }, [query, actual, cursor]);
  return { ...result, setSize, select: (n) => setCursor({ query, page: n }) };
}

export function Loading({ result }) {
  return result.error ? (
    <div role="alert" className="hint pad">
      {result.error}{" "}
      <button type="button" className="plain" onClick={result.retry}>
        重试
      </button>
    </div>
  ) : (
    <p className="hint pad" role="status">
      正在加载资料…
    </p>
  );
}

export function Pagination({ result, onChange }) {
  const { page, size, pages, total } = result.data;
  const numbers = [...new Set([1, page - 1, page, page + 1, pages])]
    .filter((n) => n >= 1 && n <= pages)
    .sort((a, b) => a - b);
  function select(n) {
    if (n === page || n < 1 || n > pages) return;
    result.select(n);
    onChange?.();
  }
  return (
    <nav className="pagination" aria-label="资料分页">
      <div className="pageSummary" aria-live="polite">
        共 {total} 条
        <select
          aria-label="每页条数"
          value={size}
          onChange={(e) => {
            result.setSize(Number(e.target.value));
            onChange?.();
          }}
        >
          {[12, 24, 48].map((n) => (
            <option value={n} key={n}>
              {n} 条/页
            </option>
          ))}
        </select>
      </div>
      {pages > 1 && (
        <>
          <div className="pageNumbers">
            <button
              aria-label="上一页"
              disabled={page === 1}
              onClick={() => select(page - 1)}
            >
              <ChevronLeft />
            </button>
            {numbers.map((n, i) => (
              <span key={n}>
                {n - numbers[i - 1] > 1 && <span aria-hidden="true">…</span>}
                <button
                  aria-label={"第 " + n + " 页"}
                  aria-current={page === n ? "page" : undefined}
                  onClick={() => select(n)}
                >
                  {n}
                </button>
              </span>
            ))}
            <button
              aria-label="下一页"
              disabled={page === pages}
              onClick={() => select(page + 1)}
            >
              <ChevronRight />
            </button>
          </div>
          <form
            key={page}
            onSubmit={(e) => {
              e.preventDefault();
              select(Number(e.currentTarget.elements.jump.value));
            }}
          >
            <label>
              跳至
              <input
                aria-label="目标页码"
                type="number"
                name="jump"
                required
                min={1}
                max={pages}
                defaultValue={page}
              />
              页
            </label>
            <button type="submit">跳转</button>
          </form>
        </>
      )}
    </nav>
  );
}
