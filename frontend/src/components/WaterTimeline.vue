<template>
  <ol class="evidence-timeline" data-testid="water-evidence-timeline">
    <li
      v-for="evidence in evidence"
      :key="evidence.id"
      class="evidence-item"
      :data-evidence-id="evidence.id"
      :data-type="evidence.type"
    >
      <div class="evidence-dot" :class="`is-${evidence.type}`" aria-hidden="true"></div>
      <div class="evidence-body">
        <div class="evidence-title-line">
          <strong>{{ evidence.title }}</strong>
          <code v-if="evidence.sourceCode" class="code-chip" :data-code="evidence.sourceCode">
            {{ evidence.sourceCode }}
          </code>
          <span v-if="evidence.checkNo" class="check-chip" data-testid="evidence-check-no">
            核对号 {{ evidence.checkNo }}
          </span>
        </div>
        <p v-if="evidence.reason" class="evidence-reason">
          <span class="reason-label">读取原因/说明：</span>{{ evidence.reason }}
        </p>
        <p v-if="evidence.detail" class="evidence-detail">{{ evidence.detail }}</p>
        <div class="evidence-meta">
          <span class="evidence-id">{{ evidence.id }}</span>
          <span>{{ formatTime(evidence.occurredAt) }}</span>
          <span v-if="evidence.operator">{{ evidence.operator }}</span>
          <span v-if="evidence.device">{{ evidence.device }}</span>
        </div>
      </div>
    </li>
    <li v-if="!evidence.length" class="evidence-empty">暂无证据记录</li>
  </ol>
</template>

<script setup lang="ts">
import type { WaterEvidence } from '@/domain/water-reconciliation'

defineProps<{ evidence: WaterEvidence[] }>()

function formatTime(value: string): string {
  return value.replace('T', ' ').replace(/\+08:00$/, '')
}
</script>

<style scoped>
.evidence-timeline {
  list-style: none;
  margin: 10px 0 0;
  padding: 0;
}
.evidence-item {
  position: relative;
  display: grid;
  grid-template-columns: 18px 1fr;
  gap: 10px;
  padding: 0 0 14px;
}
.evidence-item:not(:last-child)::before {
  content: '';
  position: absolute;
  left: 8px;
  top: 18px;
  bottom: 0;
  width: 2px;
  background: #d6e0da;
}
.evidence-dot {
  width: 18px;
  height: 18px;
  border-radius: 50%;
  margin-top: 2px;
  border: 3px solid #fff;
  box-shadow: 0 0 0 1px #b9c8bf;
  background: #64748b;
  z-index: 1;
}
.evidence-dot.is-empty_label,
.evidence-dot.is-label_failure {
  background: #d97706;
  box-shadow: 0 0 0 1px #f0c674;
}
.evidence-dot.is-manual_identification,
.evidence-dot.is-field_check {
  background: #175849;
  box-shadow: 0 0 0 1px #708c70;
}
.evidence-dot.is-device_scan,
.evidence-dot.is-supplemental_scan {
  background: #1f6feb;
  box-shadow: 0 0 0 1px #9dbcf5;
}
.evidence-dot.is-late_camera {
  background: #b42318;
  box-shadow: 0 0 0 1px #f0a79f;
}
.evidence-body {
  min-width: 0;
  background: #f8faf8;
  border: 1px solid #dce5df;
  border-radius: 8px;
  padding: 9px 11px;
}
.evidence-title-line {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}
.evidence-title-line strong {
  font-size: 13px;
  color: #192e27;
}
.code-chip,
.check-chip {
  display: inline-flex;
  align-items: center;
  border-radius: 999px;
  padding: 2px 8px;
  font-size: 12px;
  font-weight: 700;
  white-space: nowrap;
}
.code-chip {
  background: #e7f0ff;
  color: #174ea6;
  border: 1px solid #b9d2fb;
  font-family: 'IBM Plex Mono', monospace;
}
.check-chip {
  background: #e3efe8;
  color: #175849;
  border: 1px solid #b8d2c2;
}
.evidence-reason,
.evidence-detail {
  margin: 6px 0 0;
  font-size: 12.5px;
  line-height: 1.65;
  color: #43544d;
}
.evidence-reason {
  color: #8a4b08;
}
.reason-label {
  font-weight: 700;
}
.evidence-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 10px;
  margin-top: 7px;
  font-size: 11.5px;
  color: #6b7c74;
}
.evidence-id {
  font-family: 'IBM Plex Mono', monospace;
}
.evidence-empty {
  color: #64748b;
  font-size: 13px;
  padding: 8px 0;
}
</style>
