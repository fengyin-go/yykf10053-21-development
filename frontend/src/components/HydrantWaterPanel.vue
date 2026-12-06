<template>
  <section class="water-panel hydrant-water-panel" data-testid="hydrant-water-panel">
    <div class="water-panel-head">
      <div>
        <h3 id="hydrant-water-title">水源标签磨损补办与核对</h3>
        <p>
          标签为空时进入待人工辨认空态；读取失败会说明原因，可重试拍摄，也可继续登记。
          人工辨认号、待核号和后补扫码证据分别留存；<strong>H9 与 H90 按完整编号精确区分</strong>。
        </p>
      </div>
      <div class="panel-head-actions">
        <RouterLink class="btn" to="/gear" data-testid="go-gear-water-check">前往车检用水核对</RouterLink>
        <button class="btn primary" type="button" data-testid="new-label-case" @click="openNewCase">
          新建标签补办
        </button>
        <button class="btn ghost" type="button" data-testid="reset-water-demo" @click="resetDemo">
          恢复演示场景
        </button>
      </div>
    </div>

    <div class="scan-workbench" data-testid="label-scan-workbench">
      <div class="camera-frame" :class="cameraStateClass" data-testid="camera-frame">
        <div class="camera-corner tl"></div>
        <div class="camera-corner tr"></div>
        <div class="camera-corner bl"></div>
        <div class="camera-corner br"></div>
        <span class="camera-label">手机标签拍摄区 · 离线设备回传模拟</span>
        <div v-if="latestReadAttempt" class="camera-read" :data-read-status="readStatusOf(latestReadAttempt)">
          <span class="camera-read-title">{{ latestReadAttempt.title }}</span>
          <code v-if="latestReadAttempt.sourceCode" class="camera-code">{{ latestReadAttempt.sourceCode }}</code>
        </div>
        <div v-else class="camera-read camera-idle">等待拍摄 / 设备回传</div>
      </div>

      <div class="scan-controls">
        <label class="scan-field">
          <span>当前补办单</span>
          <select v-model="activeCaseId" data-testid="scan-case-select">
            <option v-for="item in state.labelCases" :key="item.id" :value="item.id">
              {{ item.caseNo }} · {{ item.hydrantCode || '编号待确认' }}
            </option>
          </select>
        </label>
        <label class="scan-field">
          <span>模拟手机相机回传</span>
          <select v-model="scanOutcome" data-testid="scan-outcome">
            <option value="empty">空标签：磨损后无可读字符</option>
            <option value="failed-blur">读取失败：图像模糊 / 反光</option>
            <option value="failed-timeout">读取失败：拍摄超时</option>
            <option value="success-H9">识别成功：H9</option>
            <option value="success-H90">识别成功：H90</option>
          </select>
        </label>
        <button class="btn primary" type="button" data-testid="capture-label" :disabled="busy" @click="capture">
          {{ busy ? '识别中…' : '拍摄并识别' }}
        </button>
        <button class="btn" type="button" data-testid="retry-capture" :disabled="busy" @click="capture">
          重试拍摄
        </button>
        <button class="btn ghost" type="button" data-testid="continue-manual" @click="openManual(activeCase)">
          继续登记（手工办理）
        </button>
      </div>

      <div v-if="errorMessage" class="inline-message error" role="alert" data-testid="hydrant-action-error">
        {{ errorMessage }}
      </div>
      <div v-else-if="noticeMessage" class="inline-message success" role="status" data-testid="hydrant-action-notice">
        {{ noticeMessage }}
      </div>

      <div v-if="latestReadAttempt" class="read-detail" :data-read-status="readStatusOf(latestReadAttempt)" data-testid="read-result">
        <strong>{{ latestReadAttempt.title }}</strong>
        <p v-if="latestReadAttempt.reason" class="read-reason">失败/空标签原因：{{ latestReadAttempt.reason }}</p>
        <p v-if="latestReadAttempt.detail">{{ latestReadAttempt.detail }}</p>
        <p class="read-tip">
          可点击“重试拍摄”再次读取；也可点击“继续手工办理”填写完整编号、现场备注并开具/保留核对号。
        </p>
      </div>
    </div>

    <div class="case-grid">
      <article
        v-for="item in state.labelCases"
        :key="item.id"
        class="case-card"
        :data-testid="`label-case-${item.id}`"
        :data-code="item.hydrantCode ?? ''"
        :data-status="item.status"
      >
        <header class="case-head">
          <div>
            <h4>{{ item.caseNo }}</h4>
            <p v-if="item.vehicleNo" class="case-link">
              关联车辆：{{ item.vehicleNo }}<template v-if="item.intakeId"> · {{ item.intakeId }}</template>
            </p>
            <p v-if="item.intakeId" class="case-link writeback" data-testid="hydrant-writeback">
              ✓ 水源辨认结果已回写车检待办
            </p>
          </div>
          <span class="status-badge" :data-status="item.status" data-testid="case-status">
            {{ labelCaseStatusText(item.status) }}
          </span>
        </header>

        <dl class="case-facts">
          <div>
            <dt>完整水源编号</dt>
            <dd><code class="code-chip" data-testid="case-code">{{ item.hydrantCode || '待人工辨认' }}</code></dd>
          </div>
          <div>
            <dt>待核号</dt>
            <dd class="mono" data-testid="pending-check-no">{{ item.pendingCheckNo }}</dd>
          </div>
          <div>
            <dt>现场核对号</dt>
            <dd class="mono" data-testid="field-check-no">{{ item.fieldCheckNo || '尚未开具' }}</dd>
          </div>
          <div class="wide">
            <dt>手填位置 / 现场备注</dt>
            <dd>{{ item.locationNote || '—' }}</dd>
          </div>
        </dl>

        <WaterTimeline :evidence="evidenceForCase(item)" />

        <div class="case-actions">
          <button class="btn small primary" type="button" :data-testid="`manual-identify-${item.id}`" @click="openManual(item)">
            人工辨认 / 填写核对号
          </button>
          <button class="btn small" type="button" :data-testid="`supplement-scan-${item.id}`" @click="openSupplement(item)">
            后补扫码
          </button>
          <button class="btn small ghost" type="button" :data-testid="`retry-case-${item.id}`" @click="retryCase(item)">
            重试拍摄
          </button>
        </div>
      </article>
    </div>

    <div v-if="showNewCase" class="modal-backdrop" data-testid="new-case-modal" @click.self="showNewCase = false">
      <form class="modal water-modal" @submit.prevent="submitNewCase">
        <h3>新建水源标签补办</h3>
        <label class="create-field">
          <span>已知完整水源编号（可留空，空标签时先待人工辨认）</span>
          <input v-model="newCaseForm.code" data-testid="new-case-code" placeholder="例如 H9；不要只填 H" />
        </label>
        <label class="create-field">
          <span>现场位置 / 备注</span>
          <textarea v-model="newCaseForm.note" rows="3" data-testid="new-case-note" placeholder="例如：H9 厂区北侧消火栓，标签磨损"></textarea>
        </label>
        <div class="modal-actions">
          <button class="btn" type="button" @click="showNewCase = false">取消</button>
          <button class="btn primary" type="submit" data-testid="submit-new-case">建立补办单并保留待核号</button>
        </div>
      </form>
    </div>

    <div v-if="showManual" class="modal-backdrop" data-testid="manual-modal" @click.self="showManual = false">
      <form class="modal water-modal" @submit.prevent="submitManual">
        <h3>人工辨认与现场核对</h3>
        <p class="modal-hint">
          请填写标签磨损时现场手写确认的完整编号和位置；提交后会开具现场核对号，并与原待核号保持关系。
        </p>
        <label class="create-field">
          <span>完整水源编号 *</span>
          <input v-model="manualForm.code" data-testid="manual-code" placeholder="H9 或 H90，必须完整" required />
        </label>
        <label class="create-field">
          <span>手填位置 / 现场备注 *</span>
          <textarea v-model="manualForm.note" rows="4" data-testid="manual-note" required></textarea>
        </label>
        <label class="create-field">
          <span>辨认 / 核对人</span>
          <input v-model="manualForm.operator" data-testid="manual-operator" />
        </label>
        <label class="create-field">
          <span>现场核对号（可留空，系统自动开具）</span>
          <input v-model="manualForm.checkNo" data-testid="manual-check-no" placeholder="例如 XCH-H9-20261206-001" />
        </label>
        <div v-if="errorMessage" class="inline-message error" role="alert">{{ errorMessage }}</div>
        <div class="modal-actions">
          <button class="btn" type="button" @click="showManual = false">取消</button>
          <button class="btn primary" type="submit" data-testid="submit-manual">保存人工依据并开核对号</button>
        </div>
      </form>
    </div>

    <div v-if="showSupplement" class="modal-backdrop" data-testid="supplement-modal" @click.self="showSupplement = false">
      <form class="modal water-modal" @submit.prevent="submitSupplement">
        <h3>后补扫码 / 相机结果</h3>
        <p class="modal-hint">
          后补结果按完整编号精确归档。若与人工编号不同（例如人工 H9、设备 H90），系统会保留两套证据并标记冲突，不会按前缀合并。
        </p>
        <label class="create-field">
          <span>后补识别的完整水源编号 *</span>
          <input v-model="supplementForm.code" data-testid="supplement-code" placeholder="例如 H90" required />
        </label>
        <label class="create-field">
          <span>设备 / 操作员</span>
          <input v-model="supplementForm.operator" data-testid="supplement-operator" />
        </label>
        <div v-if="errorMessage" class="inline-message error" role="alert">{{ errorMessage }}</div>
        <div class="modal-actions">
          <button class="btn" type="button" @click="showSupplement = false">取消</button>
          <button class="btn primary" type="submit" data-testid="submit-supplement">保存后补扫码证据</button>
        </div>
      </form>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import WaterTimeline from '@/components/WaterTimeline.vue'
