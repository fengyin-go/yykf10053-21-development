<template>
  <section class="water-panel gear-water-panel" data-testid="gear-water-panel">
    <div class="water-panel-head">
      <div>
        <h3 id="gear-water-title">车检用水核对条 · H9 / H90 证据分账</h3>
        <p>
          回站车检按“车检用水核对条”办理取水确认。H9 已受理的取水可凭现场核对号办成人工依据确认，
          也可单独转入跨地点回访复核；H90 另留独立证据，V93 与 V94 的凭据互不混用。
        </p>
      </div>
      <div class="panel-head-actions">
        <RouterLink class="btn" to="/hydrant" data-testid="go-hydrant-label">水源标签补办</RouterLink>
        <button class="btn primary" type="button" data-testid="open-new-water-intake" @click="openNewIntake">
          登记车检用水受理
        </button>
        <button class="btn ghost" type="button" data-testid="reset-water-demo" @click="resetDemo">恢复演示场景</button>
      </div>
    </div>

    <div class="rule-bar" data-testid="code-distinction-rule">
      <strong>编号精确规则：</strong>
      <code>H9</code> 与 <code>H90</code> 是两个水源；不能因号码头部相同或共享 H 前缀认作同一个。
      每辆车只引用本车受理单中的 primary/related 证据，查询 V93、V94 时不混用各自凭据。
    </div>

    <div class="todo-stats">
      <article class="todo-stat" data-testid="water-todo-accepted">
        <span>待核对条办理</span><strong>{{ acceptedCount }}</strong>
      </article>
      <article class="todo-stat review" data-testid="water-todo-review">
        <span>跨地点回访复核</span><strong>{{ reviewCount }}</strong>
      </article>
      <article class="todo-stat done" data-testid="water-todo-confirmed">
        <span>已办结用水确认</span><strong>{{ confirmedCount }}</strong>
      </article>
    </div>

    <div v-if="errorMessage" class="inline-message error" role="alert" data-testid="gear-water-error">{{ errorMessage }}</div>
    <div v-else-if="noticeMessage" class="inline-message success" role="status" data-testid="gear-water-notice">{{ noticeMessage }}</div>

    <div class="ticket-list">
      <article
        v-for="intake in state.intakes"
        :key="intake.id"
        class="ticket-card"
        :data-testid="`water-ticket-${intake.id}`"
        :data-vehicle="intake.vehicleNo"
        :data-code="intake.acceptedCode"
        :data-status="intake.status"
      >
        <header class="ticket-head">
          <div class="ticket-title">
            <span class="vehicle-chip" data-testid="ticket-vehicle">{{ intake.vehicleNo }}</span>
            <div>
              <h4>车检用水核对条 {{ intake.ticketNo }}</h4>
              <p>水源辨认结果已回写车辆检查待办</p>
            </div>
          </div>
          <span class="status-badge" :data-status="intake.status" data-testid="ticket-status">
            {{ intakeStatusText(intake.status) }}
          </span>
        </header>

        <dl class="ticket-facts">
          <div>
            <dt>受理号</dt>
            <dd class="mono" data-testid="acceptance-no">{{ intake.acceptanceNo }}</dd>
          </div>
          <div>
            <dt>本次办理水源（完整编号）</dt>
            <dd><code class="code-chip" data-testid="accepted-code">{{ intake.acceptedCode }}</code></dd>
          </div>
          <div>
            <dt>受理时间</dt>
            <dd>{{ formatTime(intake.acceptedAt) }}</dd>
          </div>
          <div>
            <dt>受理人</dt>
            <dd>{{ intake.acceptedBy }}</dd>
          </div>
          <div class="wide">
            <dt>受理陈述</dt>
            <dd>{{ intake.declaration }}</dd>
          </div>
          <div v-if="intake.confirmedAt" class="wide">
            <dt>办结依据 / 时间</dt>
            <dd>
              {{ confirmationBasisText(intake.basis) }} · {{ formatTime(intake.confirmedAt) }} · {{ intake.confirmedBy }}
            </dd>
          </div>
        </dl>

        <div
          v-if="intake.discrepancy"
          class="conflict-alert"
          :data-testid="`discrepancy-${intake.vehicleNo}`"
          :data-late-code="intake.discrepancy.code"
        >
          <div class="conflict-title">
            <span class="warning-icon" aria-hidden="true">!</span>
            <strong>同一次已发生取水存在晚到异码结果：{{ intake.discrepancy.code }}</strong>
          </div>
          <p>{{ intake.discrepancy.description }}</p>
          <p>
            迟到证据 <code class="mono">{{ intake.discrepancy.evidenceId }}</code> 属于 H90 独立证据；
            它与本次受理的 <code>{{ intake.acceptedCode }}</code> 精确编号不同，不能自动替换或合并。
          </p>
        </div>

        <section class="credential-block primary-credentials">
          <h5>本车本次取水凭据（仅 {{ intake.vehicleNo }} 可用）</h5>
          <WaterTimeline :evidence="evidenceFor(intake.primaryEvidenceIds)" />
        </section>

        <section v-if="intake.relatedEvidenceIds.length" class="credential-block related-credentials">
          <h5>关联晚到 / 异码证据（独立证据，随单留痕）</h5>
          <WaterTimeline :evidence="evidenceFor(intake.relatedEvidenceIds)" />
        </section>

        <div class="ticket-actions">
          <template v-if="intake.status === 'accepted'">
            <button
              v-if="manualBasis(intake)"
              class="btn primary"
              type="button"
              :data-testid="`confirm-manual-${intake.vehicleNo}`"
              @click="confirmManual(intake)"
            >
              按 {{ intake.acceptedCode }} 人工依据办结确认
            </button>
            <button
              v-if="intake.discrepancy || distinctRelatedCode(intake)"
              class="btn"
              type="button"
              :data-testid="`transfer-review-${intake.vehicleNo}`"
              @click="openReview(intake)"
            >
              单独转入跨地点回访复核
            </button>
            <button
              v-if="deviceBasis(intake)"
              class="btn"
              type="button"
              :data-testid="`confirm-device-${intake.vehicleNo}`"
              @click="confirmDevice(intake)"
            >
              凭 {{ intake.acceptedCode }} 独立设备证据确认
            </button>
            <span v-if="!manualBasis(intake) && !deviceBasis(intake)" class="action-hint">
              缺少可办理依据，请先在水源定位中完成人工辨认或后补扫码。
            </span>
          </template>

          <template v-else-if="intake.status === 'cross_review'">
            <button
              class="btn primary"
              type="button"
              :data-testid="`resolve-review-keep-${intake.vehicleNo}`"
              @click="resolveCurrentReview(intake)"
            >
              复核完成：维持 {{ intake.acceptedCode }} 并办结
            </button>
            <span class="review-link" :data-testid="`review-no-${intake.vehicleNo}`">
              复核单 {{ reviewForIntake(intake)?.reviewNo ?? intake.reviewCaseId }}
            </span>
          </template>

          <template v-else>
            <p class="confirmed-note" data-testid="ticket-confirmed">
              ✓ 已用{{ confirmationBasisText(intake.basis) }}办理确认；现场辨认及后补编号关系已保留。
            </p>
          </template>
        </div>
      </article>
    </div>

    <section v-if="state.reviews.length" class="review-section" data-testid="review-list">
      <h3>跨地点回访复核单</h3>
      <article
        v-for="review in state.reviews"
        :key="review.id"
        class="review-card"
        :data-testid="`review-${review.id}`"
        :data-status="review.status"
      >
        <header>
          <strong>{{ review.reviewNo }}</strong>
          <span class="status-badge" :data-status="review.status">{{ reviewStatusText(review.status) }}</span>
        </header>
        <p class="review-codes">
          {{ review.vehicleNo }}：人工/受理位置 <code class="code-chip">{{ review.manualCode }}</code>
          对设备位置 <code class="code-chip device">{{ review.deviceCode }}</code>
        </p>
        <p>{{ review.reason }}</p>
        <WaterTimeline :evidence="evidenceFor(review.evidenceIds)" />
        <div v-if="review.status === 'open'" class="review-actions">
          <label class="review-note-field">
            <span>复核说明（可选）</span>
            <input v-model="reviewNotes[review.id]" data-testid="review-resolution-note" placeholder="例如：班长核对手写位置、现场核对号和车辆经过" />
          </label>
          <button class="btn primary" type="button" :data-testid="`resolve-review-${review.id}`" @click="resolveReview(review)">
            完成复核并维持原取水地
          </button>
        </div>
      </article>
    </section>

    <div v-if="showNewIntake" class="modal-backdrop" data-testid="new-intake-modal" @click.self="showNewIntake = false">
      <form class="modal water-modal" @submit.prevent="submitNewIntake">
        <h3>登记车检用水受理</h3>
        <p class="modal-hint">登记后会生成车检用水核对条、水源标签补办关系，并把待办回写到车辆检查列表。</p>
        <div class="form-grid">
          <label class="create-field">
            <span>车辆编号 *</span>
            <input v-model="newIntakeForm.vehicleNo" data-testid="new-intake-vehicle" placeholder="V93 / V94" required />
          </label>
          <label class="create-field">
            <span>完整水源编号 *</span>
            <input v-model="newIntakeForm.code" data-testid="new-intake-code" placeholder="H9 或 H90" required />
          </label>
        </div>
        <label class="create-field">
          <span>核对方式</span>
          <select v-model="newIntakeForm.mode" data-testid="new-intake-mode">
            <option value="manual">人工辨认 + 现场核对号（标签磨损/空标签）</option>
            <option value="device">设备/后补扫码证据</option>
          </select>
        </label>
        <label class="create-field">
          <span>现场备注 / 证据说明</span>
          <textarea v-model="newIntakeForm.note" rows="3" data-testid="new-intake-note"></textarea>
        </label>
        <label v-if="newIntakeForm.mode === 'manual'" class="create-field">
          <span>现场核对号（可留空自动开具）</span>
          <input v-model="newIntakeForm.checkNo" data-testid="new-intake-check-no" />
        </label>
        <label class="create-field">
          <span>受理人</span>
          <input v-model="newIntakeForm.operator" data-testid="new-intake-operator" />
        </label>
        <div v-if="errorMessage" class="inline-message error" role="alert">{{ errorMessage }}</div>
        <div class="modal-actions">
          <button class="btn" type="button" @click="showNewIntake = false">取消</button>
          <button class="btn primary" type="submit" data-testid="submit-new-intake">受理并生成核对条</button>
        </div>
      </form>
    </div>

    <div v-if="showReview" class="modal-backdrop" data-testid="review-modal" @click.self="showReview = false">
      <form class="modal water-modal" @submit.prevent="submitReview">
        <h3>转入跨地点回访复核</h3>
        <p class="modal-hint">
          将保留 {{ reviewTarget?.vehicleNo }} 的 {{ reviewTarget?.acceptedCode }} 人工受理依据，
          以及不同编号设备证据；复核期间不把该核对条直接办结。
        </p>
        <label class="create-field">
          <span>复核原因</span>
          <textarea v-model="reviewReason" rows="4" data-testid="review-reason" placeholder="说明同一次取水的人工位置与晚到设备结果差异"></textarea>
        </label>
        <label v-if="reviewDeviceCode" class="create-field">
          <span>异码设备编号（精确）</span>
          <input :value="reviewDeviceCode" data-testid="review-device-code" readonly />
        </label>
        <div v-if="errorMessage" class="inline-message error" role="alert">{{ errorMessage }}</div>
        <div class="modal-actions">
          <button class="btn" type="button" @click="showReview = false">取消</button>
          <button class="btn primary" type="submit" data-testid="submit-review">创建回访复核单</button>
        </div>
      </form>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import WaterTimeline from '@/components/WaterTimeline.vue'
