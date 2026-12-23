import { ArrowRight, BookOpen, Ear, Sparkles } from 'lucide-react';
import { Link } from 'react-router-dom';
import { editPath, knownLessons, readToken } from '../lib/tokens';

const demos=[
 {id:'demo-heart',title:'Inside the human heart',sub:'Follow the path of the blood',src:'/demo/heart.svg',color:'rose'},
 {id:'demo-plant-cell',title:'A plant cell',sub:'A tiny world inside a leaf',src:'/demo/plant-cell.svg',color:'leaf'},
 {id:'demo-digestive',title:'The digestive system',sub:'A journey through the body',src:'/demo/digestive.svg',color:'peach'},
];
export default function Home(){
 const mine=knownLessons();
 return <main className="home-page" id="top">
  <header className="home-nav"><Link to="/#top" className="home-brand"><span><Ear size={22}/></span><b>touch<span>sketch</span></b><small>LEARN BY EXPLORING</small></Link><Link className="home-nav-link" to="/create">Make a lesson <ArrowRight size={16}/></Link></header>
  <section className="home-hero"><div className="home-hero-copy"><span className="home-eyebrow"><Sparkles size={14}/> ACCESSIBLE LEARNING, MADE TO FEEL</span><h1>A diagram can<br/>tell a <em>story.</em></h1><p>Help blind and low-vision learners explore what’s where. Upload a picture, outline its parts, and share an audio-guided lesson.</p><Link className="home-main-button" to="/create">Create a lesson <ArrowRight size={17}/></Link><div className="home-trust"><span>01</span> Upload <i/> <span>02</span> Outline <i/> <span>03</span> Share</div></div><div className="home-hero-art" aria-hidden="true"><div className="home-art-circle"><img src="/demo/heart.svg" alt=""/><span className="home-orbit orbit-top">touch · listen</span><span className="home-orbit orbit-bottom">learn by exploring</span></div><span className="home-art-star star-one">✳</span><span className="home-art-star star-two">✦</span><span className="home-art-pill"><Ear size={15}/> A new way to understand</span></div></section>
  <section className="home-steps" aria-label="How TouchSketch works"><article><span>01</span><div><b>Start with a picture</b><small>Use a clear textbook diagram.</small></div></article><article><span>02</span><div><b>Mark each part</b><small>Tell students what they’ll feel.</small></div></article><article><span>03</span><div><b>Share the lesson</b><small>They explore with touch and audio.</small></div></article></section>
  {mine.length>0&&<section className="home-saved"><div className="home-section-intro"><span className="home-eyebrow">PICK UP WHERE YOU LEFT OFF</span><h2>Your lessons</h2></div><div className="home-saved-list">{mine.map(l=>{const token=readToken(l.id,"");return token?<Link key={l.id} to={editPath(l.id,token)}><span className="home-saved-icon"><BookOpen size={17}/></span><b>{l.title}</b><span>Continue editing →</span></Link>:<div key={l.id} className="home-saved-missing"><b>{l.title}</b><span>Private edit link unavailable on this device</span></div>})}</div></section>}
  <section className="home-demos"><div className="home-demo-head"><div><span className="home-eyebrow">READY WHEN YOU ARE</span><h2>Explore a demo lesson.</h2></div><p>Try the student experience<br/>with one of these examples.</p></div><div className="home-demo-grid">{demos.map((d,i)=><Link className={`home-demo-card ${d.color}`} key={d.id} to={`/l/${d.id}`}><div className="home-demo-image"><img src={d.src} alt=""/><span>0{i+1}</span><i>↗</i></div><div><b>{d.title}</b><small>{d.sub}</small></div></Link>)}</div></section>
  <footer className="home-footer" id="about"><span className="home-footer-mark"><Ear size={16}/></span><b>touchsketch</b><span>For curious minds, everywhere.</span><small>Touch to explore. Listen to learn.</small></footer>
 </main>
}
