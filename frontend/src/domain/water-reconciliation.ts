/**
 * 水源标签磨损补办、人工辨认/后补扫码，以及车检用水核对条的领域逻辑。
 *
 * 关键约束：H9 与 H90 是两个完整水源编号，不能因为共享前缀 H 或数字头部
 * 相同而自动合并。所有证据都按车辆受理单隔离引用。
 */

export type LabelReadOutcome = 'empty' | 'failed' | 'success'

export type EvidenceType =
  | 'empty_label'
  | 'label_failure'
  | 'manual_identification'
  | 'field_check'
  | 'manual_resume'
  | 'device_scan'
  | 'supplemental_scan'
  | 'late_camera'

export interface WaterEvidence {
  id: string
  caseId: string
  type: EvidenceType
  title: string
  /** 该条证据自己认定的完整水源编号；缺失表示读取失败/空标签。 */
  sourceCode?: string
  rawLabel?: string
  occurredAt: string
  operator?: string
  device?: string
  reason?: string
  detail?: string
  /** 人工辨认后开具的现场核对号。 */
  checkNo?: string
}

export type LabelCaseStatus =
  | 'awaiting_read'
  | 'empty_await_manual'
  | 'failed_await_manual'
  | 'manual_identified'
  | 'scan_verified'
  | 'conflict_open'
  | 'reconciled'

export interface WaterHistoryEntry {
  at: string
  action: string
  detail: string
  operator?: string
}

export interface LabelCase {
  id: string
  caseNo: string
  status: LabelCaseStatus
  /** 人工或当前补办单认定的完整编号；后补异码不会覆盖它。 */
  hydrantCode?: string
  /** 首次无法读取时生成并一直保留的待核号。 */
  pendingCheckNo: string
  fieldCheckNo?: string
  locationNote?: string
  manualOperator?: string
  manualAt?: string
  createdAt: string
  updatedAt: string
  evidenceIds: string[]
  intakeId?: string
  vehicleNo?: string
  history: WaterHistoryEntry[]
}

export type IntakeStatus = 'accepted' | 'confirmed' | 'cross_review'
export type ConfirmationBasis = 'manual_field_check' | 'device_evidence' | 'review_original'

export interface WaterDiscrepancy {
  code: string
  evidenceId: string
  detectedAt: string
  status: 'open' | 'reviewing' | 'resolved_keep_original'
  description: string
}

export interface WaterIntake {
  id: string
  /** 车检用水核对条编号。 */
  ticketNo: string
  vehicleNo: string
  /** 受理时申报的完整水源编号。 */
  claimedCode: string
  /** 本次车检办理所采用的完整水源编号。 */
  acceptedCode: string
  /** 回站受理号。 */
  acceptanceNo: string
  acceptedAt: string
  acceptedBy: string
  declaration: string
  status: IntakeStatus
  basis?: ConfirmationBasis
  confirmedAt?: string
  confirmedBy?: string
  labelCaseId: string
  /** 仅属于本车本次取水的凭据。 */
  primaryEvidenceIds: string[]
  /** 晚到或异码但需要随单留痕的独立证据。 */
  relatedEvidenceIds: string[]
  discrepancy?: WaterDiscrepancy
  reviewCaseId?: string
  history: WaterHistoryEntry[]
}

export type ReviewStatus = 'open' | 'resolved_keep_original' | 'resolved_follow_up'

export interface CrossLocationReview {
  id: string
  reviewNo: string
  intakeId: string
  vehicleNo: string
  manualCode: string
  deviceCode: string
  reason: string
  status: ReviewStatus
  createdAt: string
  createdBy: string
  evidenceIds: string[]
  history: WaterHistoryEntry[]
}

export interface WaterState {
  version: 1
  labelCases: LabelCase[]
  evidence: WaterEvidence[]
  intakes: WaterIntake[]
  reviews: CrossLocationReview[]
  seq: {
    case: number
    evidence: number
    intake: number
    review: number
  }
}

export interface WaterMutationResult {
  ok: boolean
  message: string
  caseId?: string
  intakeId?: string
  reviewId?: string
  evidenceId?: string
}

export interface LabelReadInput {
  outcome: LabelReadOutcome
  code?: string
  rawLabel?: string
  reason?: string
  operator?: string
  device?: string
  kind?: EvidenceType
}

export interface CreateLabelCaseInput {
  code?: string
  note?: string
  vehicleNo?: string
  intakeId?: string
  operator?: string
}

export interface ManualIdentificationInput {
  code: string
  note: string
  operator?: string
  checkNo?: string
}

export interface CreateIntakeInput {
  vehicleNo: string
  code: string
  declaration?: string
  note?: string
  operator?: string
  mode: 'manual' | 'device'
  checkNo?: string
  acceptanceNo?: string
  ticketNo?: string
}

export const EMPTY_LABEL_REASON =
  '手机设备回传空标签：现场标签磨损、污损，相机结果中没有任何可读水源编号。'

export function normalizeHydrantCode(code: string | null | undefined): string {
  return String(code ?? '').trim().toUpperCase().replace(/\s+/g, '')
}

/** 只做完整编号精确比较；绝不按 H9/H90 的公共前缀或首字符合并。 */
export function sameHydrantCode(a: string | null | undefined, b: string | null | undefined): boolean {
  const left = normalizeHydrantCode(a)
  const right = normalizeHydrantCode(b)
  return left.length > 0 && left === right
}