import {
  captureLabelAction,
  createLabelCaseAction,
  getWaterState,
  resetWaterReconciliation,
  saveManualIdentificationAction,
  syncWaterProjection,
} from '@/api/water-reconciliation'
import { labelCaseStatusText } from '@/domain/water-reconciliation'
import type { LabelCase, WaterEvidence, WaterState } from '@/domain/water-reconciliation'

const emit = defineEmits<{ changed: [] }>()

const state = ref<WaterState>(getWaterState())
const activeCaseId = ref(state.value.labelCases[0]?.id ?? '')
const scanOutcome = ref('empty')
const busy = ref(false)
const errorMessage = ref('')
const noticeMessage = ref('')

onMounted(() => {
  syncWaterProjection(state.value)
  emit('changed')
})

const showNewCase = ref(false)
const newCaseForm = ref({ code: '', note: '' })
const showManual = ref(false)
const manualForm = ref({ caseId: '', code: '', note: '', operator: '现场负责人 陈海', checkNo: '' })
const showSupplement = ref(false)
const supplementForm = ref({ caseId: '', code: '', operator: '水源管理员 林洁' })

const activeCase = computed<LabelCase | undefined>(() =>
  state.value.labelCases.find((item) => item.id === activeCaseId.value) ?? state.value.labelCases[0],
)

