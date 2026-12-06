import assert from 'node:assert/strict'

import {
  confirmIntakeByDevice,
  confirmIntakeByManual,
  createLabelCase,
  createSeedWaterState,
  createWaterIntake,
  recordLabelRead,
  resolveReviewKeepOriginal,
  sameHydrantCode,
  submitManualIdentification,
  transferIntakeToReview,
} from '../src/domain/water-reconciliation.ts'

const seed = createSeedWaterState()

// 1. 种子场景中的关键编号和受理凭据齐全，且 H9/H90 是不同水源。
assert.equal(sameHydrantCode('H9', 'h9'), true)
assert.equal(sameHydrantCode('H9', 'H90'), false)
assert.equal(sameHydrantCode('H9', 'H-9'), false)

const v93 = seed.intakes.find((item) => item.vehicleNo === 'V93')
const v94 = seed.intakes.find((item) => item.vehicleNo === 'V94')
assert.ok(v93 && v94)
assert.equal(v93.acceptedCode, 'H9')
assert.equal(v93.acceptanceNo, 'SLS-20261206-V93-H9-001')
assert.equal(v93.ticketNo, 'CJ-YS-20261206-V93-01')
assert.equal(v93.discrepancy?.code, 'H90')
assert.equal(v94.acceptedCode, 'H90')
assert.equal(v94.acceptanceNo, 'SLS-20261206-V94-H90-001')

const credentialIds = new Set([...v93.primaryEvidenceIds, ...v93.relatedEvidenceIds])
for (const id of v94.primaryEvidenceIds) assert.equal(credentialIds.has(id), false, `V94 凭据 ${id} 不得混入 V93`)
assert.ok(v94.primaryEvidenceIds.includes('WE-H90-V94-FAIL'))
assert.ok(v94.primaryEvidenceIds.includes('WE-H90-V94-SCAN'))
assert.ok(seed.evidence.find((item) => item.id === 'WE-H90-LATE-V93-CAM')?.sourceCode === 'H90')

// 2. V93 可按 H9 现场核对号直接办结，H90 晚到证据继续独立保留。
{
  const state = createSeedWaterState()
  const intake = state.intakes.find((item) => item.vehicleNo === 'V93')!
  const result = confirmIntakeByManual(state, intake.id, '班长 周敏', '2026-12-06T12:00:00+08:00')
  assert.equal(result.ok, true, result.message)
  assert.equal(intake.status, 'confirmed')
  assert.equal(intake.basis, 'manual_field_check')
  assert.equal(intake.discrepancy?.status, 'resolved_keep_original')
  assert.deepEqual(intake.relatedEvidenceIds, ['WE-H90-LATE-V93-CAM'])
  const v94Again = state.intakes.find((item) => item.vehicleNo === 'V94')!
  assert.equal(v94Again.status, 'accepted')
}

// 3. V93 也可以先转入跨地点回访复核，复核后维持原 H9 办结。
{
  const state = createSeedWaterState()
  const intake = state.intakes.find((item) => item.vehicleNo === 'V93')!
  const reviewResult = transferIntakeToReview(
    state,
    intake.id,
    '班长核对同一次取水：H9 人工依据与 H90 迟到相机结果不一致',
    '班长 周敏',
    '2026-12-06T12:05:00+08:00',
  )
  assert.equal(reviewResult.ok, true, reviewResult.message)
  assert.equal(intake.status, 'cross_review')
  assert.equal(state.reviews.length, 1)
  const review = state.reviews[0]
  assert.equal(review.manualCode, 'H9')
  assert.equal(review.deviceCode, 'H90')

  const resolveResult = resolveReviewKeepOriginal(
    state,
    review.id,
    '班长 周敏',
    '手写位置和现场核对号吻合，维持 H9；H90 另案证据保留',
    '2026-12-06T12:20:00+08:00',
  )
  assert.equal(resolveResult.ok, true, resolveResult.message)
  assert.equal(review.status, 'resolved_keep_original')
  assert.equal(intake.status, 'confirmed')
  assert.equal(intake.basis, 'review_original')
}

// 4. V94 凭自己的 H90 设备证据办结；不能使用 V93 的迟到证据。
{
  const state = createSeedWaterState()
  const v94Intake = state.intakes.find((item) => item.vehicleNo === 'V94')!
  const result = confirmIntakeByDevice(state, v94Intake.id, '周敏', '2026-12-06T12:10:00+08:00')
  assert.equal(result.ok, true, result.message)
  assert.equal(v94Intake.status, 'confirmed')
  assert.equal(v94Intake.basis, 'device_evidence')
  const v93Intake = state.intakes.find((item) => item.vehicleNo === 'V93')!
  assert.equal(v93Intake.status, 'accepted')
  const wrongVehicleDeviceResult = confirmIntakeByDevice(state, v93Intake.id, '周敏')
  assert.equal(wrongVehicleDeviceResult.ok, false)
  assert.match(wrongVehicleDeviceResult.message, /缺少与 H9 精确对应的本车设备证据/)
}

// 5. 给 H9 补办单补入 H90 后，系统必须标记冲突且不能覆盖 H9 人工编号。
{
  const state = createSeedWaterState()
  const caseItem = state.labelCases.find((item) => item.id === 'LC-H9-MANUAL')!
  const result = recordLabelRead(
    state,
    caseItem.id,
    { outcome: 'success', code: 'H90', kind: 'supplemental_scan', operator: '测试' },
    '2026-12-06T12:30:00+08:00',
  )
  assert.equal(result.ok, true)
  assert.equal(caseItem.hydrantCode, 'H9')
  assert.equal(caseItem.status, 'conflict_open')
  const newEvidence = state.evidence.at(-1)!
  assert.equal(newEvidence.sourceCode, 'H90')
}

