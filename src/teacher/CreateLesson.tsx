import { useEffect, useRef, useState, type FormEvent } from "react";
import { ArrowLeft, ArrowRight, BookOpen, Ear, Upload } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { LANGUAGES, LIMITS, type Language } from "../../shared/schema";
import { createLesson, describeError } from "../lib/api";
import { prepareImage } from "../lib/image";
import { editPath, rememberLesson, saveToken } from "../lib/tokens";

export default function CreateLesson() {
  const nav = useNavigate();
  const input = useRef<HTMLInputElement>(null);
  const [title, setTitle] = useState("");
  const [language, setLanguage] = useState<Language>("en");
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => { if (!file) { setPreview(""); return; } const url = URL.createObjectURL(file); setPreview(url); return () => URL.revokeObjectURL(url); }, [file]);
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!file) { setError("Choose a diagram picture first."); input.current?.focus(); return; }
    setBusy(true); setError("");
    try { const blob = await prepareImage(file); const { lesson, editToken } = await createLesson(blob, title.trim(), language); saveToken(lesson.id, editToken); rememberLesson({ id: lesson.id, title: lesson.title }); nav(editPath(lesson.id, editToken)); }
    catch (e) { setError(describeError(e)); setBusy(false); }
  };
  return <main className="home-page" id="top">
    <header className="home-nav"><Link to="/#top" className="home-brand"><span><Ear size={22}/></span><b>touch<span>sketch</span></b><small>LEARN BY EXPLORING</small></Link><Link className="home-nav-link" to="/#top"><ArrowLeft size={16}/> About TouchSketch</Link></header>
    <section className="home-maker"><div className="home-section-intro"><span className="home-eyebrow">YOUR FIRST TOUCHSKETCH</span><h1>Let’s make a lesson.</h1><p>A few details to get you started. You can add the part outlines next.</p></div><div className="home-create-card"><form onSubmit={submit} className="home-create-form"><label className="home-label">Your diagram picture <span>PNG or JPEG · up to 2 MB</span></label><button type="button" className={`home-upload ${preview ? "has-image" : ""}`} onClick={() => input.current?.click()}><input ref={input} type="file" accept="image/png,image/jpeg" onChange={e => setFile(e.target.files?.[0] ?? null)}/>{preview ? <><img src={preview} alt="Selected diagram preview"/><span className="home-upload-change">Choose a different picture</span></> : <><span className="home-upload-icon"><Upload size={20}/></span><b>Choose a diagram</b><small>Tap to browse your device</small></>}</button><div className="home-fields"><label className="home-label">Lesson title<input required value={title} maxLength={LIMITS.TITLE_MAX} placeholder="For example, The human heart" onChange={e => setTitle(e.target.value)}/></label><label className="home-label">Spoken language<select value={language} onChange={e => setLanguage(e.target.value as Language)}>{LANGUAGES.map(l => <option key={l} value={l}>{l === "en" ? "English" : "हिन्दी (Hindi)"}</option>)}</select></label></div>{error && <p className="banner error" role="alert">{error}</p>}<button className="home-create-button" type="submit" disabled={busy}>{busy ? "Uploading your diagram…" : "Create my lesson"}<ArrowRight size={17}/></button><p className="home-privacy">Your image is only used for this lesson. Published lessons are visible to people with the student link.</p></form><aside className="home-create-aside"><div className="home-aside-icon"><BookOpen size={21}/></div><h2>Made with teachers in mind.</h2><p>Large controls and a clear step-by-step editor help you focus on the lesson.</p><div className="home-aside-line"/><b>When it’s ready, students can…</b><ul><li>Touch parts and hear their names</li><li>Listen to a short explanation</li><li>Use the parts list with a screen reader</li></ul></aside></div></section>
  </main>;
}