const latestReadAttempt = computed<WaterEvidence | undefined>(() => {
  const item = activeCase.value
  if (!item) return undefined
  const attempts = item.evidenceIds
    .map((id) => state.value.evidence.find((evidence) => evidence.id === id))
    .filter((evidence): evidence is WaterEvidence =>
      Boolean(evidence && ['empty_label', 'label_failure', 'device_scan', 'supplemental_scan', 'late_camera'].includes(evidence.type)),
    )
  return attempts[attempts.length - 1]
})

const cameraStateClass = computed(() => {
  const latest = latestReadAttempt.value
  if (!latest) return 'is-idle'
  if (latest.type === 'empty_label') return 'is-empty'
  if (latest.type === 'label_failure') return 'is-failed'
  return 'is-success'
})

function evidenceForCase(item: LabelCase): WaterEvidence[] {
  return item.evidenceIds
    .map((id) => state.value.evidence.find((evidence) => evidence.id === id))
    .filter((evidence): evidence is WaterEvidence => Boolean(evidence))
}

function readStatusOf(evidence: WaterEvidence): 'empty' | 'failed' | 'success' {
  if (evidence.type === 'empty_label') return 'empty'
  if (evidence.type === 'label_failure') return 'failed'
  return 'success'
}

function applyResponse(response: { ok: boolean; message: string; state: WaterState }): boolean {
  if (!response.ok) {
    errorMessage.value = response.message
    noticeMessage.value = ''
    return false
  }
  errorMessage.value = ''
  noticeMessage.value = response.message
  state.value = response.state
  emit('changed')
  return true
}