import {
  confirmIntakeByDeviceAction,
  confirmIntakeByManualAction,
  createWaterIntakeAction,
  getWaterState,
  resetWaterReconciliation,
  resolveReviewKeepOriginalAction,
  syncWaterProjection,
  transferIntakeToReviewAction,
} from '@/api/water-reconciliation'
import {
  confirmationBasisText,
  deviceBasisForIntake,
  evidenceForIds,
  intakeStatusText,
  manualBasisForIntake,
  reviewStatusText,
  sameHydrantCode,
} from '@/domain/water-reconciliation'
import type { CrossLocationReview, WaterIntake, WaterState } from '@/domain/water-reconciliation'

const emit = defineEmits<{ changed: [] }>()

const state = ref<WaterState>(getWaterState())
const errorMessage = ref('')
const noticeMessage = ref('')
const showNewIntake = ref(false)
const newIntakeForm = ref({
  vehicleNo: '',
  code: '',
  mode: 'manual' as 'manual' | 'device',
  note: '',
  checkNo: '',
  operator: '回站车检受理员 周敏',
})
const showReview = ref(false)
const reviewTargetId = ref('')
const reviewReason = ref('')
const reviewNotes = ref<Record<string, string>>({})

onMounted(() => {
  syncWaterProjection(state.value)
  emit('changed')
})

