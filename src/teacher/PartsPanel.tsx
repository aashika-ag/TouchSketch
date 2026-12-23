import { useEffect, useRef } from "react";
import { LIMITS, type Part } from "../../shared/schema";
import type { TextField } from "./editorState";
import { colorFor } from "./Canvas";

interface Props {
  parts: Part[];
  selectedId: string | null;
  focusId: string | null;
  onFocused: () => void;
  onSelect: (id: string) => void;
  onText: (id: string, field: TextField, value: string) => void;
  onMove: (id: string, dir: -1 | 1) => void;
  onRemove: (id: string) => void;
}

const isPlaceholder = (name: string) => /^part \d+$/i.test(name.trim());

export function partWarning(p: Part): string | null {
  if (isPlaceholder(p.name)) return "Needs a real name";
  if (!p.info.trim()) return "Needs an explanation";
  return null;
}

export default function PartsPanel(p: Props) {
  const selected = p.parts.find((x) => x.id === p.selectedId);
  const nameRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!selected || p.focusId !== selected.id) return;
    // The click that created the part is still finishing: the browser moves focus to the page
    // AFTER our handlers run, which would steal it back. Wait a beat, then focus the name.
    const t = setTimeout(() => {
      nameRef.current?.focus();
      nameRef.current?.select();
      p.onFocused();
    }, 60);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.focusId, selected?.id]);

  return (
    <section aria-labelledby="parts-h" className="panel">
      <h2 id="parts-h">Parts ({p.parts.length})</h2>
      {p.parts.length > LIMITS.PARTS_RECOMMENDED_MAX && (
        <p className="hint warn">More than {LIMITS.PARTS_RECOMMENDED_MAX} parts is hard to explore by touch. Consider merging some.</p>
      )}
      {p.parts.length === 0 && <p className="hint">No parts yet. Choose “Add part” and click around its edge to draw the outline.</p>}

      <ol className="part-list">
        {p.parts.map((part, i) => {
          const warn = partWarning(part);
          const sel = part.id === p.selectedId;
          return (
            <li key={part.id} className={sel ? "sel" : ""}>
              <button type="button" className="part-row" aria-pressed={sel} onClick={() => p.onSelect(part.id)}>
                <span className="swatch" style={{ background: colorFor(i) }} aria-hidden />
                <span className="part-name">{part.name || "(unnamed)"}</span>
                {warn && <span className="badge warn">{warn}</span>}
              </button>
              <span className="row-actions">
                <button type="button" aria-label={`Move ${part.name} up the list (further back)`} disabled={i === 0} onClick={() => p.onMove(part.id, -1)}>↑</button>
                <button type="button" aria-label={`Move ${part.name} down the list (further in front)`} disabled={i === p.parts.length - 1} onClick={() => p.onMove(part.id, 1)}>↓</button>
              </span>
            </li>
          );
        })}
      </ol>
      {p.parts.length > 1 && (
        <p className="hint">Where shapes overlap, the part lower in this list is on top and is the one students hear. Put big shapes (like a cell wall) first and small ones inside it after.</p>
      )}

      {selected && (
        <div className="part-form" role="group" aria-label={`Details for ${selected.name}`}>
          <label>
            Name
            <input ref={nameRef} value={selected.name} maxLength={LIMITS.NAME_MAX} onChange={(e) => p.onText(selected.id, "name", e.target.value)} />
          </label>
          <label>
            One-line explanation
            <textarea rows={3} value={selected.info} maxLength={LIMITS.INFO_MAX} onChange={(e) => p.onText(selected.id, "info", e.target.value)} />
            <small>{selected.info.length}/{LIMITS.INFO_MAX}. It is spoken aloud, so keep it short and plain.</small>
          </label>
          <details>
            <summary>Hindi (हिन्दी), optional</summary>
            <label>
              नाम
              <input lang="hi" value={selected.nameHi} maxLength={LIMITS.NAME_MAX} onChange={(e) => p.onText(selected.id, "nameHi", e.target.value)} />
            </label>
            <label>
              एक पंक्ति में व्याख्या
              <textarea lang="hi" rows={3} value={selected.infoHi} maxLength={LIMITS.INFO_MAX} onChange={(e) => p.onText(selected.id, "infoHi", e.target.value)} />
            </label>
            <small>If left empty, students hear the English text.</small>
          </details>
          <button type="button" className="btn danger" onClick={() => p.onRemove(selected.id)}>Delete this part</button>
        </div>
      )}
    </section>
  );
}