async function capture() {
  if (!activeCase.value) {
    errorMessage.value = '请先新建或选择一个标签补办单'
    return
  }
  busy.value = true
  errorMessage.value = ''
  try {
    const outcome = scanOutcome.value
    if (outcome === 'empty') {
      applyResponse(
        captureLabelAction(activeCase.value.id, {
          outcome: 'empty',
          operator: '现场手机',
          device: '现场手机 · 标签识别页',
        }),
      )
      return
    }
    if (outcome === 'failed-blur') {
      applyResponse(
        captureLabelAction(activeCase.value.id, {
          outcome: 'failed',
          reason: '图像模糊、标签反光，OCR 无法提取完整水源编号（模拟读取失败）。',
          operator: '现场手机',
          device: '现场手机 · 拍摄识别',
        }),
      )
      return
    }
    if (outcome === 'failed-timeout') {
      applyResponse(
        captureLabelAction(activeCase.value.id, {
          outcome: 'failed',
          reason: '相机拍摄超时：12 秒内未收到识别结果（模拟读取失败）。',
          operator: '现场手机',
          device: '现场手机 · 拍摄识别',
        }),
      )
      return
    }
    const code = outcome.slice('success-'.length)
    applyResponse(
      captureLabelAction(activeCase.value.id, {
        outcome: 'success',
        code,
        kind: 'device_scan',
        operator: '现场手机',
        device: '手机相机（模拟设备回传）',
      }),
    )
  } finally {
    busy.value = false
  }
}

function retryCase(item: LabelCase) {
  activeCaseId.value = item.id
  if (item.status === 'empty_await_manual') scanOutcome.value = 'empty'
  else if (item.status === 'failed_await_manual') scanOutcome.value = 'failed-blur'
  else scanOutcome.value = item.hydrantCode === 'H90' ? 'success-H90' : 'success-H9'
  void capture()
}

function openNewCase() {
  newCaseForm.value = { code: '', note: '' }
  errorMessage.value = ''
  showNewCase.value = true
}

function submitNewCase() {
  const response = createLabelCaseAction({
    code: newCaseForm.value.code,
    note: newCaseForm.value.note,
    operator: '水源定位值班员',
  })
  if (applyResponse(response)) {
    showNewCase.value = false
    if (response.caseId) activeCaseId.value = response.caseId
    scanOutcome.value = 'empty'
  }
}

function openManual(item: LabelCase | undefined) {
  if (!item) {
    errorMessage.value = '请先新建或选择一个标签补办单'
    return
  }
  manualForm.value = {
    caseId: item.id,
    code: item.hydrantCode ?? '',
    note: item.locationNote ?? '',
    operator: item.manualOperator ?? '现场负责人 陈海',
    checkNo: item.fieldCheckNo ?? '',
  }
  errorMessage.value = ''
  showManual.value = true
}

function submitManual() {
  const response = saveManualIdentificationAction(manualForm.value.caseId, {
    code: manualForm.value.code,
    note: manualForm.value.note,
    operator: manualForm.value.operator,
    checkNo: manualForm.value.checkNo,
  })
  if (applyResponse(response)) showManual.value = false
}

function openSupplement(item: LabelCase) {
  supplementForm.value = {
    caseId: item.id,
    code: item.hydrantCode ?? '',
    operator: '水源管理员 林洁',
  }
  errorMessage.value = ''
  showSupplement.value = true
}

