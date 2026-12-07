<script setup lang="ts">
import { computed } from 'vue'
import { BLIND_APPEARANCE, redactBlindText, type BlindPaper } from '../domain/blind'

const props = defineProps<{ paper: BlindPaper }>()

/** 卷面附言在渲染前再脱敏一次，确保任何来源的文本都不带班名/原号。 */
const safeNote = computed(() => redactBlindText(props.paper.note))
</script>

<template>
  <article class="blind-paper" data-testid="blind-paper-sheet" :data-code="paper.code" :aria-label="`复评卷 ${paper.code}`">
    <header class="paper-head">
      <span class="paper-org">洇墨课堂 · 盲评交接台</span>
      <span class="paper-round">第二轮 · 复评卷</span>
    </header>

    <div class="paper-code-row">
      <span class="paper-code-label">复评代号</span>
      <strong class="paper-code" data-testid="paper-code">{{ paper.code }}</strong>
      <span class="paper-code-hint">请评委只按此代号交回</span>
    </div>

    <figure class="paper-specimen">
      <svg class="paper-band-figure" viewBox="0 0 360 132" role="img" aria-label="两条盲样外观一致：三条斑带">
        <rect x="26" y="52" width="308" height="30" rx="3" class="band-strip" />
        <line x1="48" y1="44" x2="48" y2="90" class="band-origin" />
        <line x1="312" y1="44" x2="312" y2="90" class="band-front" />
        <rect x="112" y="55" width="22" height="24" rx="10" class="band b1" />
        <rect x="176" y="57" width="14" height="20" rx="7" class="band b2" />
        <rect x="246" y="57" width="12" height="20" rx="6" class="band b3" />
        <text x="48" y="108" text-anchor="middle" class="band-axis-text">起点</text>
        <text x="312" y="108" text-anchor="middle" class="band-axis-text">水前沿</text>
      </svg>
      <figcaption class="paper-appearance">{{ BLIND_APPEARANCE }}</figcaption>
    </figure>

    <div class="paper-fill-grid">
      <div class="paper-score-field">
        <span class="paper-field-label">复评得分</span>
        <span class="paper-blank" aria-hidden="true" />
        <span class="paper-unit">分（0–100）</span>
      </div>
      <div class="paper-remark-field">
        <span class="paper-field-label">评委备注</span>
        <span class="paper-write-lines" aria-hidden="true"><i /><i /></span>
      </div>
    </div>

    <p v-if="safeNote" class="paper-note" data-testid="paper-note">
      <span class="paper-note-tag">交接附言</span>{{ safeNote }}
    </p>

    <footer class="paper-foot">
      本卷只载复评代号与外观记录；班名、原号、第一轮初评分及代号映射均不在卷上出现。
    </footer>
  </article>
</template>

<style scoped>
.blind-paper {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 13px;
  padding: 22px 24px 18px;
  background:
    linear-gradient(180deg, rgba(255, 255, 255, .65), rgba(255, 255, 255, 0) 38%),
    #fbf6e9;
  color: #2c261c;
  border: 1px solid #d9cdb0;
  border-radius: 3px;
  box-shadow: 0 10px 26px -16px rgba(60, 45, 20, .55);
  text-align: left;
}
.paper-head { display: flex; justify-content: space-between; align-items: baseline; gap: 12px; border-bottom: 2px solid #2c261c; padding-bottom: 8px; }
.paper-org { font-size: 12px; letter-spacing: .14em; color: #6f6248; }
.paper-round { font-size: 15px; font-weight: 600; letter-spacing: .08em; }
.paper-code-row { display: flex; align-items: baseline; gap: 12px; flex-wrap: wrap; }
.paper-code-label { font-size: 13px; font-weight: 600; color: #6f6248; }
.paper-code { font-family: var(--code); font-size: 26px; font-weight: 600; letter-spacing: .12em; color: #1f1a12; }
.paper-code-hint { font-size: 12px; color: #8a7c5e; }
.paper-specimen { margin: 0; border: 1px dashed #c8b991; background: rgba(255, 255, 255, .5); padding: 8px 12px 10px; }
.paper-band-figure { width: 100%; height: auto; display: block; }
.band-strip { fill: #f1e7cf; stroke: #c3b38c; stroke-width: 1.5; }
.band-origin { stroke: #8a7c5e; stroke-width: 1.5; }
.band-front { stroke: #8a7c5e; stroke-width: 1.5; stroke-dasharray: 4 3; }
.band { fill: #7c6a86; opacity: .82; }
.band.b2 { fill: #8a6f7d; }
.band.b3 { fill: #6f7d86; }
.band-axis-text { font-size: 11px; fill: #8a7c5e; font-family: var(--heading); }
.paper-appearance { margin: 4px 0 0; font-size: 12.5px; line-height: 1.55; color: #574c37; }
.paper-fill-grid { display: grid; gap: 10px; }
.paper-score-field { display: flex; align-items: flex-end; gap: 10px; }
.paper-field-label { font-size: 13px; font-weight: 600; white-space: nowrap; }
.paper-blank { flex: 1; min-width: 90px; height: 30px; border-bottom: 1.5px solid #6f6248; }
.paper-unit { font-size: 12px; color: #8a7c5e; white-space: nowrap; }
.paper-remark-field { display: grid; gap: 5px; }
.paper-write-lines { display: grid; gap: 14px; }
.paper-write-lines i { display: block; height: 0; border-bottom: 1px solid #c3b38c; }
.paper-note { margin: 0; padding: 8px 10px; background: rgba(124, 106, 134, .1); border-left: 3px solid #7c6a86; font-size: 12.5px; line-height: 1.6; color: #4a4132; white-space: pre-wrap; overflow-wrap: anywhere; }
.paper-note-tag { display: inline-block; margin-right: 8px; font-weight: 600; color: #5d4f70; }
.paper-foot { margin: 0; padding-top: 8px; border-top: 1px dotted #c8b991; font-size: 11.5px; line-height: 1.6; color: #8a7c5e; }
@media print {
  .blind-paper { box-shadow: none; border-color: #999; break-inside: avoid; }
}
</style>
