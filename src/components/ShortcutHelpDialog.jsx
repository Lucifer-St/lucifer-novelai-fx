const GROUPS=[
  {
    title:'生图与保存',
    items:[
      ['Ctrl / ⌘ + Enter','提交当前画面的生图请求（弹窗打开时禁用）'],
      ['Ctrl / ⌘ + S','将当前结果主动保存到保存目录'],
      ['?','打开或关闭快捷键速查'],
    ],
  },
  {
    title:'提示词编辑',
    items:[
      ['Ctrl / ⌘ + ↑ / ↓','按 0.05 增减选区或光标处提示词权重（可撤销）'],
      ['Tab','在本地标签联想中采纳当前高亮候选'],
      ['Ctrl / ⌘ + Z','原生撤销（包括一键整理、清空与卡片替换）'],
    ],
  },
  {
    title:'画布与历史浏览',
    items:[
      ['Alt + ← / →','切换到上一张 / 下一张历史结果'],
      ['空格 + 拖动','鼠标模式下临时平移画布'],
      ['Ctrl / ⌘ + 滚轮','以指针为中心缩放当前图片'],
      ['Esc','退出专注看图或关闭当前浮层 / 弹窗'],
    ],
  },
];

export default function ShortcutHelpDialog(){
  return (
    <div style={{padding:'20px 24px',display:'grid',gap:'18px',maxWidth:'680px'}}>
      {GROUPS.map(group=>(
        <section key={group.title} style={{display:'grid',gap:'8px'}}>
          <h3 style={{fontSize:'13.5px',color:'var(--fx-text,#2f4767)'}}>{group.title}</h3>
          <div style={{display:'grid',gap:'6px'}}>
            {group.items.map(([keys,desc])=>(
              <div key={keys} style={{display:'flex',alignItems:'center',justifyContent:'space-between',gap:'14px',padding:'8px 11px',borderRadius:'8px',border:'1px solid var(--fx-line,#dfe8f5)',background:'var(--fx-field,var(--fx-panel,#f8fbff))'}}>
                <span style={{fontSize:'12.5px',color:'var(--fx-text,#354f72)'}}>{desc}</span>
                <kbd style={{flex:'none',fontFamily:'ui-monospace,Consolas,monospace',fontSize:'11.5px',padding:'3px 7px',borderRadius:'6px',border:'1px solid var(--fx-line,#d5e1f0)',background:'var(--fx-panel,#fff)',color:'var(--fx-accent,#246fd4)',whiteSpace:'nowrap'}}>{keys}</kbd>
              </div>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
