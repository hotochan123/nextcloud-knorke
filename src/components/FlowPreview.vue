<!--
  - SPDX-FileCopyrightText: 2026 hotochan123
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->
<template>
	<svg class="knorke-aidialog__preview"
		:viewBox="`-8 -8 ${preview.w + 16} ${preview.h + 16}`"
		role="img"
		:aria-label="preview.frames ? n('knorke', 'Preview: %n frame', 'Preview: %n frames', preview.frames) : n('knorke', 'Preview: %n node', 'Preview: %n nodes', preview.boxes.length)">
		<defs v-if="preview.arrows">
			<marker id="knorke-ai-tip"
				viewBox="0 0 10 10"
				refX="9"
				refY="5"
				markerWidth="6"
				markerHeight="6"
				orient="auto">
				<path d="M0 0L10 5L0 10Z" fill="#8a8f94" />
			</marker>
		</defs>
		<g v-if="preview.pool" data-knorke-ai="diagram-pool">
			<rect x="0"
				y="0"
				:width="preview.pool.w"
				:height="preview.pool.h"
				fill="#ffffff"
				stroke="#3d4044"
				stroke-width="2" />
			<line v-if="preview.pool.head > 0"
				:x1="preview.pool.head"
				y1="0"
				:x2="preview.pool.head"
				:y2="preview.pool.h"
				stroke="#3d4044"
				stroke-width="1" />
			<g v-for="(ln, i) in preview.pool.lanes" :key="ln.key">
				<line v-if="i > 0"
					x1="0"
					:y1="ln.y"
					:x2="preview.pool.w"
					:y2="ln.y"
					stroke="#3d4044"
					stroke-width="1" />
				<text v-if="ln.label && preview.pool.head > 0"
					:x="ln.cx"
					:y="ln.cy"
					:transform="`rotate(-90 ${ln.cx} ${ln.cy})`"
					text-anchor="middle"
					dominant-baseline="central"
					font-size="15"
					font-weight="bold"
					fill="#191b1d"
					data-knorke-ai="diagram-lane">{{ ln.label }}</text>
			</g>
		</g>
		<path v-for="(d, i) in preview.dashed || []"
			:key="'a' + i"
			:d="d"
			fill="none"
			stroke="#8a8f94"
			stroke-width="2"
			stroke-dasharray="4 4"
			marker-end="url(#knorke-ai-tip)" />
		<path v-for="(d, i) in preview.lines"
			:key="'l' + i"
			:d="d"
			fill="none"
			stroke="#8a8f94"
			stroke-width="2"
			:marker-end="preview.arrows ? 'url(#knorke-ai-tip)' : null" />
		<text v-for="(lb, i) in preview.labels || []"
			:key="'t' + i"
			:x="lb.x"
			:y="lb.y"
			font-size="13"
			fill="#5b5f63">{{ lb.text }}</text>
		<g v-for="b in preview.boxes" :key="b.key">
			<path v-if="b.d"
				:d="b.d"
				:fill="b.fill"
				:stroke="b.stroke"
				:stroke-width="b.sw ?? 2" />
			<rect v-else
				:x="b.x"
				:y="b.y"
				:width="b.w"
				:height="b.h"
				rx="8"
				:fill="b.fill"
				:stroke="b.stroke"
				stroke-width="2" />
			<text v-if="b.label"
				text-anchor="middle"
				dominant-baseline="central"
				:font-size="b.root ? 18 : 15"
				:font-weight="b.root ? 'bold' : 'normal'"
				fill="#191b1d"><tspan v-for="(ln, i) in rows(b)"
					:key="i"
					:x="b.x + b.w / 2"
					:y="ln.y">{{ ln.text }}</tspan></text>
		</g>
	</svg>
</template>

<script setup>
/*
 * The preview of a new diagram (factory job 361, moved out of
 * AiDiagramDialog.vue for the process text window too): aiPreview.js's
 * boxes, lines, labels and pool as a light SVG, texts as text, never markup.
 */
import { n } from '../util/l10n.js'
import { labelRows } from './aiPreview.js'

const props = defineProps({
	preview: { type: Object, required: true },
})

/** (job 774) A flow's boxes have their size on the board: their texts wrap; a mind map's fit their text already. */
const rows = (b) => (props.preview.arrows ? labelRows(b) : [{ text: b.label, y: b.ty ?? b.y + b.h / 2 }])
</script>