const acceptedCount = computed(() => state.value.intakes.filter((item) => item.status === 'accepted').length)
const reviewCount = computed(() => state.value.reviews.filter((item) => item.status === 'open').length)
const confirmedCount = computed(() => state.value.intakes.filter((item) => item.status === 'confirmed').length)

const reviewTarget = computed<WaterIntake | undefined>(() =>
  state.value.intakes.find((item) => item.id === reviewTargetId.value),
)
const reviewDeviceCode = computed(() => reviewTarget.value?.discrepancy?.code ?? '')

function formatTime(value: string): string {
  return value.replace('T', ' ').replace(/\+08:00$/, '')
}

function evidenceFor(ids: string[]) {
  return evidenceForIds(state.value, ids)
}

function manualBasis(intake: WaterIntake) {
  return manualBasisForIntake(state.value, intake)
}

function deviceBasis(intake: WaterIntake) {
  return deviceBasisForIntake(state.value, intake)
}

function distinctRelatedCode(intake: WaterIntake): string | undefined {
  return evidenceForIds(state.value, intake.relatedEvidenceIds)
    .map((evidence) => evidence.sourceCode)
    .find((code) => Boolean(code) && !sameHydrantCode(code, intake.acceptedCode))
}

function reviewForIntake(intake: WaterIntake): CrossLocationReview | undefined {
  return state.value.reviews.find((review) => review.id === intake.reviewCaseId)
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

function confirmManual(intake: WaterIntake) {
  applyResponse(confirmIntakeByManualAction(intake.id, '班长 周敏'))
}

function confirmDevice(intake: WaterIntake) {
  applyResponse(confirmIntakeByDeviceAction(intake.id, '车检受理员 周敏'))
}

function openNewIntake() {
  newIntakeForm.value = {
    vehicleNo: '',
    code: '',
    mode: 'manual',
    note: '',
    checkNo: '',
    operator: '回站车检受理员 周敏',
  }
  errorMessage.value = ''
  showNewIntake.value = true
}

function submitNewIntake() {
  const response = createWaterIntakeAction({
    vehicleNo: newIntakeForm.value.vehicleNo,
    code: newIntakeForm.value.code,
    mode: newIntakeForm.value.mode,
    note: newIntakeForm.value.note,
    checkNo: newIntakeForm.value.checkNo,
    operator: newIntakeForm.value.operator,
  })
  if (applyResponse(response)) showNewIntake.value = false
}

function openReview(intake: WaterIntake) {
  reviewTargetId.value = intake.id
  reviewReason.value = intake.discrepancy?.description ?? ''
  errorMessage.value = ''
  showReview.value = true
}

function submitReview() {
  const target = reviewTarget.value
  if (!target) {
    errorMessage.value = '未选择车检用水记录'
    return
  }
  const response = transferIntakeToReviewAction(
    target.id,
    reviewReason.value,
    '班长 周敏',
    target.discrepancy?.code,
  )
  if (applyResponse(response)) showReview.value = false
}

function resolveCurrentReview(intake: WaterIntake) {
  const review = reviewForIntake(intake)
  if (!review) {
    errorMessage.value = '未找到该记录的回访复核单'
    return
  }
  resolveReview(review)
}

function resolveReview(review: CrossLocationReview) {
  const note = reviewNotes.value[review.id] ?? ''
  applyResponse(resolveReviewKeepOriginalAction(review.id, '班长 周敏', note))
}

function resetDemo() {
  if (!window.confirm('将清除本机车检用水核对操作并恢复 V93/V94、H9/H90 演示场景，是否继续？')) return
  state.value = resetWaterReconciliation()
  noticeMessage.value = '已恢复 V93/V94、H9/H90 演示场景'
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
.water-panel-head h3 { margin: 0 0 6px; font-size: 20px; color: #173c32; }
.water-panel-head p { margin: 0; max-width: 860px; color: #50665e; font-size: 13px; line-height: 1.7; }
.panel-head-actions { display: flex; flex-wrap: wrap; gap: 8px; justify-content: flex-end; }
.rule-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  background: #fff8e8;
  border: 1px solid #ecd28a;
  color: #6b4a08;
  border-radius: 10px;
  padding: 11px 13px;
  font-size: 13px;
  line-height: 1.7;
  margin-bottom: 14px;
}
.rule-bar code {
  background: #fff;
  border: 1px solid #e3c777;
  border-radius: 6px;
  padding: 1px 6px;
  font-family: 'IBM Plex Mono', monospace;
  font-weight: 800;
}
.todo-stats { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 10px; margin-bottom: 14px; }
.todo-stat {
  border: 1px solid #d8e2dc;
  border-radius: 10px;
  padding: 12px 14px;
  background: #f8faf8;
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.todo-stat span { font-size: 12px; color: #6b7c74; }
.todo-stat strong { font-size: 24px; color: #173c32; font-family: 'IBM Plex Mono', monospace; }
.todo-stat.review { border-top: 3px solid #d97706; }
.todo-stat.done { border-top: 3px solid #175849; }
.ticket-list { display: grid; grid-template-columns: repeat(auto-fit, minmax(420px, 1fr)); gap: 14px; }
.ticket-card {
  border: 1px solid #d8e2dc;
  border-radius: 12px;
  padding: 15px;
  background: #fff;
  min-width: 0;
  display: flex;
  flex-direction: column;
}
.ticket-card[data-status='cross_review'] { border-color: #e6a700; box-shadow: inset 4px 0 0 #e6a700; }
.ticket-card[data-status='confirmed'] { border-color: #b8d2c2; background: #fbfdfb; }
.ticket-head { display: flex; justify-content: space-between; gap: 10px; align-items: flex-start; }
.ticket-title { display: flex; gap: 10px; align-items: flex-start; }
.vehicle-chip {
  flex: none;
  background: #173c32;
  color: #fff;
  border-radius: 9px;
  padding: 7px 10px;
  font: 800 17px/1 'IBM Plex Mono', monospace;
}
.ticket-head h4 { margin: 1px 0 3px; font-size: 15px; color: #173c32; word-break: break-all; }
.ticket-head p { margin: 0; font-size: 12px; color: #6b7c74; }
.status-badge {
  flex: none;
  border-radius: 999px;
  padding: 4px 9px;
  font-size: 12px;
  font-weight: 700;
  background: #e6ede7;
  color: #344e40;
}
.status-badge[data-status='accepted'] { background: #fff1d6; color: #9a5b06; }
.status-badge[data-status='cross_review'],
.status-badge[data-status='open'] { background: #ffe4e1; color: #b42318; }
.status-badge[data-status='confirmed'],
.status-badge[data-status='resolved_keep_original'] { background: #dce9cc; color: #163e32; }
.ticket-facts {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 9px 12px;
  margin: 13px 0 0;
}
.ticket-facts .wide { grid-column: 1 / -1; }
.ticket-facts dt { font-size: 11.5px; color: #6b7c74; margin-bottom: 2px; }
.ticket-facts dd { margin: 0; font-size: 13px; line-height: 1.6; overflow-wrap: anywhere; }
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
.code-chip.device { background: #fff1d6; color: #9a5b06; border-color: #ecd28a; }
.conflict-alert {
  margin-top: 12px;
  border: 1px solid #f0a79f;
  background: #fff5f4;
  border-radius: 10px;
  padding: 11px 12px;
  color: #7a271a;
}
.conflict-title { display: flex; gap: 8px; align-items: center; }
.warning-icon {
  display: inline-grid;
  place-items: center;
  width: 20px;
  height: 20px;
  border-radius: 50%;
  background: #b42318;
  color: #fff;
  font-weight: 900;
}
.conflict-alert p { margin: 7px 0 0; font-size: 12.5px; line-height: 1.65; }
.credential-block { margin-top: 13px; }
.credential-block h5 {
  margin: 0 0 2px;
  font-size: 12.5px;
  color: #344e40;
  padding-bottom: 6px;
  border-bottom: 1px dashed #d8e2dc;
}
.related-credentials h5 { color: #8a4b08; }
.ticket-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin-top: auto;
  padding-top: 14px;
}
.ticket-actions .btn { min-height: 40px; }
.action-hint,
.review-link { font-size: 12px; color: #6b7c74; }
.confirmed-note {
  margin: 0;
  width: 100%;
  background: #eef7f0;
  border: 1px solid #b8d2c2;
  color: #175849;
  border-radius: 8px;
  padding: 10px;
  font-size: 13px;
  line-height: 1.7;
}
.review-section { margin-top: 18px; }
.review-section h3 { font-size: 18px; color: #173c32; margin: 0 0 10px; }
.review-card {
  border: 1px solid #ecd28a;
  background: #fffdf7;
  border-radius: 12px;
  padding: 14px;
  margin-bottom: 12px;
}
.review-card header { display: flex; justify-content: space-between; gap: 10px; align-items: center; }
.review-codes { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; margin: 10px 0 6px; }
.review-card > p { font-size: 13px; line-height: 1.7; color: #43544d; }
.review-actions { display: flex; flex-wrap: wrap; gap: 10px; align-items: flex-end; margin-top: 10px; }
.review-note-field { flex: 1 1 260px; display: flex; flex-direction: column; gap: 4px; font-size: 12px; color: #6b7c74; }
.review-note-field input,
.water-modal input,
.water-modal textarea,
.water-modal select {
  width: 100%;
  border: 1px solid #9eafa4;
  border-radius: 7px;
  padding: 9px 10px;
  font: inherit;
  background: #fff;
}
.form-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
.modal-actions { display: flex; justify-content: flex-end; gap: 10px; margin-top: 14px; }
.modal-hint { color: #50665e; font-size: 13px; line-height: 1.7; background: #f4f7f4; border-radius: 8px; padding: 10px; }
.inline-message { border-radius: 8px; padding: 9px 11px; font-size: 13px; line-height: 1.6; margin-bottom: 12px; }
.inline-message.error { background: #fff5f4; border: 1px solid #f0a79f; color: #b42318; }
.inline-message.success { background: #eef7f0; border: 1px solid #b8d2c2; color: #175849; }
@media (max-width: 720px) {
  .water-panel-head { flex-direction: column; }
  .panel-head-actions { justify-content: flex-start; }
  .ticket-list { grid-template-columns: 1fr; }
  .ticket-facts { grid-template-columns: 1fr; }
  .form-grid { grid-template-columns: 1fr; }
}
</style>