export function hydrantCodeRelation(
  a: string | null | undefined,
  b: string | null | undefined,
): 'same' | 'distinct' {
  return sameHydrantCode(a, b) ? 'same' : 'distinct'
}

export function labelCaseStatusText(status: LabelCaseStatus): string {
  const map: Record<LabelCaseStatus, string> = {
    awaiting_read: '待拍摄识别',
    empty_await_manual: '空标签·待人工辨认',
    failed_await_manual: '读取失败·可恢复手工',
    manual_identified: '人工辨认已核对',
    scan_verified: '后补扫码已验证',
    conflict_open: '编号不一致·证据并存',
    reconciled: '人工与后补编号一致',
  }
  return map[status]
}

export function intakeStatusText(status: IntakeStatus): string {
  if (status === 'confirmed') return '已办结确认'
  if (status === 'cross_review') return '跨地点回访复核中'
  return '已受理·车检核对待办'
}

export function reviewStatusText(status: ReviewStatus): string {
  if (status === 'resolved_keep_original') return '复核完成·维持原取水地'
  if (status === 'resolved_follow_up') return '转后续核查'
  return '回访复核中'
}

export function confirmationBasisText(basis: ConfirmationBasis | undefined): string {
  if (basis === 'manual_field_check') return '带现场核对号的人工辨认依据'
  if (basis === 'device_evidence') return '本车独立设备/后补扫码证据'
  if (basis === 'review_original') return '跨地点复核后维持原取水地'
  return '尚未办理'
}

