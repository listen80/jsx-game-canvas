// 导入存档的 DOM 对话框：画布引擎没有文本输入控件，导入需要粘贴 JSON，
// 这里用浏览器原生 DOM 覆盖层实现（仅导入期间存在，确认/取消即销毁）。
export default function openImportDialog({ onConfirm, onCancel }) {
  const wrap = document.createElement("div");
  wrap.style.cssText =
    "position:fixed;inset:0;background:rgba(0,0,0,.6);display:flex;align-items:center;justify-content:center;z-index:9999";

  const box = document.createElement("div");
  box.style.cssText =
    "background:#1e1c25;border:2px solid #c8a24a;border-radius:8px;padding:18px 20px;width:min(560px,90vw);font-family:monospace;color:#e8e2d0";
  box.innerHTML =
    '<div style="font-size:16px;margin-bottom:8px">导入存档</div>' +
    '<div style="font-size:12px;color:#9a94a8;margin-bottom:10px">粘贴导出的存档 JSON（完整导出包或单份存档均可），然后点「确认导入」。</div>';

  const area = document.createElement("textarea");
  area.style.cssText =
    "width:100%;height:180px;box-sizing:border-box;background:#141219;border:1px solid #55506a;color:#e8e2d0;font-size:12px;padding:8px;border-radius:4px;resize:vertical";
  area.placeholder = '{"version":1, ...}';
  box.appendChild(area);

  const err = document.createElement("div");
  err.style.cssText = "font-size:12px;color:#e06c5a;min-height:16px;margin:6px 0";
  box.appendChild(err);

  const row = document.createElement("div");
  row.style.cssText = "display:flex;gap:10px;justify-content:flex-end";

  const close = () => wrap.remove();

  const mkBtn = (text, bg, onClick) => {
    const btn = document.createElement("button");
    btn.textContent = text;
    btn.style.cssText = `padding:6px 18px;border:1px solid #c8a24a;border-radius:4px;background:${bg};color:#e8e2d0;cursor:pointer;font-size:14px`;
    btn.onclick = onClick;
    return btn;
  };

  row.appendChild(
    mkBtn("取消", "#3a3548", () => {
      close();
      onCancel && onCancel();
    })
  );
  row.appendChild(
    mkBtn("确认导入", "#7a5a1e", () => {
      let data = null;
      try {
        data = JSON.parse(area.value);
      } catch (e) {
        err.textContent = `JSON 解析失败：${e.message}`;
        return;
      }
      close();
      onConfirm && onConfirm(data);
    })
  );
  box.appendChild(row);

  // 点击遮罩不关闭，避免误触丢掉粘贴的长文本
  wrap.appendChild(box);
  document.body.appendChild(wrap);
  area.focus();
  return close;
}
