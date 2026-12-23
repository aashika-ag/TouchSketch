import { useEffect, useState } from "react";
import QRCode from "qrcode";
import type { Lesson } from "../../shared/schema";
import { brfBlocker } from "../../shared/braille";
import { downloadText, makeStl } from "./exports";

interface Props {
  lesson: Lesson;
  token: string;
  problems: string[];
  /** Why the sheet can't be printed at all, or null. */
  printBlocker: string | null;
  /** Parts that will be hard to feel. Advice only: they don't stop publishing. */
  printWarnings: string[];
  dirty: boolean;
  busy: boolean;
  checked: boolean;
  onChecked: (v: boolean) => void;
  onPublish: () => void;
  onUnpublish: () => void;
  onDelete: () => void;
}

async function copy(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

export default function PublishPanel(p: Props) {
  const studentUrl = `${location.origin}/l/${p.lesson.id}`;
  const editUrl = `${location.origin}/edit/${p.lesson.id}#t=${p.token}`;
  const brailleBlocker = brfBlocker(p.lesson);
  const [qr, setQr] = useState("");
  const [note, setNote] = useState("");

  useEffect(() => {
    if (!p.lesson.published) { setQr(""); return; }
    let live = true;
    QRCode.toDataURL(studentUrl, { margin: 2, width: 320, errorCorrectionLevel: "M" }).then((u) => live && setQr(u)).catch(() => live && setQr(""));
    return () => { live = false; };
  }, [p.lesson.published, studentUrl]);

  const blockers = [
    ...p.problems,
  ];
  const canPublish = blockers.length === 0 && p.checked && !p.busy;

  const doCopy = async (text: string, what: string) => setNote((await copy(text)) ? `${what} copied.` : "Couldn't copy. Select the text and copy it by hand.");

  return (
    <section aria-labelledby="pub-h" className="panel">
      <h2 id="pub-h">Publish</h2>

      {p.lesson.published && !p.dirty ? (
        <div className="published" role="status">
          <p><strong>Published.</strong> Students can open this link:</p>
          <input readOnly value={studentUrl} aria-label="Student link" onFocus={(e) => e.currentTarget.select()} />
          <div className="row">
            <button type="button" className="btn" onClick={() => doCopy(studentUrl, "Student link")}>Copy link</button>
            <a className="btn" href={`/l/${p.lesson.id}`} target="_blank" rel="noreferrer">Open student view</a>
          </div>
          {qr && (
            <figure className="qr">
              <img src={qr} width={160} height={160} alt={`QR code that opens the student link ${studentUrl}`} />
              <figcaption><a href={qr} download={`touchsketch-${p.lesson.id}.png`}>Download QR code</a></figcaption>
            </figure>
          )}
          <h3>Print a version to touch</h3>
          <a className={`btn primary ${brailleBlocker ? "disabled-link" : ""}`} aria-disabled={Boolean(brailleBlocker)} href={brailleBlocker ? undefined : `/api/lessons/${p.lesson.id}/print.brf`} download>Download one-sheet Braille file (.brf)</a>
          <p className="hint">The file contains a tactile Braille-cell map and a key naming each outlined part. Your Braille embosser raises the dots on the sheet.</p>
          <button type="button" className="btn" onClick={() => downloadText(`touchsketch-${p.lesson.id}.stl`, makeStl(p.lesson), "model/stl")}>Download raised 3D model (.stl)</button>
          {brailleBlocker && <p className="hint warn">{brailleBlocker}</p>}
          <p className="hint">Editing anything takes the lesson offline until you check and publish it again.</p>
          <button type="button" className="btn" disabled={p.busy} onClick={p.onUnpublish}>Take offline</button>
        </div>
      ) : (
        <>
          {blockers.length > 0 && (
            <ul className="problems" aria-label="Things to fix before publishing">
              {blockers.map((b) => <li key={b}>{b}</li>)}
            </ul>
          )}
          <label className="check">
            <input type="checkbox" checked={p.checked} onChange={(e) => p.onChecked(e.target.checked)} />
            <span>I have checked this: every outline sits on the right part, and every name and explanation is correct.</span>
          </label>
          <button type="button" className="btn primary" disabled={!canPublish} onClick={p.onPublish}>
            {p.busy ? "Working…" : p.dirty ? "Save and publish" : "Publish"}
          </button>
          <p className="hint">Students hear the names and explanations you enter here. Check each outline and label before publishing.</p>
        </>
      )}

      {!p.printBlocker && p.printWarnings.length > 0 && (
        <details className="print-tips">
          <summary>{p.printWarnings.length} tip{p.printWarnings.length > 1 ? "s" : ""} for the printed sheet</summary>
          <ul className="problems">{p.printWarnings.map((t) => <li key={t}>{t}</li>)}</ul>
        </details>
      )}

      <button type="button" className="btn danger" disabled={p.busy} onClick={p.onDelete}>Delete this lesson</button>

      <details className="private">
        <summary>Your private edit link</summary>
        <p className="hint warn">Anyone with this link can change or delete the lesson. Don't share it with students. Save it somewhere safe: it is the only way back in from another device.</p>
        <input readOnly value={editUrl} aria-label="Private edit link" onFocus={(e) => e.currentTarget.select()} />
        <button type="button" className="btn" onClick={() => doCopy(editUrl, "Edit link")}>Copy edit link</button>
      </details>
      <p className="sr-note" role="status" aria-live="polite">{note}</p>
    </section>
  );
}
