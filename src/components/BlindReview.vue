<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { useWorkspace, workspace } from '../store'
import { exportBlindComparison } from '../core/exports'
import { printBlindPaper } from '../core/blind-print'
import { rowTime } from '../core/workspace'
import BlindPaperSheet from './BlindPaperSheet.vue'
import {
  compareRows,
  formatScore,
  readiness,
  normalizeCode,
  type BlindAuditKind,
  type BlindCompareRow,
  type BlindPaper,
  type BlindSession,
} from '../domain/blind'

const app = useWorkspace()
const session = computed<BlindSession>(() => app.state.blind)
const isReader = computed(() => app.state.role === 'reader')

/* ① 初评分台账（教师底档） */
const initialDrafts = reactive<Record<string, string | number>>({})
for (const slip of session.value.slips) {
  initialDrafts[slip.id] = session.value.initial[slip.id] === null
    ? ''
    : String(session.value.initial[slip.id])
}
const initialError = ref('')
const initialOk = ref('')

function saveInitial(showMessage = true): boolean {
  initialError.value = ''
  initialOk.value = ''
  const error = workspace.saveBlindInitial({ ...initialDrafts })
  if (error) {
    initialError.value = error
    return false
  }
  if (showMessage) initialOk.value = '初评分已登记进密封台账；这些分数不会出现在任何复评卷面上。'
  return true
}

/* ② 发卷 */
const issueNote = ref('')
const issueError = ref('')
const issueOk = ref('')
const issueBusy = ref(false)
const papers = computed<BlindPaper[]>(() => session.value.papers)
const issued = computed(() => papers.value.length > 0)

function doIssue() {
  issueError.value = ''
  issueOk.value = ''
  if (!saveInitial(false)) return
  issueBusy.value = true
  const error = workspace.issueBlind(issueNote.value)
  issueBusy.value = false
  if (error) {
    issueError.value = error
    return
  }
  issueNote.value = ''
  issueOk.value = '已发卷：两张复评卷各配一个全新随机代号，代号与班名、原号的映射已密封。'
}

/* ③ 收卷 */
const codeInput = ref('')
// type=number 的 v-model 在交互后可能给出 number，提交时统一归一化。
const scoreRaw = ref<string | number>('')
const remarkInput = ref('')
const collectError = ref('')
const collectOk = ref('')
const collectBusy = ref(false)
const collectPanel = ref<HTMLElement | null>(null)

function focusCollect(code: string) {
  codeInput.value = code
  collectError.value = ''
  collectOk.value = ''
  collectPanel.value?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}

function editReturn(code: string) {
  const record = session.value.returns.find(item => item.code === code)
  if (!record) return
  codeInput.value = record.code
  scoreRaw.value = String(record.score)
  remarkInput.value = record.remark
  collectError.value = ''
  collectOk.value = `正在更正代号 ${code} 的答卷；再次提交属于重试，只更新同一条记录，不重复计分。`
  collectPanel.value?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}

function submitCollect() {
  if (collectBusy.value) return
  collectError.value = ''
  collectOk.value = ''
  const rawScore = scoreRaw.value
  const scoreEmpty = rawScore === '' || rawScore === null || rawScore === undefined
    || (typeof rawScore === 'string' && rawScore.trim() === '')
  const score = scoreEmpty ? Number.NaN : Number(rawScore)
  collectBusy.value = true
  const error = workspace.collectBlindReturn({ code: codeInput.value, score, remark: remarkInput.value })
  collectBusy.value = false
  if (error) {
    collectError.value = error
    return
  }
  const code = normalizeCode(codeInput.value)
  collectOk.value = `收卷成功：代号 ${code} 已按密封映射归到原条。乱序交回不影响归条；同一代号重试只更新、不重复计分。`
  codeInput.value = ''
  scoreRaw.value = ''
  remarkInput.value = ''
}

/* ④ 揭盲对照 */
const revealError = ref('')
function doUnblind() {
  revealError.value = ''
  if (!saveInitial(false)) {
    revealError.value = initialError.value
    return
  }
  const error = workspace.unblindBlind()
  if (error) revealError.value = error
}
function doExport() {
  exportBlindComparison(session.value)
}

