<script setup lang="ts">
import { computed, ref } from 'vue'
import { exportHandoff } from '../core/exports'
import { meta, rowTime } from '../core/workspace'
import { useWorkspace, workspace } from '../store'
import ResultPanel from '../components/ResultPanel.vue'
import SectionHead from '../components/SectionHead.vue'
import BlindReview from '../components/BlindReview.vue'

type HandoffTab = 'blind' | 'ledger'
const tab = ref<HandoffTab>('blind')

const app = useWorkspace()
const selected = ref('')
const note = ref('')
const error = ref('')
const run = computed(() => app.state.runs.find(row => row.id === selected.value) ?? app.state.runs[0])
const signed = computed(() => app.state.handoffs.find(item => item.runId === run.value?.id))
function choose(id: string) {
  selected.value = id
  note.value = ''
  error.value = ''
}
</script>

<template>
  <main>
    <SectionHead :title="meta.modules[3]" hint="办理双轮盲评的发卷、乱序收卷与揭盲对照；也可检查墨斑演算快照并签发交接凭证。" />
    <div class="handoff-tabs" role="tablist" aria-label="课堂交接业务">
      <button
        type="button"
        class="handoff-tab"
        role="tab"
        id="tab-blind"
        aria-controls="panel-blind"
        :aria-selected="tab === 'blind'"
        data-testid="handoff-tab-blind"
        @click="tab = 'blind'"
      >
        双轮盲评 · 发卷收卷
      </button>
      <button
        type="button"
        class="handoff-tab"
        role="tab"
        id="tab-ledger"
        aria-controls="panel-ledger"
        :aria-selected="tab === 'ledger'"
        data-testid="handoff-tab-ledger"
        @click="tab = 'ledger'"
      >
        墨斑演算 · 签发凭证
      </button>
    </div>

    <BlindReview v-if="tab === 'blind'" id="panel-blind" role="tabpanel" aria-labelledby="tab-blind" />

    <div v-else id="panel-ledger" role="tabpanel" aria-labelledby="tab-ledger">
      <div v-if="run" class="work-grid">
        <div class="result-stack">
          <section class="panel"><h2>演算历史</h2><div class="run-list">
            <button v-for="row in app.state.runs" :key="row.id" class="run-choice" :aria-pressed="run.id === row.id" @click="choose(row.id)">
              <strong>{{ row.scenario }}</strong><small>{{ rowTime(row.at) }} · {{ row.inputs.length }} 条输入</small>
            </button>
          </div></section>
          <section class="panel">
            <div class="actions"><h2>交接凭证</h2><StatusPill :tone="signed ? 'good' : 'neutral'">{{ signed ? '已签发' : '待签发' }}</StatusPill></div>
            <p v-if="signed" class="signed-note">{{ signed.note }}<br /><small>{{ rowTime(signed.at) }}</small></p>
            <label v-else class="field"><span>交接说明</span><textarea v-model="note" rows="3" :disabled="app.state.role !== 'reviewer'" /></label>
            <div class="actions action-row">
              <AppButton v-if="!signed" primary :disabled="app.state.role !== 'reviewer'" @click="error = workspace.sign(run.id, note)">{{ meta.handoff }}</AppButton>
              <AppButton :disabled="!signed || app.state.role === 'reader'" @click="exportHandoff(run, signed)">导出凭证</AppButton>
            </div>
            <p v-if="error" class="feedback" role="alert">{{ error }}</p>
            <p v-if="!signed && app.state.role !== 'reviewer'">请切换到复核员签发。</p>
          </section>
        </div>
        <ResultPanel :result="run.result" />
      </div>
      <section v-else class="empty">暂无结果。<RouterLink class="app-link" to="/workbench">前往{{ meta.modules[2] }}</RouterLink></section>
    </div>
  </main>
</template>
