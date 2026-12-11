<!--
  - SPDX-FileCopyrightText: 2026 hotochan123
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->
<template>
	<div ref="root"
		class="knorke-chlist"
		role="listbox"
		:aria-label="spot.text"
		:aria-activedescendant="hi >= 0 ? rowId(hi) : undefined"
		data-knorke-chlist
		:data-knorke-chlist-kind="spot.kind"
		:style="style"
		@pointerenter="onEnter"
		@pointerleave="onLeave">
		<div class="knorke-chlist__head">
			{{ spot.text }}
		</div>
		<div ref="rows" class="knorke-chlist__rows">
			<div v-for="(e, i) in spot.entries"
				:id="rowId(i)"
				:key="e.id"
				class="knorke-chlist__row"
				:class="{ 'knorke-chlist__row--hi': i === hi }"
				role="option"
				:aria-selected="i === hi ? 'true' : 'false'"
				:data-knorke-chlist-row="e.id"
				@pointerenter="hi = i"
				@click="$emit('pick', e.id)">
				<span class="knorke-chlist__dot" :style="{ background: e.colour }" />
				<span class="knorke-chlist__title">{{ e.title }}</span>
				<span class="knorke-chlist__date">{{ e.date }}</span>
			</div>
		</div>
	</div>
</template>

<script setup>
/*
 * (Factory job 552, design round 6b step 10) The list of a chronology's dense spot or magnifier
 * ([data-knorke-chlist]): 300 wide, the head "{range} · {n} events", one row per event 30 high with its colour dot,
 * title and date ([data-knorke-chlist-row=<id>], role option). A click or tap on a row, or Enter, picks it (the
 * session zooms to it); ↑ ↓ light a row, Esc closes; while the list is open these keys never reach the board. A
 * pointerdown beside it (not on its target) closes it. The pointer entering and leaving it is reported (the session
 * closes a hovered list 300 ms after the pointer left it). Titles are interpolated text, never HTML.
 */
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { LIST_W, listHeight, listKey, listPlace } from './chronoList.js'

const props = defineProps({
	/** {chrono, key, kind, text, entries: [{id, colour, title, date}], rect, at} (board px) */
	spot: { type: Object, required: true },
})

const emit = defineEmits(['pick', 'close', 'enter', 'leave'])

const root = ref(null)
const rows = ref(null)
/** the row lit (-1: none) */
const hi = ref(-1)
/** the board's size (px; null until measured) */
const board = ref(null)

const rowId = (i) => 'knorke-chlist-' + i

const style = computed(() => {
	const h = listHeight(props.spot.entries.length, board.value?.h)
	const p = listPlace(props.spot, h, board.value)
	return { left: p.x + 'px', top: p.y + 'px', width: LIST_W + 'px', maxHeight: h + 'px' }
})

/** Measures the board (the list's parent). */
function measure() {
	const box = root.value?.parentElement
	if (box) board.value = { w: box.clientWidth, h: box.clientHeight }
}

watch(() => props.spot.key, () => { hi.value = -1 })
watch(hi, (i) => nextTick(() => rows.value?.children?.[i]?.scrollIntoView?.({ block: 'nearest' })))

const onEnter = () => emit('enter')
const onLeave = (e) => {
	if (e?.pointerType !== 'touch') emit('leave')
}

/** @param {EventTarget|null} t @return {boolean} a text field has the key */
const typing = (t) => !!t && (t.isContentEditable === true || ['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName))

const onKey = (e) => {
	if (e.isComposing || typing(e.target) || e.ctrlKey || e.metaKey || e.altKey) return
	const r = listKey(hi.value, e.key, props.spot.entries.length)
	if (r === null) return
	e.preventDefault()
	e.stopImmediatePropagation()
	if (r.close) emit('close')
	else if (r.pick !== undefined) emit('pick', props.spot.entries[r.pick].id)
	else hi.value = r.hi
}

const onDown = (e) => {
	const el = root.value
	if (!el || (e?.target && el.contains(e.target))) return
	// a press on the list's own target (the sign, the magnifier) leaves it to the scene: no flicker
	const b = el.parentElement?.getBoundingClientRect?.()
	const r = props.spot.rect
	if (b && r && Number.isFinite(e.clientX)) {
		const x = e.clientX - b.left
		const y = e.clientY - b.top
		if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) return
	}
	emit('close')
}

onMounted(() => {
	measure()
	window.addEventListener('keydown', onKey, true)
	document.addEventListener('pointerdown', onDown, true)
	window.addEventListener('resize', measure)
})

onBeforeUnmount(() => {
	window.removeEventListener('keydown', onKey, true)
	document.removeEventListener('pointerdown', onDown, true)
	window.removeEventListener('resize', measure)
})
</script>