/* 重置演练（二次确认） */
const resetArmed = ref(false)
function doReset() {
  const error = workspace.resetBlind()
  if (error) {
    revealError.value = error
    return
  }
  const fresh = workspace.state().blind
  for (const slip of fresh.slips) {
    initialDrafts[slip.id] = fresh.initial[slip.id] === null ? '' : String(fresh.initial[slip.id])
  }
  issueNote.value = ''
  issueError.value = ''
  issueOk.value = ''
  codeInput.value = ''
  scoreRaw.value = ''
  remarkInput.value = ''
  collectError.value = ''
  collectOk.value = ''
  revealError.value = ''
  initialError.value = ''
  initialOk.value = ''
  resetArmed.value = false
}

/* 派生视图 */
const rows = computed<BlindCompareRow[]>(() => compareRows(session.value))
const summary = computed(() => readiness(session.value))
const auditRows = computed(() => [...session.value.audit].reverse())
const stepIndex = computed(() => {
  if (session.value.unblinded) return 4
  if (session.value.returns.length > 0) return 3
  if (session.value.papers.length > 0) return 2
  return 1
})
const steps = ['登记初评分', '发放复评卷', '乱序收卷归条', '揭盲核对分差']
const auditKindLabel: Record<BlindAuditKind, string> = {
  initial: '初评',
  issue: '发卷',
  collect: '收卷',
  retry: '重试',
  reject: '退回',
  unblind: '揭盲',
  reset: '初始化',
}

function scoreText(value: number | null | undefined) {
  return formatScore(value)
}
function diffText(row: BlindCompareRow) {
  return row.diff === null ? '' : `${row.diff > 0 ? '+' : ''}${formatScore(row.diff)}`
}
function returnOf(code: string) {
  return session.value.returns.find(item => item.code === code) ?? null
}
function rowOfSlip(slipId: string) {
  return rows.value.find(row => row.slip.id === slipId) ?? null
}
function printPaper(paper: BlindPaper) {
  printBlindPaper(paper)
}
</script>

