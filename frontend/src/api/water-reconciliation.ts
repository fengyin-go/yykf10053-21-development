import { listRows, saveRows } from '@/data/local-store'
import {
  cloneWaterState,
  confirmIntakeByDevice,
  confirmIntakeByManual,
  createLabelCase,
  createSeedWaterState,
  createWaterIntake,
  evidenceForIds,
  manualBasisForIntake,
  normalizeHydrantCode,
  recordLabelRead,
  resolveReviewKeepOriginal,
  sameHydrantCode,
  submitManualIdentification,
  transferIntakeToReview,
} from '@/domain/water-reconciliation'
import type {
  CreateIntakeInput,
  CreateLabelCaseInput,
  LabelReadInput,
  ManualIdentificationInput,
  WaterMutationResult,
  WaterState,
} from '@/domain/water-reconciliation'
import type { EntryRow } from '@/data/types'

const WATER_STORAGE_KEY = 'rescue-logger:water-reconciliation:v1'

export type WaterCommitResponse = WaterMutationResult & { state: WaterState }

let cache: WaterState | null = null

function isValidState(value: unknown): value is WaterState {
  if (!value || typeof value !== 'object') return false
  const state = value as Partial<WaterState>
  return state.version === 1 && Array.isArray(state.labelCases) && Array.isArray(state.intakes) && Array.isArray(state.evidence)
}

function readStoredState(): WaterState {
  const seed = createSeedWaterState()
  if (typeof window === 'undefined' || !window.localStorage) return seed
  try {
    const raw = window.localStorage.getItem(WATER_STORAGE_KEY)
    if (!raw) {
      window.localStorage.setItem(WATER_STORAGE_KEY, JSON.stringify(seed))
      return seed
    }
    const parsed = JSON.parse(raw) as unknown
    if (isValidState(parsed)) return parsed
    window.localStorage.setItem(WATER_STORAGE_KEY, JSON.stringify(seed))
    return seed
  } catch {
    return seed
  }
}

export function getWaterState(): WaterState {
  if (cache === null) cache = readStoredState()
  return cache
}

function upsertModuleRow(
  key: 'gear' | 'hydrant',
  matchField: string,
  matchValue: string,
  patch: Record<string, string | number | boolean>,
  createPatch: Record<string, string | number | boolean> = {},
): EntryRow {
  const rows = listRows(key)
  const wanted = matchValue.trim().toUpperCase()
  const index = rows.findIndex((row) => String(row[matchField] ?? '').trim().toUpperCase() === wanted)

  if (index >= 0) {
    const updated: EntryRow = { ...rows[index], ...patch }
    rows[index] = updated
    saveRows(key, rows)
    return updated
  }

  const id = Math.max(0, ...rows.map((row) => Number(row.id) || 0)) + 1
  const row: EntryRow = {
    id,
    status: String(patch.status ?? createPatch.status ?? '待确认'),
    pending: Boolean(patch.pending ?? true),
    abnormal: Boolean(patch.abnormal ?? false),
    [matchField]: matchValue.trim(),
    ...createPatch,
    ...patch,
  }
  rows.push(row)
  saveRows(key, rows)
  return row
}

function gearStatusProjection(intake: WaterState['intakes'][number]): {
  status: string
  pending: boolean
  abnormal: boolean
  label: string
} {
  if (intake.status === 'confirmed') {
    const locationBasis =
      intake.basis === 'device_evidence' ? '设备证据' : '人工依据'
    return {
      status: '已确认',
      pending: false,
      abnormal: false,
      label: `已确认·${intake.acceptedCode}${locationBasis}`,
    }
  }
  if (intake.status === 'cross_review') {
    return { status: '待确认', pending: true, abnormal: true, label: '跨地点回访复核中' }
  }
  const hasOpenConflict =
    intake.discrepancy?.status === 'open' || intake.discrepancy?.status === 'reviewing'
  return {
    status: '待确认',
    pending: true,
    abnormal: hasOpenConflict,
    label: '已受理·车检用水核对待办',
  }
}

