import { simplify, toBraille } from '../../shared/braille';
import { pointInPolygon, yMax } from '../../shared/geometry';
import type { Lesson, Point } from '../../shared/schema';

function triangulate(poly:Point[]):Point[][]{
 const points=[...poly],out:Point[][]=[];const signed=points.reduce((s,p,i)=>{const n=points[(i+1)%points.length];return s+p[0]*n[1]-n[0]*p[1]},0);if(signed<0)points.reverse();const ids=points.map((_,i)=>i);
 const cross=(a:Point,b:Point,c:Point)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);const inTri=(p:Point,a:Point,b:Point,c:Point)=>cross(a,b,p)>=-1e-8&&cross(b,c,p)>=-1e-8&&cross(c,a,p)>=-1e-8;
 let guard=0;while(ids.length>3&&guard++<points.length*points.length){let cut=false;for(let i=0;i<ids.length;i++){const ia=ids[(i+ids.length-1)%ids.length],ib=ids[i],ic=ids[(i+1)%ids.length],a=points[ia],b=points[ib],c=points[ic];if(cross(a,b,c)<=1e-8)continue;if(ids.some(k=>k!==ia&&k!==ib&&k!==ic&&inTri(points[k],a,b,c)))continue;out.push([a,b,c]);ids.splice(i,1);cut=true;break}if(!cut)break}if(ids.length===3)out.push([points[ids[0]],points[ids[1]],points[ids[2]]]);return out;
}
/** Raised outlined regions on a 1 mm backing plate; dimensions preserve image proportions. */
export function makeStl(lesson:Lesson){
 const scale=1.2, ymax=yMax(lesson.width,lesson.height),faces:number[][]=[];const tri=(a:number[],b:number[],c:number[])=>faces.push([...a,...b,...c]);
 const add=(poly:Point[],z0:number,z1:number)=>{const triangles=triangulate(poly);for(const t of triangles){const v=t.map(([x,y])=>[x*scale,y*scale]);tri([v[0][0],v[0][1],z1],[v[2][0],v[2][1],z1],[v[1][0],v[1][1],z1]);tri([v[0][0],v[0][1],z0],[v[1][0],v[1][1],z0],[v[2][0],v[2][1],z0])}for(let i=0;i<poly.length;i++){const [x,y]=poly[i],[nx,ny]=poly[(i+1)%poly.length],a=[x*scale,y*scale],b=[nx*scale,ny*scale];tri([a[0],a[1],z0],[b[0],b[1],z0],[b[0],b[1],z1]);tri([a[0],a[1],z0],[b[0],b[1],z1],[a[0],a[1],z1])}};
 add([[0,0],[100,0],[100,ymax],[0,ymax]],0,1);lesson.parts.forEach(p=>{if(p.points.length>=3)add(p.points,1,3)});
 const normal=(a:number[],b:number[],c:number[])=>{const u=[b[0]-a[0],b[1]-a[1],b[2]-a[2]],v=[c[0]-a[0],c[1]-a[1],c[2]-a[2]],n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]],l=Math.hypot(...n)||1;return n.map(x=>x/l)};
 return `solid touchsketch\n${faces.map(f=>{const a=f.slice(0,3),b=f.slice(3,6),c=f.slice(6,9);return ` facet normal ${normal(a,b,c).join(' ')}\n  outer loop\n   vertex ${a.join(' ')}\n   vertex ${b.join(' ')}\n   vertex ${c.join(' ')}\n  endloop\n endfacet`}).join('\n')}\nendsolid touchsketch\n`;
}

const ascii=new Map<string,string>();
for(const c of 'abcdefghijklmnopqrstuvwxyz'){const cell=toBraille(c)[0]??[];ascii.set([...cell].sort((a,b)=>a-b).join(''),c)}
for(const c of ' .,;:?!\'-()/'){for(const cell of toBraille(c))ascii.set([...cell].sort((a,b)=>a-b).join(''),c)}
ascii.set('3456','#');
const brfLine=(s:string)=>toBraille(simplify(s).toLowerCase()).map(cell=>ascii.get([...cell].sort((a,b)=>a-b).join(''))??' ').join('');
/** BRF uses six-dot Braille ASCII cells; the diagram mask and numbered key are included. */
export function makeBrf(lesson:Lesson){
 const w=32,h=Math.max(12,Math.ceil(w*yMax(lesson.width,lesson.height)/100)),rows=Array.from({length:h},()=>Array.from({length:w},()=> ' '));
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){const pt:[number,number]=[(x+.5)*100/w,(y+.5)*yMax(lesson.width,lesson.height)/h];if(lesson.parts.some(p=>pointInPolygon(pt[0],pt[1],p.points)))rows[y][x]='o'}
 const key=lesson.parts.map((p,i)=>`${i+1}. ${p.name}: ${p.info}`).map(brfLine).join('\n');
 return `${brfLine(lesson.title)}\n\n${brfLine('Tactile diagram. Raised cells show the outlined parts.')}\n${rows.map(r=>r.join('')).join('\n')}\n\n${key}\n`;
}

export function downloadText(filename:string,content:string,mime:string){const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([content],{type:mime}));a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)}