<template>
  <section class="blind-wrap" data-testid="blind-review">
    <!-- 说明与盲评边界：老师据此判断流程，评委据此知道自己能认出什么 -->
    <section class="panel blind-intro" data-testid="blind-intro">
      <div class="blind-intro-copy">
        <span class="hero-kicker">课堂交接 · 两轮盲评</span>
        <h2>发复评卷、乱序收卷，揭盲后并排核对分差</h2>
        <p>
          甲乙班各有一张一号纸条，斑带外观相同；同一位评委做两轮盲评，初评分仍留在评委手里。
          复评卷<strong>不沿用原号或初评代号</strong>，改用每张卷独有的全新随机代号：
          评委在卷面上只能认出代号和相同外观，无法当场把复评判读与手里的初评分对上，也就不能认号照抄。
        </p>
        <ol class="blind-steps" aria-label="交接流程进度">
          <li v-for="(label, index) in steps" :key="label" :class="{ done: stepIndex > index + 1 || (stepIndex === 4), current: stepIndex === index + 1 }">
            <span class="step-dot">{{ index + 1 }}</span><span>{{ label }}</span>
          </li>
        </ol>
      </div>
      <div class="blind-boundary">
        <div class="boundary-col boundary-visible" data-testid="judge-can-see">
          <h3>评委在卷面上能认出</h3>
          <ul>
            <li>本轮专属的<strong>随机复评代号</strong>（如 R2-7K3M）</li>
            <li>两条纸条<strong>完全相同的斑带外观</strong></li>
            <li>自己填写的复评分数与备注</li>
          </ul>
        </div>
        <div class="boundary-col boundary-sealed" data-testid="judge-cannot-see">
          <h3>卷上隐去 · 揭盲前密封</h3>
          <ul>
            <li>班名（甲班、乙班）</li>
            <li>原号（一号），<strong>连备注也自动遮隐</strong></li>
            <li>第一轮初评分，以及代号到原条的映射</li>
          </ul>
        </div>
      </div>
    </section>

    <!-- ① 初评分台账：教师底档，不印上卷面 -->
    <section class="panel blind-stage" data-testid="initial-panel">
      <div class="stage-head">
        <h2><span class="stage-no">①</span>初评分台账<span class="stage-sub">评委手里的第一轮分数，由老师登记入密封底档</span></h2>
        <StatusPill :tone="initialError ? 'warn' : 'good'">{{ session.initialSavedAt ? '初评已登记' : '待登记' }}</StatusPill>
      </div>
      <div class="blind-master-grid">
        <article v-for="slip in session.slips" :key="slip.id" class="blind-master-card" :data-testid="`master-card-${slip.id}`">
          <div class="master-id">
            <strong>{{ slip.originalLabel }}</strong>
            <span class="pill neutral">教师底档 · 不印卷</span>
          </div>
          <label class="field">
            <span>初评分（第一轮）</span>
            <input
              :data-testid="`initial-score-${slip.id}`"
              v-model="initialDrafts[slip.id]"
              type="number"
              min="0"
              max="100"
              step="1"
              inputmode="decimal"
              :disabled="isReader"
              placeholder="0–100；留空表示缺第一轮"
            />
            <small>清空后保存即记为缺一轮，揭盲对照表中该格留空。</small>
          </label>
        </article>
      </div>
      <div class="actions action-row">
        <AppButton data-testid="initial-save" secondary :disabled="isReader" @click="saveInitial()">保存初评登记</AppButton>
        <p v-if="initialOk" class="inline-ok" data-testid="initial-ok">{{ initialOk }}</p>
      </div>
      <p v-if="initialError" class="feedback" role="alert" data-testid="initial-error">{{ initialError }}</p>
    </section>

    <!-- ② 发卷 -->
    <section class="panel blind-stage" data-testid="issue-panel">
      <div class="stage-head">
        <h2><span class="stage-no">②</span>发卷<span class="stage-sub">为甲乙两条一号盲样各签发一张复评卷，代号全新随机、随机配对</span></h2>
        <StatusPill :tone="issued ? 'good' : 'neutral'" data-testid="issue-status">{{ issued ? '已发卷 · 2 张' : '未发卷' }}</StatusPill>
      </div>
      <p class="blind-rule">
        为什么不复用代号：沿用旧代号时，评委拿着初评分就能<strong>当场查出同一条两次判读的差别</strong>，也可能<strong>认号照抄</strong>。
        本台发卷即生成新代号，旧号、班名与初评分都不进入卷面；映射保存在交接台内，揭盲前不对评委展示。
      </p>
      <label class="field blind-issue-note">
        <span>卷面附言（可选；若写有班名、原号，发卷时自动遮隐后才印上卷）</span>
        <textarea
          v-model="issueNote"
          rows="2"
          :disabled="isReader || issued"
          data-testid="issue-note"
          placeholder="例如：请按卷面上的代号独立评分，备注里不要写班级和原号。"
        />
      </label>
      <div class="actions action-row">
        <AppButton data-testid="issue-btn" primary :disabled="isReader || issued || issueBusy" @click="doIssue">
          {{ issued ? '复评卷已发放' : '发卷 · 生成两张复评卷' }}
        </AppButton>
        <AppButton v-if="issued" data-testid="issue-reprint-all" secondary @click="papers.forEach(paper => printPaper(paper))">打印全部卷面</AppButton>
        <p v-if="issueOk" class="inline-ok" role="status" data-testid="issue-ok">{{ issueOk }}</p>
      </div>
      <p v-if="issueError" class="feedback" role="alert" data-testid="issue-error">{{ issueError }}</p>

      <div v-if="papers.length" class="blind-papers-grid" data-testid="issued-papers">
        <div v-for="paper in papers" :key="paper.code" class="blind-paper-card" :data-testid="`paper-card-${paper.code}`">
          <BlindPaperSheet :paper="paper" />
          <div class="paper-card-foot">
            <StatusPill :tone="returnOf(paper.code) ? 'good' : 'warn'" :data-testid="`paper-return-status-${paper.code}`">
              {{ returnOf(paper.code) ? `已收卷 · 复评 ${scoreText(returnOf(paper.code)?.score)} 分` : `待交回 · ${rowOfSlip(paper.slipId)?.missing.includes('initial') ? '缺初评' : '复评未收'}` }}
            </StatusPill>
            <span v-if="rowOfSlip(paper.slipId)?.ready" class="ready-flag" data-testid="paper-ready-flag">两轮齐备 · 可核对分差</span>
            <div class="paper-card-actions">
              <AppButton class="small-button" data-testid="paper-collect-btn" secondary :disabled="isReader" @click="focusCollect(paper.code)">用此代号收卷</AppButton>
              <AppButton class="small-button" data-testid="paper-print-btn" secondary @click="printPaper(paper)">打印卷面</AppButton>
            </div>
          </div>
        </div>
      </div>
    </section>

    <!-- ③ 收卷 -->
    <section ref="collectPanel" class="panel blind-stage" data-testid="collect-panel">
      <div class="stage-head">
        <h2><span class="stage-no">③</span>收卷<span class="stage-sub">答卷乱序交回也各归原条：只认卷面上的代号</span></h2>
        <StatusPill :tone="summary.collectedCodes === summary.issued && summary.issued > 0 ? 'good' : 'warn'">
          已收 {{ summary.collectedCodes }} / {{ summary.issued || 2 }} 张
        </StatusPill>
      </div>
      <form class="blind-collect-form" data-testid="collect-form" @submit.prevent="submitCollect">
        <label class="field">
          <span>答卷代号 <small>按卷面填写，大小写与连字符均可</small></span>
          <input v-model="codeInput" list="blind-code-options" data-testid="collect-code" placeholder="如 R2-7K3M" :disabled="isReader" autocomplete="off" />
          <datalist id="blind-code-options">
            <option v-for="paper in papers" :key="paper.code" :value="paper.code" />
          </datalist>
        </label>
        <label class="field">
          <span>复评分</span>
          <input v-model="scoreRaw" data-testid="collect-score" type="number" min="0" max="100" step="0.5" inputmode="decimal" placeholder="0–100" :disabled="isReader" />
        </label>
        <label class="field blind-collect-remark">
          <span>卷上备注（誊录评委手写备注）</span>
          <textarea v-model="remarkInput" rows="2" data-testid="collect-remark" placeholder="可留空；备注中的班名、原号在卷面呈现时会遮隐" :disabled="isReader" />
        </label>
        <div class="blind-collect-submit">
          <AppButton data-testid="collect-submit" type="submit" primary :disabled="isReader || collectBusy">登记收卷 · 按代号归条</AppButton>
          <p class="collect-idem-note">同一代号重复交回或重复点击只做<strong>重试更新</strong>，该条两轮分数仍只计一次；填错可用下方「更正」重提。</p>
        </div>
      </form>
      <p v-if="collectError" class="feedback" role="alert" data-testid="collect-error">{{ collectError }}</p>
      <p v-if="collectOk" class="inline-ok" role="status" data-testid="collect-ok">{{ collectOk }}</p>

      <div class="table-scroll blind-returns-table">
        <table data-testid="returns-table">
          <thead>
            <tr>
              <th>交回顺序</th>
              <th>复评代号</th>
              <th>复评分</th>
              <th>备注</th>
              <th>登记次数</th>
              <th>交回时间</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(record, index) in session.returns" :key="record.code" :data-testid="`return-row-${record.code}`">
              <td class="num-cell">{{ index + 1 }}</td>
              <td><code class="code-text">{{ record.code }}</code></td>
              <td class="num-cell strong">{{ scoreText(record.score) }}</td>
              <td class="remark-cell">{{ record.remark || '—' }}</td>
              <td class="num-cell">
                <StatusPill :tone="record.attempts > 1 ? 'warn' : 'neutral'" :data-testid="`return-attempts-${record.code}`">
                  {{ record.attempts > 1 ? `重试 ${record.attempts - 1} 次（不重复计分）` : '首次登记' }}
                </StatusPill>
              </td>
              <td class="time-cell">{{ rowTime(record.returnedAt) }}</td>
              <td>
                <AppButton class="small-button" data-testid="return-edit-btn" secondary :disabled="isReader" @click="editReturn(record.code)">更正/重试</AppButton>
              </td>
            </tr>
            <tr v-if="!session.returns.length">
              <td colspan="7" class="table-empty">还没有收卷记录。两张复评卷可按任意顺序交回，逐张在上方登记；代号查不到会被退回且不计分。</td>
            </tr>
          </tbody>
        </table>
      </div>

      <details class="blind-audit" data-testid="audit-log">
        <summary>交接日志（发卷、收卷、重试、退回、揭盲全留痕）</summary>
        <ol>
          <li v-for="event in auditRows" :key="event.id" :data-testid="`audit-${event.kind}`">
            <StatusPill :tone="event.kind === 'reject' ? 'warn' : event.kind === 'retry' ? 'warn' : 'good'">{{ auditKindLabel[event.kind] }}</StatusPill>
            <span class="audit-time">{{ rowTime(event.at) }}</span>
            <span class="audit-message">{{ event.message }}</span>
          </li>
        </ol>
      </details>
    </section>

    <!-- ④ 揭盲与并排对照 -->
    <section class="panel blind-stage" data-testid="reveal-panel">
      <div class="stage-head">
        <h2><span class="stage-no">④</span>揭盲与两轮对照<span class="stage-sub">揭盲后按班级、原号并排显示初评与复评分数</span></h2>
        <StatusPill :tone="session.unblinded ? 'good' : 'neutral'" data-testid="unblind-status">{{ session.unblinded ? '已揭盲' : '映射密封中' }}</StatusPill>
      </div>

      <div class="readiness-strip" data-testid="readiness-strip">
        <div><strong>{{ summary.ready }} / {{ summary.total }}</strong><span>条两轮齐备，可核对分差</span></div>
        <div><strong>{{ summary.issued }}</strong><span>张复评卷已发</span></div>
        <div><strong>{{ summary.collectedCodes }}</strong><span>张复评卷已收</span></div>
        <div :class="{ warn: summary.missingReview > 0 || summary.missingInitial > 0 }">
          <strong>{{ summary.missingInitial + summary.missingReview }}</strong><span>轮次缺失（对照表留空）</span>
        </div>
      </div>

      <div v-if="!session.unblinded" class="blind-sealed" data-testid="sealed-panel">
        <p>
          代号映射仍在密封中。老师可在此看出核对时机：某条的<strong>初评分已登记且复评卷已收</strong>时即「可核对分差」；
          缺任意一轮的条目不影响揭盲，揭盲后对应分数格留空。
        </p>
        <div class="actions action-row">
          <AppButton data-testid="unblind-btn" primary :disabled="isReader" @click="doUnblind">揭盲 · 按班和原号并排显示两轮分数</AppButton>
          <p v-if="revealError" class="feedback" role="alert" data-testid="reveal-error">{{ revealError }}</p>
        </div>
        <p v-if="isReader" class="muted">访客身份仅可查看；切换到录入员后可执行揭盲。</p>
      </div>

      <template v-else>
        <p class="unblind-meta" data-testid="unblinded-at">已于 {{ rowTime(session.unblindedAt ?? '') }} 揭盲：下表按班级（甲班在前）与原号排列，两轮分数并排；分差 = 复评 − 初评。</p>
        <div class="table-scroll blind-compare-scroll">
          <table class="blind-compare-table" data-testid="compare-table">
            <thead>
              <tr>
                <th>班级</th>
                <th>原号</th>
                <th>斑带外观</th>
                <th class="num-head">初评分（第一轮）</th>
                <th class="num-head">复评分（第二轮）</th>
                <th class="num-head">分差（复评 − 初评）</th>
                <th>复评卷备注</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="row in rows" :key="row.slip.id" :data-testid="`compare-row-${row.slip.id}`">
                <td class="class-cell">{{ row.slip.className }}</td>
                <td><span class="orig-badge" :data-original-no="row.slip.originalNo">{{ row.slip.originalLabel.split(' · ')[1] }}</span></td>
                <td class="appearance-cell">{{ row.slip.appearance }}</td>
                <td class="num-cell score-cell" data-round="initial" :data-missing="row.initialScore === null">
                  {{ scoreText(row.initialScore) }}
                </td>
                <td class="num-cell score-cell strong" data-round="review" :data-missing="row.reviewScore === null">
                  {{ scoreText(row.reviewScore) }}
                </td>
                <td class="num-cell diff-cell" :class="row.diff === null ? '' : row.diff > 0 ? 'diff-up' : row.diff < 0 ? 'diff-down' : 'diff-flat'" data-testid="compare-diff">
                  {{ diffText(row) }}
                </td>
                <td class="remark-cell">{{ row.review?.remark || '' }}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <div class="actions action-row">
          <AppButton data-testid="export-blind-btn" secondary @click="doExport">导出揭盲对照 JSON</AppButton>
          <AppButton data-testid="reset-btn" secondary :disabled="isReader" @click="resetArmed = true">重置本次演练</AppButton>
          <span v-if="resetArmed" class="reset-confirm" data-testid="reset-confirm">
            <span>确认清空发卷、收卷与揭盲记录，恢复初始样例？</span>
            <AppButton class="small-button" data-testid="reset-confirm-yes" :disabled="isReader" @click="doReset">确认重置</AppButton>
            <AppButton class="small-button" data-testid="reset-confirm-no" secondary @click="resetArmed = false">取消</AppButton>
          </span>
        </div>
        <p v-if="revealError" class="feedback" role="alert">{{ revealError }}</p>
      </template>
    </section>
  </section>
</template>