function compactDate(value: string | Date = new Date()): string {
  const date = typeof value === 'string' ? new Date(value) : value
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}`
}

function history(at: string, action: string, detail: string, operator?: string): WaterHistoryEntry {
  return { at, action, detail, operator }
}

function addEvidence(state: WaterState, evidence: Omit<WaterEvidence, 'id'>): string {
  state.seq.evidence += 1
  const id = `WE-NEW-${state.seq.evidence}`
  state.evidence.push({ ...evidence, id })
  return id
}

function findCase(state: WaterState, caseId: string): LabelCase | undefined {
  return state.labelCases.find((item) => item.id === caseId)
}

function fail(message: string): WaterMutationResult {
  return { ok: false, message }
}

function ok(message: string, extra: Partial<WaterMutationResult> = {}): WaterMutationResult {
  return { ok: true, message, ...extra }
}

function caseHasDistinctEvidence(item: LabelCase, code: string, state: WaterState): boolean {
  return item.evidenceIds.some((id) => {
    const evidence = state.evidence.find((entry) => entry.id === id)
    return Boolean(evidence?.sourceCode) && !sameHydrantCode(evidence?.sourceCode, code)
  })
}

/**
 * 标签补办单若已关联车检受理，新增证据必须立刻回到对应核对条：
 * 同编号证据进入本车凭据；精确不同的编号进入独立关联证据/冲突，绝不改写主位置。
 */
function linkCaseEvidenceToIntake(
  state: WaterState,
  item: LabelCase,
  evidenceId: string,
  code: string | undefined,
  nowIso: string,
): void {
  if (!item.intakeId) return
  const intake = state.intakes.find((entry) => entry.id === item.intakeId)
  if (!intake) return

  if (code && !sameHydrantCode(code, intake.acceptedCode)) {
    if (!intake.relatedEvidenceIds.includes(evidenceId)) {
      intake.relatedEvidenceIds.push(evidenceId)
    }
    if (!intake.discrepancy) {
      intake.discrepancy = {
        code,
        evidenceId,
        detectedAt: nowIso,
        status: 'open',
        description: `标签补办单 ${item.caseNo} 的设备结果为 ${code}，与车检受理位置 ${intake.acceptedCode} 精确不同；需核对同一次已发生取水。`,
      }
    }
    intake.history.push(
      history(nowIso, '关联异码证据', `标签证据 ${evidenceId} 显示 ${code}，已作为 ${intake.vehicleNo} 核对条的独立关联证据留存。`),
    )
    return
  }

  if (!intake.primaryEvidenceIds.includes(evidenceId)) {
    intake.primaryEvidenceIds.push(evidenceId)
  }
  intake.history.push(
    history(nowIso, '回写车检待办', `标签补办证据 ${evidenceId} 已关联 ${intake.vehicleNo} 在 ${intake.acceptedCode} 的本次取水凭据。`),
  )
}

export function createSeedWaterState(): WaterState {
  const h9EmptyAt = '2026-12-06T09:12:00+08:00'
  const h9ManualAt = '2026-12-06T09:18:00+08:00'
  const h9CheckAt = '2026-12-06T09:25:00+08:00'
  const h90FailAt = '2026-12-06T09:40:00+08:00'
  const h90ResumeAt = '2026-12-06T09:46:00+08:00'
  const h90ScanAt = '2026-12-06T10:02:00+08:00'
  const v94AcceptedAt = '2026-12-06T10:10:00+08:00'
  const v93AcceptedAt = '2026-12-06T11:20:00+08:00'
  const h90LateAt = '2026-12-06T11:42:00+08:00'

  const state: WaterState = {
    version: 1,
    labelCases: [],
    evidence: [],
    intakes: [],
    reviews: [],
    seq: { case: 3, evidence: 7, intake: 2, review: 0 },
  }

  state.evidence = [
    {
      id: 'WE-H9-EMPTY',
      caseId: 'LC-H9-MANUAL',
      type: 'empty_label',
      title: '手机设备回传空标签',
      sourceCode: '',
      rawLabel: '',
      occurredAt: h9EmptyAt,
      operator: 'V93 随车队员 赵磊',
      device: '现场手机 · 水源标签识别页',
      reason: EMPTY_LABEL_REASON,
      detail: '空标签只说明当前无可读字符；不得按 H90 或公共前缀推断本次位置。',
    },
    {
      id: 'WE-H9-MANUAL',
      caseId: 'LC-H9-MANUAL',
      type: 'manual_identification',
      title: '手填 H9 现场备注并人工辨认',
      sourceCode: 'H9',
      rawLabel: 'H9（手写）',
      occurredAt: h9ManualAt,
      operator: '现场负责人 陈海',
      detail:
        '标签大面积磨损；手写位置记录为“H9：厂区北侧消火栓，表号牌脱落，位置与 V93 本次取水点一致”。',
      checkNo: 'XCH-H9-20261206-001',
    },
    {
      id: 'WE-H9-FIELD-CHECK',
      caseId: 'LC-H9-MANUAL',
      type: 'field_check',
      title: '班长现场核对 H9 并开具核对号',
      sourceCode: 'H9',
      occurredAt: h9CheckAt,
      operator: '现场班长 周敏',
      detail: '对照手写位置、现场地形和 V93 取水经过，确认同一次取水的实际位置为完整编号 H9。',
      checkNo: 'XCH-H9-20261206-001',
    },
    {
      id: 'WE-H90-V94-FAIL',
      caseId: 'LC-H90-V94',
      type: 'label_failure',
      title: 'H90 标签初次识别失败',
      sourceCode: undefined,
      rawLabel: 'H?（残缺）',
      occurredAt: h90FailAt,
      operator: 'V94 驾驶员 孙阳',
      device: '现场手机 · 拍摄识别',
      reason: '标签磨损且表面反光，OCR 仅读到残缺字符，完整水源编号无法确认。',
      detail: '失败记录和当时生成的待核号均保留，可重试拍摄，也可恢复手工办理。',
    },
    {
      id: 'WE-H90-V94-RESUME',
      caseId: 'LC-H90-V94',
      type: 'manual_resume',
      title: '识别失败后恢复手工办理，保留待核号',
      occurredAt: h90ResumeAt,
      operator: 'V94 驾驶员 孙阳',
      detail: '未重新生成无关单号；继续使用待核号 PEND-H90-20261206-V94，等待后补扫码结果。',
    },
    {
      id: 'WE-H90-V94-SCAN',
      caseId: 'LC-H90-V94',
      type: 'supplemental_scan',
      title: 'V94 后补扫码取得 H90 设备证据',
      sourceCode: 'H90',
      rawLabel: 'H90',
      occurredAt: h90ScanAt,
      operator: '水源管理员 林洁',
      device: '回站后补扫码枪',
      detail: '完整编号精确识别为 H90；该证据只关联 V94，是 H90 的独立凭据。',
      checkNo: 'SCAN-H90-V94-20261206-001',
    },
    {
      id: 'WE-H90-LATE-V93-CAM',
      caseId: 'LC-H90-LATE-V93',
      type: 'late_camera',
      title: 'V93 迟到的相机结果显示 H90',
      sourceCode: 'H90',
      rawLabel: 'H90',
      occurredAt: h90LateAt,
      operator: '相机结果队列',
      device: 'V93 现场手机相机 · 延迟回传',
      reason: '回站受理后手机掉出前台，相机队列结果延迟到达。',
      detail:
        '这是一条独立的 H90 设备证据，作为 V93 同一次取水的异码核对线索留痕；不得因为 H9/H90 头部相同而并入 H9。',
    },
  ]

  state.labelCases = [
    {
      id: 'LC-H9-MANUAL',
      caseNo: 'LABEL-H9-20261206-001',
      status: 'manual_identified',
      hydrantCode: 'H9',
      pendingCheckNo: 'PEND-H9-20261206-001',
      fieldCheckNo: 'XCH-H9-20261206-001',
      locationNote: 'H9 厂区北侧消火栓；标签磨损，按手写位置和现场地形人工辨认。',
      manualOperator: '现场负责人 陈海',
      manualAt: h9ManualAt,
      createdAt: h9EmptyAt,
      updatedAt: h9CheckAt,
      evidenceIds: ['WE-H9-EMPTY', 'WE-H9-MANUAL', 'WE-H9-FIELD-CHECK'],
      intakeId: 'WI-V93-H9',
      vehicleNo: 'V93',
      history: [
        history(h9EmptyAt, '空标签', EMPTY_LABEL_REASON, '赵磊'),
        history(h9ManualAt, '人工辨认', '手填 H9 现场备注，生成现场核对号 XCH-H9-20261206-001。', '陈海'),
        history(h9CheckAt, '现场核对', '班长周敏完成 H9 现场核对并确认核对号。', '周敏'),
      ],
    },
    {
      id: 'LC-H90-V94',
      caseNo: 'LABEL-H90-20261206-V94',
      status: 'scan_verified',
      hydrantCode: 'H90',
      pendingCheckNo: 'PEND-H90-20261206-V94',
      fieldCheckNo: undefined,
      locationNote: 'H90 位于另一条支路末端，标签与 H9 不是同一块；先手工保留待核号，后补扫码确认。',
      manualOperator: 'V94 驾驶员 孙阳',
      manualAt: h90ResumeAt,
      createdAt: h90FailAt,
      updatedAt: h90ScanAt,
      evidenceIds: ['WE-H90-V94-FAIL', 'WE-H90-V94-RESUME', 'WE-H90-V94-SCAN'],
      intakeId: 'WI-V94-H90',
      vehicleNo: 'V94',
      history: [
        history(h90FailAt, '读取失败', 'H90 标签 OCR 失败，说明磨损/反光原因并保留待核号。', '孙阳'),
        history(h90ResumeAt, '恢复手工办理', '继续使用 PEND-H90-20261206-V94，不丢失最初失败追溯。', '孙阳'),
        history(h90ScanAt, '后补扫码', '设备精确回传 H90，形成 V94 独立证据。', '林洁'),
      ],
    },
    {
      id: 'LC-H90-LATE-V93',
      caseNo: 'LABEL-H90-LATE-V93',
      status: 'scan_verified',
      hydrantCode: 'H90',
      pendingCheckNo: 'PEND-H90-LATE-V93-001',
      createdAt: h90LateAt,
      updatedAt: h90LateAt,
      evidenceIds: ['WE-H90-LATE-V93-CAM'],
      intakeId: 'WI-V93-H9',
      vehicleNo: 'V93',
      history: [
        history(h90LateAt, '迟到设备结果', 'V93 关联相机结果迟到，完整编号为 H90；与 H9 人工依据并列待班长核对。', '系统'),
      ],
    },
  ]

  state.intakes = [
    {
      id: 'WI-V93-H9',
      ticketNo: 'CJ-YS-20261206-V93-01',
      vehicleNo: 'V93',
      claimedCode: 'H9',
      acceptedCode: 'H9',
      acceptanceNo: 'SLS-20261206-V93-H9-001',
      acceptedAt: v93AcceptedAt,
      acceptedBy: '回站车检受理员 周敏',
      declaration: '回站车检受理“实际在 H9 取水”；现场标签磨损，已有手写位置备注和 H9 现场核对号。',
      status: 'accepted',
      labelCaseId: 'LC-H9-MANUAL',
      primaryEvidenceIds: ['WE-H9-EMPTY', 'WE-H9-MANUAL', 'WE-H9-FIELD-CHECK'],
      relatedEvidenceIds: ['WE-H90-LATE-V93-CAM'],
      discrepancy: {
        code: 'H90',
        evidenceId: 'WE-H90-LATE-V93-CAM',
        detectedAt: h90LateAt,
        status: 'open',
        description:
          'V93 已按 H9 人工依据受理；手机掉出前台后，迟到相机结果显示 H90。班长需核对同一次已发生取水，可按原 H9 人工依据办结，或转入跨地点回访复核。',
      },
      history: [
        history(v93AcceptedAt, '车检用水受理', 'V93 登记实际在 H9 取水，获得受理号 SLS-20261206-V93-H9-001。', '周敏'),
        history(h90LateAt, '晚到异码证据', '相机结果 WE-H90-LATE-V93-CAM 回传 H90，已关联核对条但不替换 H9 主依据。', '系统'),
      ],
    },
    {
      id: 'WI-V94-H90',
      ticketNo: 'CJ-YS-20261206-V94-01',
      vehicleNo: 'V94',
      claimedCode: 'H90',
      acceptedCode: 'H90',
      acceptanceNo: 'SLS-20261206-V94-H90-001',
      acceptedAt: v94AcceptedAt,
      acceptedBy: '回站车检受理员 周敏',
      declaration: 'V94 单独登记在 H90 取水；最初标签识别失败，恢复手工办理并保留待核号，后补扫码取得 H90 独立证据。',
      status: 'accepted',
      labelCaseId: 'LC-H90-V94',
      primaryEvidenceIds: ['WE-H90-V94-FAIL', 'WE-H90-V94-RESUME', 'WE-H90-V94-SCAN'],
      relatedEvidenceIds: [],
      history: [
        history(h90ScanAt, '后补证据归档', 'H90 设备证据 WE-H90-V94-SCAN 与最初失败记录同单可追溯。', '林洁'),
        history(v94AcceptedAt, '车检用水受理', 'V94 在 H90 取水已获受理号 SLS-20261206-V94-H90-001。', '周敏'),
      ],
    },
  ]

  return state
}

export function cloneWaterState(state: WaterState): WaterState {
  return JSON.parse(JSON.stringify(state)) as WaterState
}

export function createLabelCase(
  state: WaterState,
  input: CreateLabelCaseInput,
  nowIso: string = new Date().toISOString(),
): WaterMutationResult {
  state.seq.case += 1
  const seq = state.seq.case
  const code = normalizeHydrantCode(input.code)
  const date = compactDate(nowIso)
  const id = `LC-NEW-${seq}`
  const pendingCheckNo = `PEND-${code || 'UNKNOWN'}-${date}-${String(seq).padStart(2, '0')}`
  const item: LabelCase = {
    id,
    caseNo: `LABEL-${code || 'TBD'}-${date}-${seq}`,
    status: 'awaiting_read',
    hydrantCode: code || undefined,
    pendingCheckNo,
    locationNote: input.note?.trim() || undefined,
    createdAt: nowIso,
    updatedAt: nowIso,
    evidenceIds: [],
    vehicleNo: input.vehicleNo?.trim() || undefined,
    intakeId: input.intakeId || undefined,
    history: [
      history(nowIso, '新建标签补办', `标签磨损补办单已建立，保留待核号 ${pendingCheckNo}。`, input.operator),
    ],
  }
  state.labelCases.push(item)
  return ok(`已建立标签补办单，待核号 ${pendingCheckNo} 已保留`, { caseId: id })
}

export function recordLabelRead(
  state: WaterState,
  caseId: string,
  input: LabelReadInput,
  nowIso: string = new Date().toISOString(),
): WaterMutationResult {
  const item = findCase(state, caseId)
  if (!item) return fail(`没有找到标签补办单 ${caseId}`)
  item.updatedAt = nowIso

  if (input.outcome === 'empty') {
    const reason = input.reason?.trim() || EMPTY_LABEL_REASON
    const evidenceId = addEvidence(state, {
      caseId: item.id,
      type: 'empty_label',
      title: '手机设备回传空标签',
      sourceCode: '',
      rawLabel: '',
      occurredAt: nowIso,
      operator: input.operator,
      device: input.device || '现场手机 · 标签识别页',
      reason,
      detail: '标签为空时进入待人工辨认空态；可重试拍摄，也可继续登记/手工办理。',
    })
    item.evidenceIds.push(evidenceId)
    item.status = 'empty_await_manual'
    item.history.push(history(nowIso, '空标签回传', reason, input.operator))
    linkCaseEvidenceToIntake(state, item, evidenceId, undefined, nowIso)
    return ok(`标签为空：${reason}`, { evidenceId })
  }

  if (input.outcome === 'failed') {
    const reason =
      input.reason?.trim() || '标签识别失败：标签磨损、图像模糊或反光，完整编号无法读取。'
    const evidenceId = addEvidence(state, {
      caseId: item.id,
      type: 'label_failure',
      title: '标签读取失败',
      rawLabel: input.rawLabel,
      occurredAt: nowIso,
      operator: input.operator,
      device: input.device || '现场手机 · 拍摄识别',
      reason,
      detail: `失败后可重试拍摄，也可恢复手工办理；待核号 ${item.pendingCheckNo} 继续保留。`,
    })
    item.evidenceIds.push(evidenceId)
    item.status = 'failed_await_manual'
    item.history.push(history(nowIso, '读取失败', reason, input.operator))
    linkCaseEvidenceToIntake(state, item, evidenceId, undefined, nowIso)
    return ok(`标签读取失败，原因：${reason}`, { evidenceId })
  }

  const code = normalizeHydrantCode(input.code)
  if (!code) return fail('设备成功结果必须包含完整水源编号')

  const type: EvidenceType = input.kind ?? 'device_scan'
  const evidenceId = addEvidence(state, {
    caseId: item.id,
    type,
    title:
      type === 'supplemental_scan'
        ? `后补扫码结果：${code}`
        : type === 'late_camera'
          ? `迟到相机结果：${code}`
          : `设备识别成功：${code}`,
    sourceCode: code,
    rawLabel: input.rawLabel || code,
    occurredAt: nowIso,
    operator: input.operator,
    device: input.device || '设备识别',
    reason: input.reason,
    detail: input.reason ? undefined : `设备按完整编号精确回传 ${code}。`,
  })
  item.evidenceIds.push(evidenceId)
  linkCaseEvidenceToIntake(state, item, evidenceId, code, nowIso)

  if (!item.hydrantCode) item.hydrantCode = code
  if (sameHydrantCode(item.hydrantCode, code)) {
    item.status = 'scan_verified'
    item.history.push(
      history(nowIso, '设备/后补编号核对', `设备结果 ${code} 与补办单编号一致，证据已归档。`, input.operator),
    )
    return ok(`已记录设备识别结果 ${code}，与当前水源编号一致`, { evidenceId })
  }

  item.status = 'conflict_open'
  item.history.push(
    history(
      nowIso,
      '编号不一致',
      `设备结果 ${code} 与人工/登记编号 ${item.hydrantCode} 不一致；H9 与 H90 不能按号码头部相同认作同个水源，两类证据分别保留。`,
      input.operator,
    ),
  )
  return ok(
    `设备结果显示 ${code}，与原登记 ${item.hydrantCode} 不一致；已分别保留证据，不能自动合并`,
    { evidenceId },
  )
}

export function submitManualIdentification(
  state: WaterState,
  caseId: string,
  input: ManualIdentificationInput,
  nowIso: string = new Date().toISOString(),
): WaterMutationResult {
  const item = findCase(state, caseId)
  if (!item) return fail(`没有找到标签补办单 ${caseId}`)
  const code = normalizeHydrantCode(input.code)
  if (!code) return fail('请填写完整水源编号，例如 H9；不能只填公共前缀')
  if (!input.note?.trim()) return fail('请填写手填位置/现场备注，作为人工辨认依据')

  state.seq.evidence += 1
  const seq = state.seq.evidence
  const checkNo = input.checkNo?.trim() || `XCH-${code}-${compactDate(nowIso)}-${String(seq).padStart(2, '0')}`
  const evidenceId = `WE-NEW-${seq}`
  state.evidence.push({
    id: evidenceId,
    caseId: item.id,
    type: 'manual_identification',
    title: '人工辨认并手填现场备注',
    sourceCode: code,
    rawLabel: `${code}（手写）`,
    occurredAt: nowIso,
    operator: input.operator?.trim() || '现场辨认人',
    detail: input.note.trim(),
    checkNo,
  })
  item.evidenceIds.push(evidenceId)

  const fieldCheckId = addEvidence(state, {
    caseId: item.id,
    type: 'field_check',
    title: `现场核对号 ${checkNo}`,
    sourceCode: code,
    occurredAt: nowIso,
    operator: input.operator?.trim() || '现场班长',
    detail: '人工辨认结果经现场核对，开具现场核对号。',
    checkNo,
  })
  item.evidenceIds.push(fieldCheckId)

  item.hydrantCode = code
  item.locationNote = input.note.trim()
  item.manualOperator = input.operator?.trim() || '现场辨认人'
  item.manualAt = nowIso
  item.fieldCheckNo = checkNo
  item.updatedAt = nowIso
  item.status = caseHasDistinctEvidence(item, code, state) ? 'conflict_open' : 'manual_identified'
  item.history.push(
    history(
      nowIso,
      '人工辨认完成',
      `手填完整编号 ${code} 和现场备注，开具现场核对号 ${checkNo}；原待核号 ${item.pendingCheckNo} 保留关联。`,
      input.operator,
    ),
  )

  if (item.intakeId) {
    const linkedIntake = state.intakes.find((entry) => entry.id === item.intakeId)
    if (linkedIntake) {
      for (const linkedEvidenceId of [evidenceId, fieldCheckId]) {
        if (!linkedIntake.primaryEvidenceIds.includes(linkedEvidenceId)) {
          linkedIntake.primaryEvidenceIds.push(linkedEvidenceId)
        }
      }
      linkedIntake.history.push(
        history(
          nowIso,
          '水源辨认结果回写车检待办',
          `标签单 ${item.caseNo} 的人工辨认 ${code} 与现场核对号 ${checkNo} 已关联车辆 ${linkedIntake.vehicleNo} 的核对条 ${linkedIntake.ticketNo}。`,
          input.operator,
        ),
      )
    }
  }

  return ok(`已完成 ${code} 人工辨认，现场核对号 ${checkNo} 已保存`, {
    evidenceId,
    caseId: item.id,
  })
}

export function createWaterIntake(
  state: WaterState,
  input: CreateIntakeInput,
  nowIso: string = new Date().toISOString(),
): WaterMutationResult {
  const vehicleNo = normalizeHydrantCode(input.vehicleNo)
  const code = normalizeHydrantCode(input.code)
  if (!vehicleNo) return fail('请填写车辆编号，例如 V93')
  if (!code) return fail('请填写完整水源编号，例如 H9 或 H90')
  if (input.mode === 'manual' && !input.note?.trim()) {
    return fail('人工依据登记必须填写现场位置备注/辨认说明')
  }

  state.seq.case += 1
  state.seq.intake += 1
  const caseSeq = state.seq.case
  const intakeSeq = state.seq.intake
  const date = compactDate(nowIso)
  const caseId = `LC-NEW-${caseSeq}`
  const intakeId = `WI-NEW-${intakeSeq}`
  const pendingCheckNo = `PEND-${code}-${date}-${String(caseSeq).padStart(2, '0')}`
  const acceptanceNo =
    input.acceptanceNo?.trim() || `SLS-${date}-${vehicleNo}-${code}-${String(intakeSeq).padStart(2, '0')}`
  const ticketNo =
    input.ticketNo?.trim() || `CJ-YS-${date}-${vehicleNo}-${String(intakeSeq).padStart(2, '0')}`
  const operator = input.operator?.trim() || '回站车检受理员'

  const labelCase: LabelCase = {
    id: caseId,
    caseNo: `LABEL-${code}-${date}-${caseSeq}`,
    status: 'awaiting_read',
    hydrantCode: code,
    pendingCheckNo,
    locationNote: input.note?.trim() || undefined,
    createdAt: nowIso,
    updatedAt: nowIso,
    evidenceIds: [],
    intakeId,
    vehicleNo,
    history: [history(nowIso, '建立标签补办单', `车检受理关联标签单，待核号 ${pendingCheckNo}。`, operator)],
  }

  const primaryEvidenceIds: string[] = []
  if (input.mode === 'manual') {
    const emptyId = addEvidence(state, {
      caseId,
      type: 'empty_label',
      title: '标签不可读，设备回传空标签',
      sourceCode: '',
      rawLabel: '',
      occurredAt: nowIso,
      operator,
      device: '现场手机',
      reason: EMPTY_LABEL_REASON,
    })
    primaryEvidenceIds.push(emptyId)

    state.seq.evidence += 1
    const evidenceSeq = state.seq.evidence
    const checkNo = input.checkNo?.trim() || `XCH-${code}-${date}-${String(evidenceSeq).padStart(2, '0')}`
    const manualId = `WE-NEW-${evidenceSeq}`
    state.evidence.push({
      id: manualId,
      caseId,
      type: 'manual_identification',
      title: `人工辨认 ${code} 并开具现场核对号`,
      sourceCode: code,
      rawLabel: `${code}（手写）`,
      occurredAt: nowIso,
      operator,
      detail: input.note?.trim() || input.declaration?.trim() || '现场人工辨认。',
      checkNo,
    })
    primaryEvidenceIds.push(manualId)
    labelCase.evidenceIds = [...primaryEvidenceIds]
    labelCase.fieldCheckNo = checkNo
    labelCase.manualOperator = operator
    labelCase.manualAt = nowIso
    labelCase.status = 'manual_identified'
    labelCase.history.push(history(nowIso, '人工辨认', `按手填备注确认 ${code}，现场核对号 ${checkNo}。`, operator))
  } else {
    const scanId = addEvidence(state, {
      caseId,
      type: 'device_scan',
      title: `设备/后补扫码确认 ${code}`,
      sourceCode: code,
      rawLabel: code,
      occurredAt: nowIso,
      operator,
      device: '扫码/相机设备',
      detail: input.note?.trim() || '设备按完整编号识别。',
      checkNo: input.checkNo?.trim() || undefined,
    })
    primaryEvidenceIds.push(scanId)
    labelCase.evidenceIds = [...primaryEvidenceIds]
    labelCase.status = 'scan_verified'
    labelCase.history.push(history(nowIso, '设备识别', `设备证据确认完整编号 ${code}。`, operator))
  }

  const intake: WaterIntake = {
    id: intakeId,
    ticketNo,
    vehicleNo,
    claimedCode: code,
    acceptedCode: code,
    acceptanceNo,
    acceptedAt: nowIso,
    acceptedBy: operator,
    declaration:
      input.declaration?.trim() ||
      `登记 ${vehicleNo} 实际在 ${code} 取水；${input.mode === 'manual' ? '采用人工辨认及现场核对号' : '采用设备/后补扫码证据'}。`,
    status: 'accepted',
    labelCaseId: caseId,
    primaryEvidenceIds,
    relatedEvidenceIds: [],
    history: [
      history(nowIso, '车检用水受理', `${vehicleNo} 在 ${code} 取水已获受理号 ${acceptanceNo}。`, operator),
      history(nowIso, '生成核对条', `车检用水核对条 ${ticketNo} 已进入车辆检查待办。`, operator),
    ],
  }

  state.labelCases.push(labelCase)
  state.intakes.push(intake)
  return ok(`已登记 ${vehicleNo} 在 ${code} 的取水受理，受理号 ${acceptanceNo}`, {
    caseId,
    intakeId,
  })
}

export function evidenceForIds(state: WaterState, ids: string[]): WaterEvidence[] {
  return ids
    .map((id) => state.evidence.find((evidence) => evidence.id === id))
    .filter((evidence): evidence is WaterEvidence => Boolean(evidence))
}

export function findIntakeByVehicle(state: WaterState, vehicleNo: string): WaterIntake | undefined {
  const wanted = normalizeHydrantCode(vehicleNo)
  return state.intakes.find((intake) => normalizeHydrantCode(intake.vehicleNo) === wanted)
}

export function manualBasisForIntake(state: WaterState, intake: WaterIntake): WaterEvidence | undefined {
  return evidenceForIds(state, intake.primaryEvidenceIds)
    .reverse()
    .find(
      (evidence) =>
        evidence.type === 'manual_identification' &&
        Boolean(evidence.checkNo) &&
        sameHydrantCode(evidence.sourceCode, intake.acceptedCode),
    )
}

export function deviceBasisForIntake(state: WaterState, intake: WaterIntake): WaterEvidence | undefined {
  return evidenceForIds(state, intake.primaryEvidenceIds)
    .reverse()
    .find(
      (evidence) =>
        ['device_scan', 'supplemental_scan', 'late_camera'].includes(evidence.type) &&
        sameHydrantCode(evidence.sourceCode, intake.acceptedCode),
    )
}

export function confirmIntakeByManual(
  state: WaterState,
  intakeId: string,
  operator: string,
  nowIso: string = new Date().toISOString(),
): WaterMutationResult {
  const intake = state.intakes.find((item) => item.id === intakeId)
  if (!intake) return fail(`没有找到用水受理记录 ${intakeId}`)
  if (intake.status === 'confirmed') return fail('该核对条已经办结确认')
  if (intake.status === 'cross_review') return fail('该记录已转入回访复核，请在复核单中完成结论')

  const basis = manualBasisForIntake(state, intake)
  if (!basis?.checkNo) {
    return fail(`缺少与 ${intake.acceptedCode} 精确对应的现场核对号，不能办成带人工依据的确认`)
  }

  intake.status = 'confirmed'
  intake.basis = 'manual_field_check'
  intake.confirmedAt = nowIso
  intake.confirmedBy = operator.trim() || '车检班长'
  if (intake.discrepancy && !sameHydrantCode(intake.discrepancy.code, intake.acceptedCode)) {
    intake.discrepancy.status = 'resolved_keep_original'
  }
  intake.history.push(
    history(
      nowIso,
      '核对条办结确认',
      `车检用水核对条 ${intake.ticketNo} 按 ${intake.acceptedCode} 人工依据办结；现场核对号 ${basis.checkNo}。异码证据 ${intake.discrepancy?.code ?? ''} 仍独立保留，不并入本次凭据。`,
      operator,
    ),
  )
  return ok(
    `V${intake.vehicleNo.replace(/^V/i, '')} 的车检用水核对条已按 ${intake.acceptedCode} 人工依据（${basis.checkNo}）办结确认`,
    { intakeId: intake.id },
  )
}

export function confirmIntakeByDevice(
  state: WaterState,
  intakeId: string,
  operator: string,
  nowIso: string = new Date().toISOString(),
): WaterMutationResult {
  const intake = state.intakes.find((item) => item.id === intakeId)
  if (!intake) return fail(`没有找到用水受理记录 ${intakeId}`)
  if (intake.status === 'confirmed') return fail('该核对条已经办结确认')
  if (intake.status === 'cross_review') return fail('该记录已转入回访复核，请在复核单中完成结论')

  const basis = deviceBasisForIntake(state, intake)
  if (!basis) return fail(`缺少与 ${intake.acceptedCode} 精确对应的本车设备证据，不能确认`)

  intake.status = 'confirmed'
  intake.basis = 'device_evidence'
  intake.confirmedAt = nowIso
  intake.confirmedBy = operator.trim() || '车检受理员'
  intake.history.push(
    history(nowIso, '核对条办结确认', `车检用水核对条 ${intake.ticketNo} 凭本车独立设备证据 ${basis.id} 确认 ${intake.acceptedCode}。`, operator),
  )
  return ok(`${intake.vehicleNo} 的车检用水核对条已凭 ${intake.acceptedCode} 独立设备证据办结确认`, {
    intakeId: intake.id,
  })
}

export function transferIntakeToReview(
  state: WaterState,
  intakeId: string,
  reason: string,
  operator: string,
  nowIso: string = new Date().toISOString(),
  deviceCodeInput?: string,
): WaterMutationResult {
  const intake = state.intakes.find((item) => item.id === intakeId)
  if (!intake) return fail(`没有找到用水受理记录 ${intakeId}`)
  if (intake.status === 'confirmed') return fail('该核对条已办结，不能再转入复核')
  if (intake.status === 'cross_review' && intake.reviewCaseId) {
    return fail('该核对条已在跨地点回访复核中')
  }

  const relatedCode =
    intake.discrepancy?.code ||
    deviceCodeInput ||
    evidenceForIds(state, intake.relatedEvidenceIds)
      .map((evidence) => evidence.sourceCode)
      .find((code) => code && !sameHydrantCode(code, intake.acceptedCode))

  const deviceCode = normalizeHydrantCode(relatedCode)
  if (!deviceCode || sameHydrantCode(deviceCode, intake.acceptedCode)) {
    return fail('转入跨地点回访复核需要一个与原取水编号精确不同的设备结果')
  }

  state.seq.review += 1
  const reviewSeq = state.seq.review
  const reviewId = `HF-NEW-${reviewSeq}`
  const reviewNo = `HF-KDDD-${compactDate(nowIso)}-${String(reviewSeq).padStart(2, '0')}`
  const review: CrossLocationReview = {
    id: reviewId,
    reviewNo,
    intakeId: intake.id,
    vehicleNo: intake.vehicleNo,
    manualCode: intake.acceptedCode,
    deviceCode,
    reason:
      reason.trim() ||
      `同一次取水存在 ${intake.acceptedCode} 人工/受理依据与晚到设备结果 ${deviceCode} 的跨地点差异，需回访复核。`,
    status: 'open',
    createdAt: nowIso,
    createdBy: operator.trim() || '班长',
    evidenceIds: [...intake.primaryEvidenceIds, ...intake.relatedEvidenceIds],
    history: [
      history(nowIso, '发起跨地点回访复核', `人工位置 ${intake.acceptedCode}，设备位置 ${deviceCode}；两类证据均保留。`, operator),
    ],
  }
  state.reviews.push(review)
  intake.status = 'cross_review'
  intake.reviewCaseId = reviewId
  if (intake.discrepancy) intake.discrepancy.status = 'reviewing'
  intake.history.push(history(nowIso, '转入回访复核', `已创建复核单 ${reviewNo}，暂不办结本次车检确认。`, operator))
  return ok(`已为 ${intake.vehicleNo} 创建跨地点回访复核单 ${reviewNo}`, { reviewId, intakeId: intake.id })
}

export function resolveReviewKeepOriginal(
  state: WaterState,
  reviewId: string,
  operator: string,
  note: string,
  nowIso: string = new Date().toISOString(),
): WaterMutationResult {
  const review = state.reviews.find((item) => item.id === reviewId)
  if (!review) return fail(`没有找到回访复核单 ${reviewId}`)
  if (review.status !== 'open') return fail('该复核单已有结论')
  const intake = state.intakes.find((item) => item.id === review.intakeId)
  if (!intake) return fail('复核单关联的车检用水记录不存在')

  review.status = 'resolved_keep_original'
  review.history.push(
    history(
      nowIso,
      '复核结论',
      `维持原取水地 ${review.manualCode}，按现场人工依据办结；${review.deviceCode} 设备证据继续独立留存。${note.trim() ? ` 复核说明：${note.trim()}` : ''}`,
      operator,
    ),
  )

  intake.status = 'confirmed'
  intake.basis = 'review_original'
  intake.confirmedAt = nowIso
  intake.confirmedBy = operator.trim() || '班长'
  if (intake.discrepancy) intake.discrepancy.status = 'resolved_keep_original'
  intake.history.push(
    history(nowIso, '复核后办结', `回访复核 ${review.reviewNo} 完成，维持 ${intake.acceptedCode}。`, operator),
  )
  return ok(`复核完成：${review.vehicleNo} 按原取水 ${review.manualCode} 办结，${review.deviceCode} 证据独立保留`, {
    reviewId,
    intakeId: intake.id,
  })
}
