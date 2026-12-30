<!--
  - SPDX-FileCopyrightText: 2026 hotochan123
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->
<template>
	<svg class="knorke-aidialog__preview"
		:viewBox="`-8 -8 ${preview.w + 16} ${preview.h + 16 + below}`"
		role="img"
		:aria-label="summary">
		<!-- the board stays light in the dark theme: so does the preview, its texts stay readable -->
		<rect class="knorke-aidialog__paper"
			:x="-8"
			:y="-8"
			:width="preview.w + 16"
			:height="preview.h + 16 + below"
			fill="#f5f5f5" />
		<defs>
			<marker v-for="(c, s) in COLORS"
				:id="'knorke-aic-tip-' + s"
				:key="s"
				viewBox="0 0 10 10"
				refX="9"
				refY="5"
				markerWidth="6"
				markerHeight="6"
				orient="auto">
				<path d="M0 0L10 5L0 10Z" :fill="c.stroke" />
			</marker>
		</defs>
		<line v-for="(l, i) in preview.lines"
			:key="'l' + i"
			:x1="l.x1"
			:y1="l.y1"
			:x2="l.x2"
			:y2="l.y2"
			:stroke="COLORS[l.status].stroke"
			stroke-width="2"
			:stroke-dasharray="l.status === 'removed' ? '6 4' : null"
			:marker-end="l.arrow ? `url(#knorke-aic-tip-${l.status})` : null"
			:data-knorke-ai-status="l.status" />
		<text v-for="(lb, i) in preview.labels"
			:key="'t' + i"
			:x="lb.x"
			:y="lb.y"
			font-size="13"
			:text-decoration="lb.status === 'removed' ? 'line-through' : null"
			:fill="COLORS[lb.status].text">{{ lb.text }}</text>
		<g v-for="(b, i) in preview.boxes" :key="'b' + i" :data-knorke-ai-status="b.status">
			<path v-if="b.d"
				:d="b.d"
				:fill="COLORS[b.status].fill"
				:stroke="COLORS[b.status].stroke"
				:stroke-dasharray="b.status === 'removed' ? '6 4' : null"
				stroke-width="2" />
			<rect v-else
				:x="b.x"
				:y="b.y"
				:width="b.w"
				:height="b.h"
				rx="8"
				:fill="COLORS[b.status].fill"
				:stroke="COLORS[b.status].stroke"
				:stroke-dasharray="b.status === 'removed' ? '6 4' : null"
				stroke-width="2" />
			<text v-if="b.label"
				text-anchor="middle"
				dominant-baseline="central"
				font-size="15"
				:text-decoration="b.status === 'removed' ? 'line-through' : null"
				:fill="COLORS[b.status].text"><tspan v-for="(ln, j) in rows(b)"
					:key="j"
					:x="b.x + b.w / 2"
					:y="ln.y">{{ ln.text }}</tspan></text>
		</g>
	</svg>
</template>

<script setup>
/*
 * The preview of a change (factory job 361, moved out of AiChangeDialog.vue
 * for the process text window too): aiChange.js changePreview's boxes and
 * lines as a light SVG with each part's status [data-knorke-ai-status] new,
 * changed, removed (dashed, struck through) or same; texts as text.
 */
import { computed } from 'vue'
import { hasLabel } from '../model/shapes.js'
import { t } from '../util/l10n.js'
import { labelRows } from './aiPreview.js'

/** The look of each status (light SVG like the preview of "Create with AI"). */
const COLORS = Object.freeze({
	same: Object.freeze({ stroke: '#8a8f94', fill: '#ffffff', text: '#191b1d' }),
	new: Object.freeze({ stroke: '#2e7d32', fill: '#e8f5e9', text: '#1b5e20' }),
	changed: Object.freeze({ stroke: '#00679e', fill: '#e3f2fd', text: '#0d3c61' }),
	removed: Object.freeze({ stroke: '#c62828', fill: '#ffebee', text: '#8e0000' }),
})

const props = defineProps({
	preview: { type: Object, required: true },
})

/** (job 774) the label of an event or gateway stands below it, as on the board; the others wrap in their box */
const under = (b) => hasLabel(b.kind)
const rows = (b) => labelRows({ ...b, slim: b.kind === 'diamond', ty: under(b) ? b.y + b.h + 16 : undefined })
/** room for those labels under the lowest shapes */
const below = computed(() => (props.preview.boxes.some((b) => b.label && under(b)) ? 36 : 0))

const summary = computed(() => {
	const c = props.preview?.counts ?? { added: 0, changed: 0, removed: 0 }
	return t('knorke', 'Preview: {added} new, {changed} changed, {removed} removed', c)
})
</script>
