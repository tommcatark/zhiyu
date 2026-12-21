import { useRef, useState, useMemo } from "react";
import { Maximize2, Minimize2, Eye, PencilLine, Check } from "lucide-react";
import { parseReading } from "./reading.mjs";
import { TextBlocks } from "./ReadingBlocks";
import "./editor.css";

export function BodyEditor({ body, onChange, busy }) {
  const popup = useRef(null),
    small = useRef(null),
    big = useRef(null);
  const [preview, setPreview] = useState(false);
  const blocks = useMemo(
    () => (preview ? parseReading(body).blocks : []),
    [preview, body],
  );
  function transfer(from, to) {
    const { selectionStart, selectionEnd, scrollTop } = from.current;
    to.current.focus({ preventScroll: true });
    to.current.setSelectionRange(selectionStart, selectionEnd);
    to.current.scrollTop = scrollTop;
  }
  function expand() {
    popup.current.showModal();
    transfer(small, big);
  }
  function collapse() {
    popup.current.close();
    setPreview(false);
    transfer(big, small);
  }
  const props = {
    value: body,
    maxLength: 35000,
    readOnly: busy,
    onChange: (e) => onChange(e.target.value),
    placeholder: "粘贴正文或输入 Markdown，保存后自动排版…",
  };
  return (
    <>
      <div className="bodyLabel">
        <label htmlFor="body">正文或笔记（选填）</label>
        <button
          type="button"
          disabled={busy}
          className="plain"
          onClick={expand}
        >
          <Maximize2 />
          放大编辑
        </button>
      </div>
      <textarea ref={small} name="body" id="body" {...props} />
      <dialog
        className="largeEditor"
        ref={popup}
        aria-label="放大编辑正文"
        onCancel={(e) => {
          e.stopPropagation();
          e.preventDefault();
          collapse();
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="editTop">
          <b>资料正文</b>
          <div className="viewToggle">
            {["编辑", "排版预览"].map((name, i) => {
              const Icon = i ? Eye : PencilLine;
              return (
                <button
                  key={name}
                  type="button"
                  aria-pressed={preview === !!i}
                  onClick={() => {
                    setPreview(!!i);
                    if (!i) requestAnimationFrame(() => big.current?.focus());
                  }}
                >
                  <Icon />
                  {name}
                </button>
              );
            })}
          </div>
          <button
            type="button"
            aria-label="收起编辑"
            className="iconBtn"
            onClick={collapse}
          >
            <Minimize2 />
          </button>
        </div>
        <textarea
          className="draftArea"
          ref={big}
          hidden={preview}
          aria-label="正文大屏编辑"
          {...props}
        />
        {preview && (
          <div className="previewScroll">
            <div className="read-prose">
              {blocks.length ? (
                <TextBlocks blocks={blocks} />
              ) : (
                <p className="hint">输入正文后即可预览</p>
              )}
            </div>
          </div>
        )}
        <div className="editFoot">
          <span>{body.length.toLocaleString("zh-CN")} / 35,000 字符</span>
          <small>收起后请在资料表单保存</small>
          <button className="primary" type="button" onClick={collapse}>
            <Check />
            完成编辑
          </button>
        </div>
      </dialog>
    </>
  );
}
