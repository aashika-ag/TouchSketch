import { useDeferredValue, useEffect, useMemo, useReducer, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { polygonProblem, publishProblems, yMax } from "../../shared/geometry";
import { planTactile, printBlocker } from "../../shared/tactile";
import { LANGUAGES, LIMITS, type Language, type Lesson, type Part, type Point } from "../../shared/schema";
import { ApiError, deleteLesson, describeError, getDraft, publishLesson, saveLesson, unpublishLesson } from "../lib/api";
import { forgetToken, readToken, rememberLesson, saveToken } from "../lib/tokens";
import Canvas from "./Canvas";
import PartsPanel from "./PartsPanel";
import PublishPanel from "./PublishPanel";
import { blankPart, cleanPolygon, initialState, reducer } from "./editorState";

export default function Editor() {
  const { id = "" } = useParams();
  const { hash } = useLocation();
  const nav = useNavigate();
  const token = useMemo(() => readToken(id, hash), [id, hash]);

  const [lesson, setLesson] = useState<Lesson | null>(null);
  const [title, setTitle] = useState("");
  const [language, setLanguage] = useState<Language>("en");
  const [metaDirty, setMetaDirty] = useState(false);
  const [state, dispatch] = useReducer(reducer, undefined, () => initialState());
  const [mode, setMode] = useState<"select" | "draw">("select");
  const [draft, setDraft] = useState<Point[]>([]);
  const [loadError, setLoadError] = useState("");
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const [busy, setBusy] = useState(false);
  const [checked, setChecked] = useState(false);
  const [focusId, setFocusId] = useState<string | null>(null);
  const lastNudge = useRef(0);

  // ---- load ----------------------------------------------------------------------
  useEffect(() => {
    if (!token) {
      setLoadError("This page needs your private edit link. Open the link you were given when you created the lesson.");
      return;
    }
    let live = true;
    getDraft(id, token)
      .then((l) => {
        if (!live) return;
        setLesson(l);
        setTitle(l.title);
        setLanguage(l.language);
        dispatch({ type: "load", parts: l.parts });
        saveToken(id, token);
        rememberLesson({ id, title: l.title });
      })
      .catch((e) => {
        if (!live) return;
        const gone = e instanceof ApiError && (e.status === 404 || e.status === 403 || e.status === 401);
        setLoadError(gone ? "We can't open this lesson with that link. It may have been deleted, or the edit link is wrong." : describeError(e));
      });
    return () => { live = false; };
  }, [id, token]);

  const dirty = state.dirty || metaDirty;

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  // Any change means the teacher has to look again before publishing.
  useEffect(() => setChecked(false), [state.parts, title]);

  const problems = useMemo(() => {
    if (!lesson) return [];
    return [...(title.trim() ? [] : ["Give the lesson a title."]), ...publishProblems({ width: lesson.width, height: lesson.height, parts: state.parts })];
  }, [lesson, title, state.parts]);

  // Deferred: planning the sheet takes a moment and must never make dragging feel slow.
  const slowParts = useDeferredValue(state.parts);
  const width = lesson?.width, height = lesson?.height;
  const dragging = state.dirty && slowParts !== state.parts;
  const print = useMemo(() => {
    if (!width || !height || !slowParts.length) return { blocker: null, warnings: [] };
    return { blocker: printBlocker({ title, parts: slowParts }), warnings: dragging ? [] : planTactile({ width, height, parts: slowParts }).warnings };
  }, [width, height, slowParts, title, dragging]);

  const ymax = lesson ? yMax(lesson.width, lesson.height) : 100;

  // ---- actions -------------------------------------------------------------------
  const persist = async (): Promise<boolean> => {
    if (!lesson || !token) return false;
    try {
      const saved = await saveLesson(id, token, { title: title.trim(), language, parts: state.parts });
      setLesson(saved);
      setTitle(saved.title);
      dispatch({ type: "saved" });
      setMetaDirty(false);
      rememberLesson({ id, title: saved.title });
      return true;
    } catch (e) {
      setError(describeError(e));
      return false;
    }
  };

  const save = async () => {
    setBusy(true); setError(""); setInfo("");
    if (await persist()) setInfo("Saved.");
    setBusy(false);
  };

  const publish = async () => {
    if (!token) return;
    setBusy(true); setError(""); setInfo("");
    try {
      if (dirty && !(await persist())) return;
      setLesson(await publishLesson(id, token));
      setInfo("Published. Students can use the link now.");
    } catch (e) {
      setError(describeError(e));
    } finally {
      setBusy(false);
    }
  };

  const unpublish = async () => {
    if (!token) return;
    setBusy(true); setError("");
    try { setLesson(await unpublishLesson(id, token)); setInfo("The lesson is offline."); } catch (e) { setError(describeError(e)); }
    setBusy(false);
  };

  const remove = async () => {
    if (!token || !confirm("Delete this lesson for good? The student link will stop working.")) return;
    setBusy(true);
    try { await deleteLesson(id, token); forgetToken(id); nav("/"); } catch (e) { setError(describeError(e)); setBusy(false); }
  };

  const nextPlaceholder = () => {
    const names = new Set(state.parts.map((p) => p.name));
    let n = state.parts.length + 1;
    while (names.has(`Part ${n}`)) n++;
    return n;
  };

  const startDraw = () => { setMode("draw"); setDraft([]); dispatch({ type: "select", id: null }); setError(""); setInfo(""); };
  const cancelDraw = () => { setMode("select"); setDraft([]); };
  const finishDraw = () => {
    const poly = cleanPolygon(draft);
    if (poly.length < 3) { setError("Click at least 3 points around the part first."); return; }
    const problem = polygonProblem(poly, ymax);
    if (problem) { setError(`That outline ${problem}. Press Backspace to remove the last point, or Esc to start over.`); return; }
    if (state.parts.length >= LIMITS.PARTS_MAX) { setError(`A lesson can have at most ${LIMITS.PARTS_MAX} parts.`); return; }
    const part = blankPart(poly, nextPlaceholder());
    dispatch({ type: "add", part });
    setFocusId(part.id);
    setMode("select");
    setDraft([]);
    setError("");
  };

  // ---- keyboard ------------------------------------------------------------------
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (el?.closest("input, textarea, select, button, a, summary, [contenteditable]")) return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        dispatch({ type: e.shiftKey ? "redo" : "undo" });
        return;
      }
      if (mode === "draw") {
        if (e.key === "Escape") cancelDraw();
        else if (e.key === "Enter") finishDraw();
        else if (e.key === "Backspace") { e.preventDefault(); setDraft((d) => d.slice(0, -1)); }
        return;
      }
      const sel = state.parts.find((p) => p.id === state.selectedId);
      if (!sel) return;
      if (e.key === "Escape") dispatch({ type: "select", id: null });
      else if (e.key === "Delete" || e.key === "Backspace") { e.preventDefault(); dispatch({ type: "remove", id: sel.id }); }
      else if (e.key.startsWith("Arrow")) {
        e.preventDefault();
        const step = e.shiftKey ? 2 : 0.5;
        const dx = e.key === "ArrowLeft" ? -step : e.key === "ArrowRight" ? step : 0;
        const dy = e.key === "ArrowUp" ? -step : e.key === "ArrowDown" ? step : 0;
        const xs = sel.points.map((p) => p[0]), ys = sel.points.map((p) => p[1]);
        const cdx = Math.min(100 - Math.max(...xs), Math.max(-Math.min(...xs), dx));
        const cdy = Math.min(ymax - Math.max(...ys), Math.max(-Math.min(...ys), dy));
        if (Date.now() - lastNudge.current > 800) dispatch({ type: "snapshot" });
        lastNudge.current = Date.now();
        dispatch({ type: "setPoints", id: sel.id, points: sel.points.map(([x, y]) => [Math.round((x + cdx) * 100) / 100, Math.round((y + cdy) * 100) / 100] as Point) });
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  // ---- render --------------------------------------------------------------------
  if (loadError) {
    return (
      <main className="page narrow">
        <h1>Can't open this lesson</h1>
        <p role="alert">{loadError}</p>
        <Link className="btn" to="/">Back to start</Link>
      </main>
    );
  }
  if (!lesson || !token) return <main className="page narrow"><p role="status">Loading lesson…</p></main>;

  return (
    <div className="editor">
      <header className="topbar">
        <Link to="/" className="brand">TouchSketch</Link>
        <label className="inline">
          <span className="sr-only">Lesson title</span>
          <input className="title-input" value={title} maxLength={LIMITS.TITLE_MAX} placeholder="Lesson title" onChange={(e) => { setTitle(e.target.value); setMetaDirty(true); }} />
        </label>
        <label className="inline">
          Opens in
          <select value={language} onChange={(e) => { setLanguage(e.target.value as Language); setMetaDirty(true); }}>
            {LANGUAGES.map((l) => <option key={l} value={l}>{l === "en" ? "English" : "हिन्दी"}</option>)}
          </select>
        </label>
        <span className={`status ${lesson.published && !dirty ? "live" : dirty ? "unsaved" : ""}`} role="status">
          {lesson.published && !dirty ? "Published" : dirty ? "Unsaved changes" : "Draft saved"}
        </span>
        <button type="button" className="btn primary" disabled={!dirty || busy} onClick={save}>Save</button>
      </header>

      {error && <div className="banner error" role="alert">{error} <button type="button" className="link" onClick={() => setError("")}>Dismiss</button></div>}
      {info && !error && <div className="banner ok" role="status">{info}</div>}

      <div className="editor-grid">
        <div className="stage">
          <div className="toolbar" role="toolbar" aria-label="Editing tools">
            {mode === "select" ? (
              <button type="button" className="btn primary" onClick={startDraw} disabled={state.parts.length >= LIMITS.PARTS_MAX}>＋ Add part</button>
            ) : (
              <>
                <button type="button" className="btn primary" onClick={finishDraw} disabled={draft.length < 3}>Finish outline</button>
                <button type="button" className="btn" onClick={() => setDraft((d) => d.slice(0, -1))} disabled={!draft.length}>Remove last point</button>
                <button type="button" className="btn" onClick={cancelDraw}>Cancel</button>
              </>
            )}
            <button type="button" className="btn" onClick={() => dispatch({ type: "undo" })} disabled={!state.past.length}>Undo</button>
            <button type="button" className="btn" onClick={() => dispatch({ type: "redo" })} disabled={!state.future.length}>Redo</button>
          </div>

          <Canvas
            imageUrl={lesson.imageUrl} width={lesson.width} height={lesson.height}
            parts={state.parts} suggestions={[]} selectedId={state.selectedId}
            mode={mode} draft={draft}
            onSelect={(pid) => dispatch({ type: "select", id: pid })}
            onSnapshot={() => dispatch({ type: "snapshot" })}
            onSetPoints={(pid, points) => dispatch({ type: "setPoints", id: pid, points })}
            onInsertPoint={(pid, index, point) => dispatch({ type: "insertPoint", id: pid, index, point })}
            onRemovePoint={(pid, index) => dispatch({ type: "removePoint", id: pid, index })}
            onAddDraftPoint={(pt) => setDraft((d) => [...d, pt])}
            onFinishDraw={finishDraw}
          />

          <p className="hint">
            {mode === "draw"
              ? "Click around the edge of the part. Click the green first point (or press Enter) to close the shape. Backspace removes the last point, Esc cancels."
              : "Click a shape to select it. Drag it to move; drag its corners to reshape; drag a small mid-edge dot to add a corner; double-click a corner to remove it. Arrow keys nudge. Ctrl/⌘+Z undoes."}
          </p>
        </div>

        <aside className="side">
          <PartsPanel
            parts={state.parts} selectedId={state.selectedId}
            focusId={focusId} onFocused={() => setFocusId(null)}
            onSelect={(pid) => dispatch({ type: "select", id: pid })}
            onText={(pid, field, value) => dispatch({ type: "text", id: pid, field, value })}
            onMove={(pid, dir) => dispatch({ type: "move", id: pid, dir })}
            onRemove={(pid) => dispatch({ type: "remove", id: pid })}
          />

          <PublishPanel
            lesson={lesson} token={token} problems={problems} printBlocker={print.blocker} printWarnings={print.warnings}
            dirty={dirty} busy={busy} checked={checked} onChecked={setChecked}
            onPublish={publish} onUnpublish={unpublish} onDelete={remove}
          />
        </aside>
      </div>
    </div>
  );
}
