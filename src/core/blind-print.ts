import { BLIND_APPEARANCE, redactBlindText, type BlindPaper } from '../domain/blind'

/** 打开只含卷面内容的打印窗口（班名/原号已脱敏），供老师打印发卷。 */
export function printBlindPaper(paper: BlindPaper) {
  const note = redactBlindText(paper.note)
  const html = `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8" />
<title>复评卷 ${paper.code}</title>
<style>
  body { font-family: "PingFang SC", "Microsoft YaHei", sans-serif; color: #2c261c; margin: 32px; }
  .sheet { max-width: 720px; margin: 0 auto; border: 1px solid #d9cdb0; padding: 28px 30px; background: #fbf6e9; }
  header { display:flex; justify-content:space-between; border-bottom: 2px solid #2c261c; padding-bottom: 8px; font-size: 13px; letter-spacing: .12em; color: #6f6248; }
  .round { font-size: 16px; font-weight: 700; color: #2c261c; }
  .code-row { display:flex; align-items:baseline; gap: 14px; margin: 18px 0 14px; }
  .code-label { font-size: 14px; font-weight: 700; color: #6f6248; }
  .code { font-family: ui-monospace, Menlo, Consolas, monospace; font-size: 30px; font-weight: 700; letter-spacing: .14em; }
  .spec { border: 1px dashed #c8b991; background: rgba(255,255,255,.5); padding: 12px 14px; margin: 0 0 16px; }
  .strip { position: relative; height: 34px; background: #f1e7cf; border: 1.5px solid #c3b38c; border-radius: 4px; margin: 26px 8px 10px; }
  .band { position: absolute; top: 4px; height: 24px; border-radius: 12px; background: #7c6a86; opacity: .85; }
  .axis { font-size: 12px; color: #8a7c5e; display:flex; justify-content: space-between; padding: 0 4px; }
  .appearance { font-size: 13px; color: #574c37; margin: 8px 0 0; }
  .score { display:flex; align-items:flex-end; gap: 10px; margin: 18px 0; font-size: 15px; font-weight: 700; }
  .blank { flex: 1; border-bottom: 1.5px solid #6f6248; height: 30px; }
  .unit { font-size: 12px; font-weight: 400; color: #8a7c5e; }
  .remark-label { font-size: 14px; font-weight: 700; }
  .lines { display:grid; gap: 16px; margin-top: 8px; }
  .lines i { border-bottom: 1px solid #c3b38c; height: 0; }
  .note { margin-top: 16px; padding: 8px 12px; background: rgba(124,106,134,.1); border-left: 3px solid #7c6a86; font-size: 13px; white-space: pre-wrap; }
  footer { margin-top: 20px; padding-top: 8px; border-top: 1px dotted #c8b991; font-size: 11.5px; color: #8a7c5e; line-height: 1.7; }
</style>
</head>
<body>
  <section class="sheet">
    <header><span>洇墨课堂 · 盲评交接台</span><span class="round">第二轮 · 复评卷</span></header>
    <div class="code-row"><span class="code-label">复评代号</span><span class="code">${paper.code}</span></div>
    <figure class="spec" style="margin-left:0">
      <div class="strip">
        <span class="band" style="left:24%;width:22px"></span>
        <span class="band" style="left:47%;width:14px;background:#8a6f7d"></span>
        <span class="band" style="left:69%;width:12px;background:#6f7d86"></span>
      </div>
      <div class="axis"><span>起点</span><span>水前沿</span></div>
      <p class="appearance">${BLIND_APPEARANCE}</p>
    </figure>
    <div class="score"><span>复评得分</span><span class="blank"></span><span class="unit">分（0–100）</span></div>
    <div class="remark-label">评委备注</div>
    <div class="lines"><i></i><i></i></div>
    ${note ? `<div class="note">交接附言（已隐去班名与原号）：${note}</div>` : ''}
    <footer>本卷只载复评代号与外观记录；班名、原号、第一轮初评分及代号映射均不在卷上出现。</footer>
  </section>
  <script>window.onload = function () { window.print() }<\/script>
</body>
</html>`
  try {
    const win = window.open('', '_blank', 'width=820,height=900')
    if (!win) return
    win.document.open()
    win.document.write(html)
    win.document.close()
  } catch {
    // 弹窗被拦截时静默：页面内仍有完整卷面预览。
  }
}
