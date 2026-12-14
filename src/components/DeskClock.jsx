import {memo,useEffect,useState} from 'react';
import {ChevronUp,ArrowRight,Pause} from 'lucide-react';
import './desk-clock.css';

const dateLabel=new Intl.DateTimeFormat('zh-CN',{month:'long',day:'numeric'});
const weekday=new Intl.DateTimeFormat('zh-CN',{weekday:'long'});
const clockLabel=new Intl.DateTimeFormat('en-GB',{hour:'2-digit',minute:'2-digit',hourCycle:'h23'});

// Static, local landscape. Subdivide a few contours to give the ridges a natural edge.
function ridge(points,roughness,seed){
  const path=['M'+points[0].join(' ')];
  function segment(a,b){
    const width=b[0]-a[0];
    if(width<3){path.push('L'+b[0].toFixed(1)+' '+Math.min(629,b[1]).toFixed(1));return;}
    seed=(1664525*seed+1013904223)>>>0;
    const middle=[(a[0]+b[0])/2,(a[1]+b[1])/2+(seed/4294967296-.5)*roughness*Math.pow(width,.72)];
    segment(a,middle);
    segment(middle,b);
  }
  points.slice(1).forEach((point,i)=>segment(points[i],point));
  return path.join('')+'V630H0Z';
}
const ranges=[
  ridge([[0,435],[185,413],[257,444],[385,403],[430,433],[520,417],[669,490],[770,478],[850,494],[1040,430],[1130,456],[1255,406],[1410,433],[1600,361]],1.15,42),
  ridge([[0,365],[115,397],[216,463],[318,460],[460,517],[547,487],[730,540],[820,539],[915,523],[970,535],[1078,495],[1185,518],[1320,474],[1500,423],[1600,452]],.93,71),
  ridge([[0,459],[160,503],[235,505],[365,545],[510,558],[640,580],[739,581],[925,567],[1100,545],[1280,494],[1350,509],[1530,462],[1600,463]],.72,8),
  ridge([[0,489],[93,531],[250,553],[395,591],[559,606],[670,615],[1010,604],[1210,566],[1290,574],[1395,540],[1600,506]],.72,14),
  ridge([[0,538],[90,550],[258,608],[540,628],[1120,628],[1270,605],[1410,601],[1600,550]],.48,30)
];
const Lake=memo(function Lake(){
  return <svg className="clock-scene" viewBox="0 0 1600 1000" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <defs>
      <linearGradient id="clock-sky" x2="0" y2="1">
        <stop stopColor="#243556"/><stop offset=".27" stopColor="#576d91"/><stop offset=".44" stopColor="#ae9da7"/>
        <stop offset=".56" stopColor="#ffcfac"/><stop offset=".63" stopColor="#ffe3bf"/>
        <stop offset=".631" stopColor="#e8bca7"/><stop offset=".76" stopColor="#6c849a"/><stop offset="1" stopColor="#192f4c"/>
      </linearGradient>
      <radialGradient id="clock-glow"><stop stopColor="#ffe3ad" stopOpacity=".8"/><stop offset="1" stopColor="#ffb99b" stopOpacity="0"/></radialGradient>
      <linearGradient id="clock-mist" x2="0" y2="1"><stop stopColor="#f8dbd0" stopOpacity="0"/><stop offset="1" stopColor="#e9c2ae" stopOpacity=".36"/></linearGradient>
      <g id="clock-range">
        {ranges.map((d,i)=><path key={i} d={d} fill={['#8b7c97','#706f8d','#485f7e','#304a6a','#162e4a'][i]}/>)}
      </g>
    </defs>
    <path fill="url(#clock-sky)" d="M0 0H1600V1000H0Z"/>
    {Array.from({length:76},(_,i)=><circle key={i} cx={i*211%1600} cy={i*i*37%310} r={i%4===0?1.15:.65} opacity={.15+i%5*.1} fill="#f7f4ed"/>)}
    <ellipse cx="801" cy="528" rx="574" ry="223" fill="url(#clock-glow)"/>
    <circle cx="801" cy="474" r="26" fill="#fff0cd"/>
    <use href="#clock-range"/>
    <path fill="url(#clock-mist)" d="M0 481H1600V630H0Z"/>
    <use href="#clock-range" transform="translate(0 1134) scale(1 -.8)" opacity=".50"/>
    <path d="M0 630H1600" stroke="#f9dfcd" strokeWidth="1.5" opacity=".5"/>
    <g strokeLinecap="round">
      {Array.from({length:125},(_,i)=>{
        const y=632+(i*i*91%348),length=4+i*47%104;
        const left=(i*353)%1600;
        return <path key={i} d={'M'+left+' '+y+'h'+length} stroke="#fff5ed" opacity={.04+(i%5)*.021}/>;
      })}
      {Array.from({length:42},(_,i)=>{
        const length=4+i*91%42;
        const x=801+Math.sin(18*i)*(11+i*1.3)-length/2;
        return <path key={i} d={'M'+x+' '+(631+i*1.5+i*i*.073)+'h'+length} stroke="#ffe4be" strokeWidth="1.7" opacity={.8-i*.018}/>;
      })}
    </g>
  </svg>;
});

export default function DeskClock({onResume,running,progress,onStop}){
  const [time,setTime]=useState(()=>new Date());
  const [expanded,setExpanded]=useState(false);
  useEffect(()=>{
    let timer;
    const tick=()=>{
      clearTimeout(timer);
      setTime(new Date());
      timer=setTimeout(tick,60050-Date.now()%60000);
    };
    tick();
    document.addEventListener('visibilitychange',tick);
    return ()=>{clearTimeout(timer);document.removeEventListener('visibilitychange',tick);};
  },[]);
  useEffect(()=>{
    if(!expanded)return;
    const timer=setTimeout(()=>setExpanded(false),12000);
    return ()=>clearTimeout(timer);
  },[expanded]);
  return <div className="clock-face" onClick={()=>setExpanded(false)}>
    <Lake/>
    <div className="clock-reading">
      <time dateTime={time.toISOString()}>{clockLabel.format(time)}</time>
      <div>{dateLabel.format(time)}　{weekday.format(time)}</div>
    </div>
    <div className="clock-controls" onClick={event=>event.stopPropagation()}>
      <button type="button" className="clock-toggle" aria-label="时钟选项" aria-expanded={expanded} onClick={()=>setExpanded(v=>!v)}>
        <ChevronUp size={19} strokeWidth={1.6}/>
      </button>
      {expanded&&<div className="clock-options">
        {running&&<span role="status">进行中{progress?' · '+progress:''}</span>}
        {running&&onStop&&<button type="button" onClick={onStop} aria-label="停止后续任务"><Pause size={14}/>停止后续</button>}
        <button type="button" aria-label="恢复工作台" onClick={onResume}>继续<ArrowRight size={15}/></button>
      </div>}
    </div>
  </div>
}
