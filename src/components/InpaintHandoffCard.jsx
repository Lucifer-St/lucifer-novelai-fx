import { Brush } from "lucide-react";
import "./inpaint-handoff.css";

// 局部重绘的蒙版编辑已整体迁入修图工坊；主画布只显示当前底图+蒙版的缩略预览和编辑入口。
export default function InpaintHandoffCard({ source, mask, width, height, onEdit }) {
  return (
    <div className="pe-inpaint-handoff-card" data-testid="inpaint-handoff-card">
      <span className="pe-inpaint-handoff-thumb">
        {source ? <img src={source} alt="局部重绘底图缩略图" /> : <Brush size={22} />}
        {source && mask ? (
          <span
            className="pe-inpaint-handoff-overlay"
            data-testid="inpaint-handoff-mask"
            aria-hidden="true"
            style={{ WebkitMaskImage: `url("${mask}")`, maskImage: `url("${mask}")` }}
          />
        ) : null}
      </span>
      <span className="pe-inpaint-handoff-meta">
        <strong>{mask ? "蒙版已就绪" : "还没有蒙版"}</strong>
        <small>
          {width} × {height}，紫色 / 白色区域重绘。蒙版在修图工坊的「局部重绘」页编辑，应用后回到这里，不会自动生成。
        </small>
      </span>
      <button type="button" className="button" onClick={onEdit} disabled={!source}>
        <Brush size={14} /> 在修图工坊中编辑蒙版
      </button>
    </div>
  );
}