/** 把核对状态投影回通用车辆检查/水源定位表，保证车检待办和原模块列表可见。 */
export function syncWaterProjection(state: WaterState = getWaterState()): void {
  for (const intake of state.intakes) {
    const projection = gearStatusProjection(intake)
    const manual = manualBasisForIntake(state, intake)
    const device = evidenceForIds(state, intake.primaryEvidenceIds).find((evidence) =>
      ['device_scan', 'supplemental_scan', 'late_camera'].includes(evidence.type),
    )
    const related = evidenceForIds(state, intake.relatedEvidenceIds)
    const summaryParts = [
      intake.declaration,
      `受理号 ${intake.acceptanceNo}；车检用水核对条 ${intake.ticketNo}。`,
      `本车凭据：${intake.primaryEvidenceIds.join('、')}。`,
    ]
    if (intake.discrepancy) {
      summaryParts.push(
        `晚到异码证据 ${intake.discrepancy.code}（${intake.discrepancy.evidenceId}）独立留存，不得与 ${intake.acceptedCode} 按前缀合并。`,
      )
    }
    if (intake.status === 'cross_review' && intake.reviewCaseId) {
      summaryParts.push(`已转入跨地点回访复核：${intake.reviewCaseId}。`)
    }

    upsertModuleRow(
      'gear',
      '车辆编号',
      intake.vehicleNo,
      {
        检查日期: intake.acceptedAt.slice(0, 10),
        实际取水位置: intake.acceptedCode,
        用水受理号: intake.acceptanceNo,
        车检用水核对条: intake.ticketNo,
        用水核对状态: projection.label,
        用水核对摘要: summaryParts.join(' '),
        现场核对号: manual?.checkNo ?? '',
        设备证据编号: device?.id ?? '',
        status: projection.status,
        pending: projection.pending,
        abnormal: projection.abnormal,
      },
      {
        燃油余量: '待车检补充',
        里程读数: '待车检补充',
        负责人: intake.acceptedBy,
        附注: intake.declaration,
      },
    )
  }

  const groups = new Map<
    string,
    {
      code: string
      cases: WaterState['labelCases']
      evidenceIds: string[]
      pendingNos: Set<string>
      checkNos: Set<string>
      vehicles: Set<string>
    }
  >()

  for (const item of state.labelCases) {
    if (!item.hydrantCode) continue
    const key = normalizeHydrantCode(item.hydrantCode)
    let group = groups.get(key)
    if (!group) {
      group = {
        code: item.hydrantCode,
        cases: [],
        evidenceIds: [],
        pendingNos: new Set(),
        checkNos: new Set(),
        vehicles: new Set(),
      }
      groups.set(key, group)
    }
    group.cases.push(item)
    for (const id of item.evidenceIds) {
      if (!group.evidenceIds.includes(id)) group.evidenceIds.push(id)
    }
    group.pendingNos.add(item.pendingCheckNo)
    if (item.fieldCheckNo) group.checkNos.add(item.fieldCheckNo)
    if (item.vehicleNo) group.vehicles.add(item.vehicleNo)
  }

  for (const group of groups.values()) {
    const hasManual = group.cases.some((item) => item.status === 'manual_identified')
    const hasScan = group.cases.some((item) =>
      ['scan_verified', 'reconciled', 'conflict_open'].includes(item.status),
    )
    const hasConflict = group.cases.some((item) => item.status === 'conflict_open')
    const statusLabel = hasManual
      ? '空标签/读取失败后人工辨认已核对'
      : hasScan
        ? '标签读取失败后后补扫码已验证'
        : '待标签拍摄/辨认'
    const evidence = evidenceForIds(state, group.evidenceIds)
    const deviceIds = evidence
      .filter((entry) => entry.sourceCode && sameHydrantCode(entry.sourceCode, group.code))
      .map((entry) => entry.id)
    const relation = [
      `水源编号 ${group.code} 按完整编号精确归档，H9 与 H90 不按号码头部相同认作同个水源。`,
      group.vehicles.size ? `关联车辆：${[...group.vehicles].join('、')}。` : '',
      `证据编号：${group.evidenceIds.join('、')}。`,
      hasConflict ? '同一补办单内人工与设备编号不一致，已进入冲突核对。' : '',
    ]
      .filter(Boolean)
      .join('')

    upsertModuleRow(
      'hydrant',
      '水源编号',
      group.code,
      {
        标签识别状态: statusLabel,
        待核号: [...group.pendingNos].join('；'),
        现场核对号: [...group.checkNos].join('；'),
        设备证据编号: deviceIds.join('；'),
        核对关系: relation,
      },
      {
        水源类型: '标签磨损/人工与扫码核对水源',
        水源压力: '待现场实测',
        可用状态: '核对中',
        负责人: '水源管理员',
        附注: relation,
      },
    )
  }
}

function commit(mutate: (state: WaterState) => WaterMutationResult): WaterCommitResponse {
  const state = cloneWaterState(getWaterState())
  const result = mutate(state)
  if (!result.ok) {
    return { ...result, state: getWaterState() }
  }
  cache = state
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(WATER_STORAGE_KEY, JSON.stringify(state))
    }
  } catch {
    // localStorage 配额或隐私模式失败时，当前会话仍可继续办理。
  }
  syncWaterProjection(state)
  return { ...result, state }
}

export function resetWaterReconciliation(): WaterState {
  const state = createSeedWaterState()
  cache = state
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(WATER_STORAGE_KEY, JSON.stringify(state))
    }
  } catch {
    // 忽略持久化失败，会话内重置仍然生效。
  }
  syncWaterProjection(state)
  return state
}

export function createLabelCaseAction(input: CreateLabelCaseInput): WaterCommitResponse {
  return commit((state) => createLabelCase(state, input))
}

export function captureLabelAction(caseId: string, input: LabelReadInput): WaterCommitResponse {
  return commit((state) => recordLabelRead(state, caseId, input))
}

export function saveManualIdentificationAction(
  caseId: string,
  input: ManualIdentificationInput,
): WaterCommitResponse {
  return commit((state) => submitManualIdentification(state, caseId, input))
}

export function createWaterIntakeAction(input: CreateIntakeInput): WaterCommitResponse {
  return commit((state) => createWaterIntake(state, input))
}

export function confirmIntakeByManualAction(intakeId: string, operator: string): WaterCommitResponse {
  return commit((state) => confirmIntakeByManual(state, intakeId, operator))
}

export function confirmIntakeByDeviceAction(intakeId: string, operator: string): WaterCommitResponse {
  return commit((state) => confirmIntakeByDevice(state, intakeId, operator))
}

export function transferIntakeToReviewAction(
  intakeId: string,
  reason: string,
  operator: string,
  deviceCode?: string,
): WaterCommitResponse {
  return commit((state) => transferIntakeToReview(state, intakeId, reason, operator, undefined, deviceCode))
}

export function resolveReviewKeepOriginalAction(
  reviewId: string,
  operator: string,
  note: string,
): WaterCommitResponse {
  return commit((state) => resolveReviewKeepOriginal(state, reviewId, operator, note))
}
