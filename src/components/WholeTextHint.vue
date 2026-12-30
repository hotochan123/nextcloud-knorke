<!--
  - SPDX-FileCopyrightText: 2026 hotochan123
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->
<template>
	<div ref="root"
		class="knorke-wholetext"
		:class="{ 'knorke-wholetext--hold': hold }"
		:role="hold ? 'dialog' : 'tooltip'"
		:aria-label="t('knorke', 'Whole text')"
		:data-knorke-wholetext="id"
		:tabindex="hold ? -1 : undefined"
		:style="style"
		@wheel.stop
		@pointerenter="$emit('hover', true)"
		@pointerleave="$emit('hover', false)">
		<div v-if="head !== ''" class="knorke-wholetext__head" data-knorke-wholetext-head>
			{{ head }}
		</div>
		<div v-if="text !== ''" class="knorke-wholetext__text" data-knorke-wholetext-text>
			<div v-for="(line, i) in lines"
				:key="i"
				class="knorke-wholetext__line"
				:class="{ 'knorke-wholetext__line--item': line.list !== null }">
				<span v-if="line.list !== null" class="knorke-wholetext__marker">{{ line.list.marker }}</span>
				<span class="knorke-wholetext__runs"><template v-for="(r, k) in line.runs" :key="k"><component :is="runTag(r)" :class="runClass(r)">{{ r.text }}</component></template><template v-if="line.runs.length === 0">&#8203;</template></span>
			</div>
		</div>
	</div>
</template>

<script setup>
/*
 * (Factory job 636) The hint of an item's whole text, a DOM popover at the
 * item (prop rect, board px; components/reactions.js popoverPlace) like
 * ReactionNames: from a resting mouse a tooltip, from a tap, a hold or the
 * menu (hold) a popover that takes the focus and closes on Esc or a
 * pointerdown beside it. The head line (an event's date, a period's
 * "name · dates", a bar's dates) stands above the text; the text keeps the
 * Markdown look of the board (model/richText.js parseRich: bold, italic,
 * struck, code, list items, line breaks; links underlined, not clickable).
 * Every text is interpolated, never HTML. Its width and height are limited
 * (knorke.css; round 1: its place beside the item, wholeTextPlace.js, never over it when the board leaves
 * room, its height limited to the room there), a long text scrolls inside; Esc closes it, also the tooltip; the wheel over it scrolls it
 * and never reaches the board.
 */
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { parseRich } from '../model/richText.js'
import { wholePlace } from './wholeTextPlace.js'
import { t } from '../util/l10n.js'

const props = defineProps({
	/** the item */
	id: { type: String, default: '' },
	/** head line ('' for none) */
	head: { type: String, default: '' },
	/** the whole text as stored ('' for none) */
	text: { type: String, default: '' },
	/** {x, y, w, h} board px: the item */
	rect: { type: Object, default: null },
	/** opened by a tap, a hold or the menu: a popover, not a tooltip */
	hold: { type: Boolean, default: false },
})

const emit = defineEmits(['close', 'hover'])

const root = ref(null)
/** {w, h, bw, bh}: the hint (its height not limited to a room) and its board in px (null until measured) */
const measured = ref(null)

const lines = computed(() => parseRich(props.text).lines)

const style = computed(() => {
	const m = measured.value
	const p = wholePlace(props.rect, m ? { w: m.w, h: m.h } : null, m ? { w: m.bw, h: m.bh } : null)
	return { left: p.x + 'px', top: p.y + 'px', maxHeight: (p.maxH ?? cap(m)) + 'px' }
})

/**
 * @param {object} r a run of parseRich
 * @return {string} its element
 */
function runTag(r) {
	if (r.c) return 'code'
	if (r.b) return 'strong'
	if (r.i) return 'em'
	return 'span'
}

/**
 * @param {object} r a run of parseRich
 * @return {object} its classes (every mark, also the one its element gives)
 */
function runClass(r) {
	return { 'knorke-wholetext--b': r.b, 'knorke-wholetext--i': r.i, 'knorke-wholetext--s': r.s, 'knorke-wholetext--link': !!r.href }
}

/**
 * @param {object|null} m measured
 * @return {number} the hint's highest height: 320 px, at most half the board
 */
function cap(m) {
	return m ? Math.min(320, m.bh / 2) : 320
}

/** Measures the hint (the height of its content, not the room it got) and the board (its parent). */
function measure() {
	const el = root.value
	const box = el?.parentElement
	if (!el || !box) return
	const bh = box.clientHeight
	measured.value = { w: el.offsetWidth, h: Math.min(el.scrollHeight, cap({ bh })), bw: box.clientWidth, bh }
}

watch(() => [props.rect, props.text, props.head], () => nextTick(measure))

// Esc closes the hint, before anything else of the board takes it (the selection stays); (round 2) a tooltip leaves
// the key also to the field, editor or menu it was pressed in
const onKey = (e) => {
	if (e.key !== 'Escape') return
	emit('close')
	const el = e.target
	if (!props.hold && (el?.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el?.tagName ?? '') || el?.closest?.('[data-knorke-menu],[role=menu],[role=dialog]'))) return
	e.stopPropagation()
	e.preventDefault()
}

const onDown = (e) => {
	if (!props.hold) return
	if (root.value && e?.target && !root.value.contains(e.target)) emit('close')
}

onMounted(() => {
	measure()
	document.addEventListener('pointerdown', onDown, true)
	window.addEventListener('keydown', onKey, true)
	window.addEventListener('resize', measure)
	if (props.hold) root.value?.focus?.({ preventScroll: true })
})

onBeforeUnmount(() => {
	document.removeEventListener('pointerdown', onDown, true)
	window.removeEventListener('keydown', onKey, true)
	window.removeEventListener('resize', measure)
})
</script>