function submitSupplement() {
  const response = captureLabelAction(supplementForm.value.caseId, {
    outcome: 'success',
    code: supplementForm.value.code,
    kind: 'supplemental_scan',
    operator: supplementForm.value.operator,
    device: '后补扫码枪 / 相机结果',
  })
  if (applyResponse(response)) showSupplement.value = false
}

function resetDemo() {
  if (!window.confirm('将清除本机水源核对操作并恢复 H9/H90、V93/V94 演示场景，是否继续？')) return
  state.value = resetWaterReconciliation()
  activeCaseId.value = state.value.labelCases[0]?.id ?? ''
  noticeMessage.value = '已恢复 H9/H90、V93/V94 演示场景'
  errorMessage.value = ''
  emit('changed')
}
</script>

<style scoped>
.water-panel {
  margin: 0 0 18px;
  background: #fff;
  border: 1px solid var(--border);
  border-radius: 14px;
  padding: 18px;
  box-shadow: 0 8px 24px rgb(23 60 50 / 6%);
}
.water-panel-head {
  display: flex;
  justify-content: space-between;
  gap: 16px;
  align-items: flex-start;
  margin-bottom: 14px;
}
.water-panel-head h3 {
  margin: 0 0 6px;
  font-size: 20px;
  color: #173c32;
}
.water-panel-head p {
  margin: 0;
  max-width: 820px;
  color: #50665e;
  font-size: 13px;
  line-height: 1.7;
}
.panel-head-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  justify-content: flex-end;
}
.scan-workbench {
  display: grid;
  grid-template-columns: minmax(260px, 360px) 1fr;
  gap: 14px;
  align-items: start;
  background: #f4f7f4;
  border: 1px solid #dce5df;
  border-radius: 12px;
  padding: 14px;
  margin-bottom: 16px;
}
.camera-frame {
  position: relative;
  min-height: 190px;
  border-radius: 10px;
  background:
    radial-gradient(circle at 50% 45%, rgb(255 255 255 / 0.16), transparent 42%),
    linear-gradient(135deg, #183a31, #275646);
  color: #eaf3ee;
  display: grid;
  place-items: center;
  overflow: hidden;
  border: 1px solid #173c32;
}
.camera-frame.is-empty {
  background: linear-gradient(135deg, #7c4a03, #b45309);
}
.camera-frame.is-failed {
  background: linear-gradient(135deg, #7f1d1d, #b42318);
}
.camera-frame.is-success {
  background: linear-gradient(135deg, #173c32, #1d4ed8);
}
.camera-label {
  position: absolute;
  top: 10px;
  left: 12px;
  font-size: 12px;
  opacity: 0.86;
}
.camera-corner {
  position: absolute;
  width: 28px;
  height: 28px;
  border-color: #dce9cc;
  border-style: solid;
}
.camera-corner.tl { top: 34px; left: 18px; border-width: 3px 0 0 3px; }
.camera-corner.tr { top: 34px; right: 18px; border-width: 3px 3px 0 0; }
.camera-corner.bl { bottom: 18px; left: 18px; border-width: 0 0 3px 3px; }
.camera-corner.br { bottom: 18px; right: 18px; border-width: 0 3px 3px 0; }
.camera-read {
  text-align: center;
  padding: 28px 24px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  align-items: center;
}
.camera-read-title { font-size: 15px; font-weight: 700; }
.camera-code {
  font-size: 34px;
  font-weight: 800;
  letter-spacing: 0.08em;
  background: rgb(255 255 255 / 0.16);
  border: 1px solid rgb(255 255 255 / 0.35);
  border-radius: 10px;
  padding: 4px 16px;
}
.camera-idle { opacity: 0.78; font-size: 14px; }
.scan-controls {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  align-items: flex-end;
}
.scan-field {
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: 12px;
  color: #50665e;
  min-width: 180px;
  flex: 1 1 210px;
}
.scan-field select,
.water-modal input,
.water-modal textarea {
  width: 100%;
  border: 1px solid #9eafa4;
  border-radius: 7px;
  padding: 9px 10px;
  font: inherit;
  background: #fff;
}
.water-modal textarea { resize: vertical; }
.read-detail {
  grid-column: 1 / -1;
  border-radius: 10px;
  padding: 11px 13px;
  border: 1px solid #dce5df;
  background: #fff;
}
.read-detail[data-read-status='empty'] { border-color: #f0c674; background: #fffaf0; }
.read-detail[data-read-status='failed'] { border-color: #f0a79f; background: #fff5f4; }
.read-detail[data-read-status='success'] { border-color: #b9d2fb; background: #f5f9ff; }
.read-detail p { margin: 5px 0 0; font-size: 13px; line-height: 1.65; color: #43544d; }
.read-reason { color: #8a4b08 !important; font-weight: 600; }
.read-tip { color: #6b7c74 !important; }
.case-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(360px, 1fr));
  gap: 14px;
}
.case-card {
  border: 1px solid #d8e2dc;
  border-radius: 12px;
  padding: 14px;
  background: #fff;
  min-width: 0;
}
.case-card[data-status='conflict_open'] {
  border-color: #e6a700;
  box-shadow: inset 4px 0 0 #e6a700;
}
.case-head {
  display: flex;
  justify-content: space-between;
  gap: 10px;
  align-items: flex-start;
}
.case-head h4 { margin: 0; font-size: 15px; color: #173c32; word-break: break-all; }
.case-link { margin: 4px 0 0; font-size: 12px; color: #64748b; }
.case-link.writeback { color: #175849; font-weight: 700; }
.status-badge {
  flex: none;
  border-radius: 999px;
  padding: 4px 9px;
  font-size: 12px;
  font-weight: 700;
  background: #e6ede7;
  color: #344e40;
}
.status-badge[data-status='empty_await_manual'] { background: #fff1d6; color: #9a5b06; }
.status-badge[data-status='failed_await_manual'] { background: #ffe4e1; color: #b42318; }
.status-badge[data-status='manual_identified'] { background: #dce9cc; color: #163e32; }
.status-badge[data-status='scan_verified'] { background: #e7f0ff; color: #174ea6; }
.status-badge[data-status='conflict_open'] { background: #fff1d6; color: #9a5b06; }
.case-facts {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px 12px;
  margin: 12px 0 0;
}
.case-facts div { min-width: 0; }
.case-facts .wide { grid-column: 1 / -1; }
.case-facts dt { font-size: 11.5px; color: #6b7c74; margin-bottom: 2px; }
.case-facts dd { margin: 0; font-size: 13px; line-height: 1.55; overflow-wrap: anywhere; }
.mono { font-family: 'IBM Plex Mono', monospace; font-size: 12px; }
.code-chip {
  display: inline-block;
  background: #e7f0ff;
  color: #174ea6;
  border: 1px solid #b9d2fb;
  border-radius: 6px;
  padding: 1px 7px;
  font-family: 'IBM Plex Mono', monospace;
  font-weight: 800;
}
.case-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 12px;
  padding-top: 12px;
  border-top: 1px solid #edf1ee;
}
.btn.small { min-height: 34px; padding: 5px 10px; font-size: 12.5px; }
.modal-actions { display: flex; justify-content: flex-end; gap: 10px; margin-top: 14px; }
.modal-hint { color: #50665e; font-size: 13px; line-height: 1.7; background: #f4f7f4; border-radius: 8px; padding: 10px; }
.inline-message { border-radius: 8px; padding: 9px 11px; font-size: 13px; line-height: 1.6; margin-top: 10px; }
.inline-message.error { background: #fff5f4; border: 1px solid #f0a79f; color: #b42318; }
.inline-message.success { background: #eef7f0; border: 1px solid #b8d2c2; color: #175849; }
@media (max-width: 900px) {
  .scan-workbench { grid-template-columns: 1fr; }
  .water-panel-head { flex-direction: column; }
  .panel-head-actions { justify-content: flex-start; }
  .case-grid { grid-template-columns: 1fr; }
}
</style>
