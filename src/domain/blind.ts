/**
 * 双轮盲评交接领域模型。
 *
 * 场景：甲班、乙班各有一张「一号纸条」，斑带外观完全相同；同一位评委做两轮
 * 盲评，第一轮（初评）分数由评委留存。第二轮（复评）启用与原号、初评代号都
 * 不同的一次性随机代号，代号与原条的映射在揭盲前密封；收卷按代号归条，
 * 同一代号重试只做幂等更新；揭盲后才按班级与原号并排展示两轮分数。
 */

export type BlindClassKey = 'jia' | 'yi'

export interface BlindSlip {
  /** 密封底档中的稳定主键 */
  id: string
  classKey: BlindClassKey
  /** 真实班名，仅出现在教师底档与揭盲后的对照表里 */
  className: string
  /** 班内原号（两张都是一号） */
  originalNo: number
  /** 真实身份标签，如「甲班 · 一号」 */
  originalLabel: string
  /** 与班别、原号无关的外观描述，两条完全一致，可印在卷面上 */
  appearance: string
}

export interface BlindPaper {
  /** 复评代号：卷面上唯一可见标识，随机、不复用初评代号或原号 */
  code: string
  round: 2
  /** 密封映射：代号 -> 原条 */
  slipId: string
  issuedAt: string
  /** 已脱敏的卷面附言（班名、原号已遮隐） */
  note: string
}

export interface BlindReturnAttempt {
  at: string
  score: number
  remark: string
  kind: 'first' | 'retry'
}

export interface BlindReturn {
  /** 以代号为幂等键：一张卷只对应一条计分记录 */
  code: string
  slipId: string
  score: number
  remark: string
  returnedAt: string
  /** 同一代号累计登记次数（首次 + 重试） */
  attempts: number
  history: BlindReturnAttempt[]
}

export type BlindAuditKind = 'initial' | 'issue' | 'collect' | 'retry' | 'reject' | 'unblind' | 'reset'

export interface BlindAuditEvent {
  id: string
  at: string
  kind: BlindAuditKind
  message: string
}

export interface BlindSession {
  slips: BlindSlip[]
  /** slipId -> 初评分；null 表示缺第一轮，展示留空 */
  initial: Record<string, number | null>
  initialSavedAt: string | null
  batchId: string | null
  issuedAt: string | null
  papers: BlindPaper[]
  /** 按首次交回顺序排列（即乱序交回的实际顺序） */
  returns: BlindReturn[]
  audit: BlindAuditEvent[]
  unblinded: boolean
  unblindedAt: string | null
}

export interface CollectBlindInput {
  code: string
  score: number
  remark: string
}

export interface BlindCompareRow {
  slip: BlindSlip
  initialScore: number | null
  review: BlindReturn | null
  reviewScore: number | null
  /** 复评 - 初评；任一轮缺失则为 null（单元格留空） */
  diff: number | null
  missing: Array<'initial' | 'review'>
  ready: boolean
}

export const BLIND_SCORE_MIN = 0
export const BLIND_SCORE_MAX = 100

/** 两条盲样外观一致：只描述斑带，不出现班名与原号。 */
export const BLIND_APPEARANCE = '灰墨分色纸条：三条斑带的位置与宽窄，两条外观完全一致'

export const blindSlips: BlindSlip[] = [
  {
    id: 'blind-jia-no1',
    classKey: 'jia',
    className: '甲班',
    originalNo: 1,
    originalLabel: '甲班 · 一号',
    appearance: BLIND_APPEARANCE,
  },
  {
    id: 'blind-yi-no1',
    classKey: 'yi',
    className: '乙班',
    originalNo: 1,
    originalLabel: '乙班 · 一号',
    appearance: BLIND_APPEARANCE,
  },
]

/** 演示用初评分：评委手里留存的第一轮判读（教师登记入密封台账）。 */
export const seedInitialScores: Record<string, number | null> = {
  [blindSlips[0].id]: 88,
  [blindSlips[1].id]: 85,
}

function nowIso(): string {
  return new Date().toISOString()
}

function audit(kind: BlindAuditKind, message: string): BlindAuditEvent {
  return { id: crypto.randomUUID(), at: nowIso(), kind, message }
}

export function createBlindSession(): BlindSession {
  return {
    slips: blindSlips.map(slip => ({ ...slip })),
    initial: { ...seedInitialScores },
    initialSavedAt: nowIso(),
    batchId: null,
    issuedAt: null,
    papers: [],
    returns: [],
    audit: [
      audit('reset', '交接台初始化：甲乙班各一张一号盲样（斑带外观相同），已登记评委留存的初评分。'),
    ],
    unblinded: false,
    unblindedAt: null,
  }
}

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789' // 去掉易混的 I/O/0/1，代号本身不含原号数字 1

function randomCodeSuffix(length = 4): string {
  const buffer = new Uint32Array(length)
  crypto.getRandomValues(buffer)
  let out = ''
  for (let i = 0; i < length; i += 1) out += CODE_ALPHABET[buffer[i] % CODE_ALPHABET.length]
  return out
}

