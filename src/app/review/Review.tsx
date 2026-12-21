'use client';
import {useEffect,useRef,useState} from 'react';
import {drawBaseWeather} from '@/lib/baseWeatherRenderer';
import {fieldRange,WORKSTATION_FIELDS,type FieldSnapshot} from '@/lib/workstationFields';

function scale(d:FieldSnapshot,t:number){
 const a=d.values[t].filter((v):v is number=>v!==null&&Number.isFinite(v));
 const min=Math.min(...a),max=Math.max(...a);
 return min<max?{min,max}:fieldRange(d.field);
}
function label(d:FieldSnapshot){return WORKSTATION_FIELDS.find(x=>x.id===d.field)?.labelCn??d.field;}
export default function Review({data,page,more}:{data:FieldSnapshot[];page:number;more:boolean}){
 const [i,setI]=useState(0),[t,setT]=useState(0),[play,setPlay]=useState(false);
 const canvas=useRef<HTMLCanvasElement>(null),d=data[i];
 useEffect(()=>{
   if(!play||!d)return;
   const timer=setInterval(()=>setT(n=>(n+1)%d.times.length),1200);
   return ()=>clearInterval(timer);
 },[play,d]);
 useEffect(()=>{
   const el=canvas.current,ctx=el?.getContext('2d');if(!el||!ctx||!d)return;
   delete el.dataset.ready;
   const {lats,lons}=d,dx=lons[1]-lons[0],dy=lats[1]-lats[0];
   const w=1024/lons.length,h=600/lats.length;
   const project=(a:number,b:number)=>({x:84+((b-lons[0])/dx+.5)*w,y:620-((a-lats[0])/dy+.5)*h});
   ctx.fillStyle='#0b1727';ctx.fillRect(0,0,1140,690);
   drawBaseWeather(ctx,project,lons[Math.floor(lons.length/2)],d,t,null,null,1,scale(d,t));
   ctx.font='16px sans-serif';ctx.textAlign='center';ctx.fillStyle='white';
   lons.forEach((x,j)=>{if(j%Math.ceil(lons.length/12)===0)ctx.fillText(`${x}°`,project(0,x).x,648)});
   lats.forEach((y,j)=>{if(j%Math.ceil(lats.length/10)===0)ctx.fillText(`${y}°`,42,project(y,0).y+5)});
   if(w>48&&h>26)d.values[t].forEach((v,j)=>{
     const {x,y}=project(lats[Math.floor(j/lons.length)],lons[j%lons.length]);
     const s=v==null?'—':v.toFixed(1);ctx.lineWidth=3;ctx.strokeStyle='#091629';ctx.strokeText(s,x,y+5);ctx.fillText(s,x,y+5);
   });
   el.dataset.ready=`${i}:${t}`;
 },[d,i,t]);
 if(!d)return <p>没有可回放的真实缓存</p>;
 const def=WORKSTATION_FIELDS.find(x=>x.id===d.field)!;
 const {min,max}=scale(d,t),row=d.values[t].filter((v):v is number=>v!=null&&Number.isFinite(v));
 const change=(n:number)=>{setPlay(false);setT(0);setI(n)};
 return <main style={{height:'100dvh',background:'#07111e',color:'#d9e6f4',overflow:'auto',padding:'20px 4vw',font:'16px/1.7 sans-serif'}}>
  <nav style={{display:'flex',alignItems:'center',gap:22}}><b>MICAPS　/　离线回放 · 单层核验</b><a href="/">返回工作台</a><a href="/account">账号入口</a>{page>1&&<a href={`/review?page=${page-1}`}>较新归档</a>}{more&&<a href={`/review?page=${page+1}`}>较早归档</a>}</nav>
  <div style={{display:'flex',gap:24,marginTop:14}}>
   <aside style={{width:224,maxHeight:'84vh',overflow:'auto'}}>{data.map((x,n)=><button data-field={x.field} key={n} onClick={()=>change(n)} style={{display:'block',textAlign:'left',width:'100%',padding:'6px 14px',marginBottom:3,background:i===n?'#036481':'#132238',cursor:'pointer'}}>{label(x)}<small style={{display:'block',color:'#afc9dc'}}>{x.source}</small></button>)}</aside>
   <section style={{flex:1,minWidth:0}}><h1 style={{fontSize:24}}>{label(d)} · {d.unit}　{d.times[t]} UTC</h1>
    <p style={{color:'#f5c872'}}>历史快照，非实时 · 单帧自适应色标 · {d.source} · 抓取 {d.fetchedAt} · {d.method==='bilinear'?'双线性插值':d.method==='native'?'原生网格':'近邻采样'}</p>
    <p>{d.lats.length} × {d.lons.length} 格点 · 纬向 {Math.abs(d.lats[1]-d.lats[0])}° / 经向 {Math.abs(d.lons[1]-d.lons[0])}° · 有效 {row.length} 点 · {row.length?`${Math.min(...row)} 至 ${Math.max(...row)} ${d.unit}`:'全场缺测'}</p>
    <canvas ref={canvas} width={1140} height={690} style={{display:'block',width:'100%',maxWidth:'108vh'}} />
    <div style={{display:'flex',maxWidth:'108vh'}}>{def.stops.map((s,n)=><span key={n} style={{flex:1,textAlign:'center',borderTop:`12px solid rgb(${s[1].slice(0,3).join(',')})`}}>{+(min+(max-min)*n/(def.stops.length-1)).toFixed(3)}</span>)}</div>
    <button disabled={d.times.length<2} onClick={()=>setPlay(!play)}>{play?'暂停':d.times.length===1?'单时次':'播放'}</button>　<select style={{background:'#132238'}} value={t} onChange={e=>{setPlay(false);setT(+e.target.value)}}>{d.times.map((v,n)=><option key={v} value={n}>{v} UTC</option>)}</select>　经纬度等距显示 · 非底图叠加</section>
  </div></main>;
}