// 6. 新标签空读/失败后恢复手工办理，待核号保留并可开具现场核对号。
{
  const state = createSeedWaterState()
  const created = createWaterIntake(state, {
    vehicleNo: 'V95',
    code: 'H100',
    mode: 'manual',
    note: '新场景：标签被泥污覆盖，手写位置在东侧栓',
    operator: '测试员',
  })
  assert.equal(created.ok, true, created.message)
  const intake = state.intakes.at(-1)!
  const caseItem = state.labelCases.at(-1)!
  assert.match(caseItem.pendingCheckNo, /^PEND-H100-/)
  assert.ok(caseItem.fieldCheckNo?.startsWith('XCH-H100-'))
  assert.equal(intake.acceptedCode, 'H100')

  const sameScan = recordLabelRead(
    state,
    caseItem.id,
    { outcome: 'success', code: 'H100', kind: 'supplemental_scan', operator: '后补扫码' },
    '2026-12-06T12:55:00+08:00',
  )
  assert.equal(sameScan.ok, true, sameScan.message)
  const sameScanEvidence = state.evidence.at(-1)!
  assert.ok(intake.primaryEvidenceIds.includes(sameScanEvidence.id), '同编号手填和设备证据应关联到同一车检受理')
  assert.equal(intake.relatedEvidenceIds.includes(sameScanEvidence.id), false)

  const confirmed = confirmIntakeByManual(state, intake.id, '班长', '2026-12-06T13:00:00+08:00')
  assert.equal(confirmed.ok, true, confirmed.message)
}

// 6b. 已关联车检的手填 H200 遇到设备 H201 时，异码证据进入关联分账并可按原 H200 办结。
{
  const state = createSeedWaterState()
  const created = createWaterIntake(state, {
    vehicleNo: 'V96',
    code: 'H200',
    mode: 'manual',
    note: '手填 H200 现场位置',
    operator: '测试员',
  })
  assert.equal(created.ok, true, created.message)
  const intake = state.intakes.at(-1)!
  const caseItem = state.labelCases.at(-1)!

  const distinctScan = recordLabelRead(
    state,
    caseItem.id,
    { outcome: 'success', code: 'H201', kind: 'late_camera', operator: '相机队列' },
    '2026-12-06T13:05:00+08:00',
  )
  assert.equal(distinctScan.ok, true, distinctScan.message)
  const distinctEvidence = state.evidence.at(-1)!
  assert.ok(intake.relatedEvidenceIds.includes(distinctEvidence.id), '异码设备证据必须作为独立关联证据')
  assert.equal(intake.discrepancy?.code, 'H201')
  assert.equal(intake.acceptedCode, 'H200')

  const confirmed = confirmIntakeByManual(state, intake.id, '班长', '2026-12-06T13:10:00+08:00')
  assert.equal(confirmed.ok, true, confirmed.message)
  assert.equal(intake.status, 'confirmed')
  assert.equal(intake.discrepancy?.status, 'resolved_keep_original')
}

// 7. 空标签和读取失败都有可展示原因，且失败后手工提交要求完整备注。
{
  const state = createSeedWaterState()
  const created = createLabelCase(state, { code: '', operator: '测试员' }, '2026-12-06T13:10:00+08:00')
  assert.equal(created.ok, true)
  const caseItem = state.labelCases.find((item) => item.id === created.caseId)!
  const pendingNo = caseItem.pendingCheckNo

  const emptyResult = recordLabelRead(
    state,
    caseItem.id,
    { outcome: 'empty', operator: '手机' },
    '2026-12-06T13:11:00+08:00',
  )
  assert.equal(emptyResult.ok, true)
  assert.equal(caseItem.status, 'empty_await_manual')
  assert.match(state.evidence.at(-1)!.reason ?? '', /空标签|磨损/)

  const failedResult = recordLabelRead(
    state,
    caseItem.id,
    { outcome: 'failed', reason: '相机拍摄超时：12 秒内未收到识别结果。' },
    '2026-12-06T13:12:00+08:00',
  )
  assert.equal(failedResult.ok, true)
  assert.equal(caseItem.status, 'failed_await_manual')
  assert.equal(caseItem.pendingCheckNo, pendingNo)
  assert.match(state.evidence.at(-1)!.reason ?? '', /拍摄超时/)

  const invalidManual = submitManualIdentification(
    state,
    caseItem.id,
    { code: 'H200', note: '' },
    '2026-12-06T13:13:00+08:00',
  )
  assert.equal(invalidManual.ok, false)

  const manualResult = submitManualIdentification(
    state,
    caseItem.id,
    { code: 'H200', note: '手写位置：东侧消防栓，标签被泥污覆盖。', operator: '测试班长' },
    '2026-12-06T13:14:00+08:00',
  )
  assert.equal(manualResult.ok, true, manualResult.message)
  assert.equal(caseItem.pendingCheckNo, pendingNo)
  assert.equal(caseItem.hydrantCode, 'H200')
  assert.match(caseItem.fieldCheckNo ?? '', /^XCH-H200-/)
}

console.log('water-reconciliation scenario assertions passed')
