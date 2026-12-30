import { useState } from "react";
import { Download, WandSparkles } from "lucide-react";
import { generationWait } from "../lib/generation-wait.mjs";

export default function InpaintActions({ workshop, plan, result, viewing, onView, onAdopt,
  onRun, running, busy, error, painted, ready }) {
  const { job, elapsed, connectionError, blocked, stop } = workshop;
  const [receipt, setReceipt] = useState(null);
  const saved = receipt?.id === result?.id && receipt?.saved;
  async function save() {
    const response = await workshop.save(result, 0);
    setReceipt({ id: result.id, saved: response?.image, error: response?.error });
  }
  if (running) {
    const wait = generationWait(job, elapsed, connectionError);
    const region = job.inpaintRegion;
    return <div className="pe-run-box">
      <div role="status">{job.status === "stopping" ? "正在停止" : wait?.line || "正在重绘"} · {elapsed} 秒</div>
      {region && <small>局部取景 {region.width} × {region.height} · 按原尺寸贴回</small>}
      <small>{connectionError || "关闭工坊后可在主画布查看进度。停止不保证免扣费。"}</small>
      <button type="button" className="pe-btn pe-btn-danger" disabled={!job.id || job.status === "stopping"} onClick={stop}>停止重绘</button>
    </div>;
  }
  const image = result?.images[0];
  return <div className="pe-run-box">
    {error && <div className="pe-save-toast is-error" role="alert">{error}</div>}
    {image && <div className="pe-footer-actions">
      {viewing
        ? <button type="button" className="pe-btn" disabled={Boolean(busy)} onClick={onAdopt} title="以重绘结果为底图，清空蒙版和修图步骤">用结果继续修</button>
        : <button type="button" className="pe-btn" disabled={Boolean(busy)} onClick={onView}>查看上次结果</button>}
      <a className="pe-btn" href={image.url} download={image.outputName || image.name || "inpaint.png"}><Download size={14}/>下载结果</a>
    </div>}
    {image && <button type="button" className="pe-btn" disabled={Boolean(workshop.saving || saved)}
      onClick={save} title={saved?.savedPath || workshop.saveDirectory}>{saved ? "已保存到精选目录" : "保存重绘结果到精选目录"}</button>}
    {receipt?.id === result?.id && receipt?.error && <div role="alert" className="pe-save-toast is-error">{receipt.error}</div>}
    <small>{plan.error || blocked || <>
      {plan.model.replace("NovelAI Diffusion ", "")} · 随机种子 · 1 张<br/>{plan.summary}
    </>}</small>
    <button type="button" className="pe-btn pe-btn-primary" data-pe-action="run-inpaint"
      title="将底图、蒙版和提示词发送到你配置的服务，生成 1 张图片"
      disabled={!painted || !ready || !plan.draft || Boolean(busy || blocked)} onClick={onRun}>
      <WandSparkles size={15}/>
      {busy === "run" ? "正在准备…" : !painted ? "先涂抹要重绘的区域" : result ? "用原底图再跑一次" : "生成重绘"}
    </button>
  </div>;
}