export function makeReviewCode(existing: Set<string>): string {
  for (let attempt = 0; attempt < 60; attempt += 1) {
    const code = `R2-${randomCodeSuffix()}`
    if (!existing.has(code)) return code
  }
  return `R2-${Date.now().toString(36).toUpperCase()}`
}

/**
 * 卷面上的一切自由文本（含备注/附言）都要遮隐班名与原号。
 * 仅用于印卷与卷面呈现；揭盲后的对照表保留原文。
 */
export function redactBlindText(input: unknown): string {
  if (input === null || input === undefined) return ''
  let text = String(input)
  // 甲班 / 乙班 / 甲组 / 乙组（允许中间空白）
  text = text.replace(/[甲乙丙丁戊己庚辛壬癸]\s*[班组]/g, token => token.replace(/[甲乙丙丁戊己庚辛壬癸]/, '█'))
  // 裸班别指代（如「甲的那条」）
  text = text.replace(/[甲乙](?![A-Za-z0-9])/g, '█')
  // 阿拉伯数字或中文数字 + 号（一号、1 号、12号）
  text = text.replace(/[0-9０-９]+\s*号/g, '█号')
  text = text.replace(/[一二三四五六七八九十百千两]+\s*号/g, '█号')
  // 编号 / 原号 / 序号 / No. / # 后的号码
  text = text.replace(/(?:No\.?|编号|原号|序号)\s*[:：]?\s*[0-9０-９一二三四五六七八九十]+/gi, '编号 █')
  text = text.replace(/[#＃]\s*[0-9０-９]+/g, '#█')
  return text
}

function shuffle<T>(items: T[]): T[] {
  const copy = [...items]
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const buffer = new Uint32Array(1)
    crypto.getRandomValues(buffer)
    const j = buffer[0] % (i + 1)
    ;[copy[i], copy[j]] = [copy[j], copy[i]]
  }
  return copy
}

export interface BlindMutationResult {
  session?: BlindSession
  error?: string
}

/** 登记 / 修改初评分。草稿值为空串表示该条缺第一轮（留空）。 */
export function saveInitialScores(session: BlindSession, drafts: Record<string, string | number>): BlindMutationResult {
  const initial: Record<string, number | null> = {}
  const parts: string[] = []
  for (const slip of session.slips) {
    // 数字输入框经 v-model 可能给出 number，统一转字符串再判空。
    const raw = String(drafts[slip.id] ?? '').trim()
    if (raw === '') {
      initial[slip.id] = null
      parts.push(`${slip.originalLabel} 缺初评`)
      continue
    }
    const score = Number(raw)
    if (!Number.isFinite(score) || score < BLIND_SCORE_MIN || score > BLIND_SCORE_MAX) {
      return { error: `「${slip.originalLabel}」的初评分需是 ${BLIND_SCORE_MIN}–${BLIND_SCORE_MAX} 之间的数字；不需要时请留空。` }
    }
    initial[slip.id] = Math.round(score * 100) / 100
    parts.push(`${slip.originalLabel} ${formatScore(initial[slip.id])} 分`)
  }
  return {
    session: {
      ...session,
      initial,
      initialSavedAt: nowIso(),
      audit: [...session.audit, audit('initial', `登记初评分（评委留存）：${parts.join('；')}。`)],
    },
  }
}

/**
 * 发卷：为每条原条生成一张复评卷，代号全新随机并与原条随机配对。
 * 已有批次时幂等返回原批次，不重复发卷、不产生第二套代号。
 */
export function issueReviewBatch(session: BlindSession, noteRaw: string): BlindMutationResult {
  if (session.papers.length > 0) return { session }
  const note = redactBlindText(noteRaw)
  const paired = shuffle(session.slips)
  const used = new Set<string>()
  const issuedAt = nowIso()
  const papers: BlindPaper[] = paired.map(slip => {
    const code = makeReviewCode(used)
    used.add(code)
    return { code, round: 2, slipId: slip.id, issuedAt, note }
  })
  const codeList = papers.map(paper => paper.code).join('、')
  return {
    session: {
      ...session,
      batchId: crypto.randomUUID(),
      issuedAt,
      papers,
      audit: [
        ...session.audit,
        audit('issue', `发放复评卷 ${papers.length} 张，启用全新随机代号 ${codeList}；不复用初评代号与原号，代号映射密封。${note ? `卷面附言已遮隐：${note}` : ''}`),
      ],
    },
  }
}

export function normalizeCode(raw: string): string {
  return raw.trim().toUpperCase().replace(/\s+/g, '')
}

/**
 * 收卷：按代号把乱序交回的答卷归到原条。
 * 同一代号重复提交视为重试，原地更新同一条计分（attempts+1），绝不新增分数行。
 */
export function collectReviewReturn(session: BlindSession, input: CollectBlindInput): BlindMutationResult {
  const code = normalizeCode(input.code)
  if (!code) return { error: '请填写卷面上的复评代号。' }
  if (input.score === null || Number.isNaN(input.score) || !Number.isFinite(input.score)) {
    return { error: `代号 ${code} 的复评分尚未填写。` }
  }
  if (input.score < BLIND_SCORE_MIN || input.score > BLIND_SCORE_MAX) {
    return { error: `代号 ${code} 的复评分需在 ${BLIND_SCORE_MIN}–${BLIND_SCORE_MAX} 之间。` }
  }
  const score = Math.round(input.score * 100) / 100
  const remark = input.remark.trim()
  const at = nowIso()
  const paper = session.papers.find(item => item.code === code)

  if (!paper) {
    return {
      error: `代号 ${code} 不在本批复评卷中，无法归条；请核对卷面代号后重试。`,
      session: {
        ...session,
        audit: [...session.audit, audit('reject', `收卷被退回：代号 ${code} 查无对应复评卷，未计分。`)],
      },
    }
  }

  const existing = session.returns.find(item => item.code === code)
  if (existing) {
    const retry: BlindReturnAttempt = { at, score, remark, kind: 'retry' }
    const updated: BlindReturn = {
      ...existing,
      score,
      remark,
      returnedAt: at,
      attempts: existing.attempts + 1,
      history: [...existing.history, retry],
    }
    return {
      session: {
        ...session,
        returns: session.returns.map(item => (item.code === code ? updated : item)),
        audit: [
          ...session.audit,
          audit('retry', `代号 ${code} 重试收卷（第 ${updated.attempts} 次登记）：更新为 ${formatScore(score)} 分；同一原条只计一次，不重复计分。`),
        ],
      },
    }
  }

  const record: BlindReturn = {
    code,
    slipId: paper.slipId,
    score,
    remark,
    returnedAt: at,
    attempts: 1,
    history: [{ at, score, remark, kind: 'first' }],
  }
  return {
    session: {
      ...session,
      returns: [...session.returns, record],
      audit: [
        ...session.audit,
        audit('collect', `收到代号 ${code} 的复评卷（交回顺序第 ${session.returns.length + 1}），已按密封映射归到原条，复评 ${formatScore(score)} 分。`),
      ],
    },
  }
}

export function unblindSession(session: BlindSession): BlindMutationResult {
  if (session.unblinded) return { session }
  const rows = compareRows(session)
  const ready = rows.filter(row => row.ready).length
  return {
    session: {
      ...session,
      unblinded: true,
      unblindedAt: nowIso(),
      audit: [
        ...session.audit,
        audit('unblind', `揭盲完成：按班级与原号并排展示两轮分数；${ready}/${rows.length} 条两轮齐备可核对分差，缺轮单元格留空。`),
      ],
    },
  }
}

export function compareRows(session: BlindSession): BlindCompareRow[] {
  return [...session.slips]
    .sort((a, b) => a.classKey.localeCompare(b.classKey) || a.originalNo - b.originalNo)
    .map(slip => {
      const initialScore = session.initial[slip.id] ?? null
      const review = session.returns.find(item => item.slipId === slip.id) ?? null
      const reviewScore = review?.score ?? null
      const missing: Array<'initial' | 'review'> = []
      if (initialScore === null) missing.push('initial')
      if (reviewScore === null) missing.push('review')
      const diff = initialScore !== null && reviewScore !== null
        ? Math.round((reviewScore - initialScore) * 100) / 100
        : null
      return { slip, initialScore, review, reviewScore, diff, missing, ready: missing.length === 0 }
    })
}

export interface BlindReadiness {
  total: number
  ready: number
  missingInitial: number
  missingReview: number
  collectedCodes: number
  issued: number
}

export function readiness(session: BlindSession): BlindReadiness {
  const rows = compareRows(session)
  return {
    total: rows.length,
    ready: rows.filter(row => row.ready).length,
    missingInitial: rows.filter(row => row.missing.includes('initial')).length,
    missingReview: rows.filter(row => row.missing.includes('review')).length,
    collectedCodes: session.returns.length,
    issued: session.papers.length,
  }
}

export function formatScore(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return ''
  return new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 2 }).format(value)
}

/** 揭盲后导出的对照凭证内容。 */
export function buildBlindExport(session: BlindSession) {
  return {
    场景: '甲乙班一号纸条双轮盲评交接',
    导出时间: nowIso(),
    规则: '复评使用一次性随机代号，卷面上隐去班名与原号（含备注）；乱序交回按代号归条；同代号重试幂等不重复计分；缺一轮留空；揭盲后按班和原号并排展示。',
    对照: compareRows(session).map(row => ({
      班级: row.slip.className,
      原号: row.slip.originalNo,
      原标签: row.slip.originalLabel,
      初评分: row.initialScore,
      复评分: row.reviewScore,
      分差_复评减初评: row.diff,
      复评代号: row.review?.code ?? null,
      复评备注: row.review?.remark ?? '',
      收卷登记次数: row.review?.attempts ?? 0,
      缺轮: row.missing,
    })),
    复评卷: session.papers.map(paper => ({
      代号: paper.code,
      对应原条: session.unblinded ? paper.slipId : '密封',
      卷面附言_脱敏: paper.note,
      发放时间: paper.issuedAt,
    })),
    交接日志: session.audit,
  }
}
