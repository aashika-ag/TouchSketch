import { centroid, pointInPolygon, yMax } from '../../shared/geometry';
import type { Lesson, Point } from '../../shared/schema';

function triangulate(poly:Point[]):Point[][]{
 const points=[...poly],out:Point[][]=[];const signed=points.reduce((s,p,i)=>{const n=points[(i+1)%points.length];return s+p[0]*n[1]-n[0]*p[1]},0);if(signed<0)points.reverse();const ids=points.map((_,i)=>i);
 const cross=(a:Point,b:Point,c:Point)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);const inTri=(p:Point,a:Point,b:Point,c:Point)=>cross(a,b,p)>=-1e-8&&cross(b,c,p)>=-1e-8&&cross(c,a,p)>=-1e-8;
 let guard=0;while(ids.length>3&&guard++<points.length*points.length){let cut=false;for(let i=0;i<ids.length;i++){const ia=ids[(i+ids.length-1)%ids.length],ib=ids[i],ic=ids[(i+1)%ids.length],a=points[ia],b=points[ib],c=points[ic];if(cross(a,b,c)<=1e-8)continue;if(ids.some(k=>k!==ia&&k!==ib&&k!==ic&&inTri(points[k],a,b,c)))continue;out.push([a,b,c]);ids.splice(i,1);cut=true;break}if(!cut)break}if(ids.length===3)out.push([points[ids[0]],points[ids[1]],points[ids[2]]]);return out;
}
const BASE = 1, RAISE = 2, STEP = 1.2; // mm

/**
 * Raised regions on a backing plate, in mm; proportions match the picture.
 * STL's y axis points up and the picture's points down, so y is flipped. Without that the print is a
 * mirror image, which swaps left and right on a heart.
 * A part drawn on top of others is raised one step above them, so a nucleus can be felt inside its cell.
 */
export function makeStl(lesson: Lesson) {
 const scale=1.2, ymax=yMax(lesson.width,lesson.height),faces:number[][]=[];const tri=(a:number[],b:number[],c:number[])=>faces.push([...a,...b,...c]);
 const add=(poly:Point[],z0:number,z1:number)=>{
  let p=poly.map(([x,y])=>[x*scale,(ymax-y)*scale] as Point);
  if(p.reduce((s,a,i)=>{const b=p[(i+1)%p.length];return s+a[0]*b[1]-b[0]*a[1]},0)<0)p=p.reverse(); // counter-clockwise: faces point outwards
  for(const [a,b,c] of triangulate(p)){tri([...a,z1],[...b,z1],[...c,z1]);tri([...a,z0],[...c,z0],[...b,z0])}
  p.forEach((a,i)=>{const b=p[(i+1)%p.length];tri([...a,z0],[...b,z0],[...b,z1]);tri([...a,z0],[...b,z1],[...a,z1])});
 };
 add([[0,0],[100,0],[100,ymax],[0,ymax]],0,BASE);
 const level:number[]=[];
 lesson.parts.forEach((part,i)=>{
  if(part.points.length<3)return;
  const [cx,cy]=centroid(part.points);
  const beneath=lesson.parts.slice(0,i).flatMap((q,j)=>pointInPolygon(cx,cy,q.points)||part.points.every(([x,y])=>pointInPolygon(x,y,q.points))?[level[j]??0]:[]);
  level[i]=beneath.length?Math.max(...beneath)+1:0;
  add(part.points,BASE,BASE+RAISE+level[i]*STEP);
 });
 const normal=(a:number[],b:number[],c:number[])=>{const u=[b[0]-a[0],b[1]-a[1],b[2]-a[2]],v=[c[0]-a[0],c[1]-a[1],c[2]-a[2]],n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]],l=Math.hypot(...n)||1;return n.map(x=>x/l)};
 return `solid touchsketch\n${faces.map(f=>{const a=f.slice(0,3),b=f.slice(3,6),c=f.slice(6,9);return ` facet normal ${normal(a,b,c).join(' ')}\n  outer loop\n   vertex ${a.join(' ')}\n   vertex ${b.join(' ')}\n   vertex ${c.join(' ')}\n  endloop\n endfacet`}).join('\n')}\nendsolid touchsketch\n`;
}

export function downloadText(filename:string,content:string,mime:string){const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([content],{type:mime}));a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)}
