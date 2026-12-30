export async function openWorkbenchTool(page,name){
  if(name==='皮肤与加载画面')return page.getByRole('button',{name,exact:true}).click();
  const library=['法典图鉴','素材收藏','D站图库','生成图库'].includes(name);
  await page.getByRole('button',{name:library?'素材库':'更多工具',exact:true}).click();
  await page.getByRole('menuitem',{name,exact:true}).click();
}
