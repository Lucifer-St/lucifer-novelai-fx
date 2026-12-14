import {useLayoutEffect,useRef,useSyncExternalStore,useState} from 'react';
import {createPortal} from 'react-dom';
import {Clock3,ShieldCheck} from 'lucide-react';
import DeskClock from './DeskClock';
import {changePrivacy,coverScreen,uncover,privacySubscribe,privacyState,setCacheOnly} from '../lib/privacy';

export function usePrivacy(){return useSyncExternalStore(privacySubscribe,privacyState)}
export function ShieldButton(){
  const {prefs}=usePrivacy();
  return <button type="button" className="fx-shield-button" aria-label="立即遮挡" title={'桌面时钟 · Ctrl + Shift + '+prefs.shortcut} onClick={()=>coverScreen()}><Clock3 size={16}/></button>
}
export default function PrivacyGuard({running,progress,onStop,settings,onClose}){
  const {prefs,covered,cacheOnly}=usePrivacy();
  const ref=useRef(null);
  const [volatile,setVolatile]=useState(false);
  const visible=covered||settings;
  useLayoutEffect(()=>{
    if(!visible)return;
    const dialog=ref.current;
    dialog.showModal();
    if(covered)dialog.focus({preventScroll:true});
    return ()=>dialog.close();
  },[visible,covered]);
  if(!visible)return null;
  const set=patch=>setVolatile(!changePrivacy(patch));
  const toggle=(key,label)=><label><input type="checkbox" checked={prefs[key]} onChange={e=>set({[key]:e.target.checked})}/>{label}</label>;
  return createPortal(<dialog ref={ref} className="fx-guard" aria-label={covered?'桌面时钟':'隐私与遮挡'}
    onCancel={e=>{e.preventDefault();if(!covered)onClose()}}>
    {covered?<DeskClock running={running} progress={progress} onStop={onStop} onResume={()=>{onClose();uncover()}}/>:
    <section>
      <header><ShieldCheck size={24}/><h2>隐私与遮挡</h2></header>
      <p>按 Ctrl + Shift + {prefs.shortcut} 或点击顶栏时钟，切换到桌面时钟。点击底部箭头，再选「继续」返回。</p>
      <div className="guard-settings">
        {toggle('launch','启动时先遮挡')}
        {toggle('blur','切换标签页或窗口失焦时遮挡')}
        <label>闲置遮挡<select aria-label="闲置遮挡" value={prefs.idle} onChange={e=>set({idle:Number(e.target.value)})}>
          {[0,1,5,10,15,30].map(v=><option key={v} value={v}>{v?v+' 分钟':'关闭'}</option>)}
        </select></label>
        <label>立即遮挡<select aria-label="遮挡快捷键" value={prefs.shortcut} onChange={e=>set({shortcut:e.target.value})}>
          {['H','J','K','Y'].map(v=><option key={v} value={v}>Ctrl + Shift + {v}</option>)}
        </select></label>
        {toggle('thumbs','模糊历史、图库与批次缩略图')}
        {toggle('covers','隐藏工作台卡片封面')}
        <label><input type="checkbox" checked={cacheOnly} onChange={e=>setCacheOnly(e.target.checked)}/>此标签页工作台新图仅存历史缓存</label>
        <p>仅存缓存适用于普通、逐张和 ABC 生成，不自动复制到输出目录。历史、请求与草稿仍会保留。</p>
        {volatile&&<p role="alert">本机未能持久保存偏好，只对当前页面生效。</p>}
      </div>
      <p>手动遮挡会同步到已打开的同源工作台，各窗口单独恢复。仅隐藏工作台内容，不加密文件，也不清除系统记录。</p>
      <div className="guard-actions">
        <button onClick={()=>{onClose();coverScreen()}}><Clock3 size={16}/>切换到时钟</button>
        <button className="guard-primary" onClick={onClose}>完成</button>
      </div>
    </section>}
  </dialog>,document.body)
}
