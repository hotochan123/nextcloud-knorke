<!--
  - SPDX-FileCopyrightText: 2026 hotochan123
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->
<template>
	<NcDialog :name="t('knorke', 'Insert')"
		size="normal"
		class="knorke-dialog knorke-gallery"
		data-knorke-dialog="insert"
		data-knorke-insert-gallery
		:set-return-focus="false"
		@update:open="(o) => !o && $emit('close')">
		<div ref="gridEl"
			class="knorke-gallery__grid"
			role="group"
			:aria-label="t('knorke', 'Insert')">
			<button v-for="(g, i) in items"
				:key="g.key"
				type="button"
				class="knorke-gallery__tile"
				:data-knorke-insert="g.key"
				:aria-label="g.name + ': ' + g.desc"
				:tabindex="i === focused ? 0 : -1"
				@click="pick(g.key)"
				@focus="focused = i"
				@keydown="(e) => onKey(e, i)">
				<svg class="knorke-gallery__preview"
					:viewBox="'0 0 ' + PREVIEW_W + ' ' + PREVIEW_H"
					:width="PREVIEW_W"
					:height="PREVIEW_H"
					aria-hidden="true">
					<component :is="e.tag"
						v-for="(e, k) in previews[g.key]"
						:key="k"
						v-bind="e.a" />
				</svg>
				<span class="knorke-gallery__name">{{ g.name }}</span>
				<span class="knorke-gallery__desc">{{ g.desc }}</span>
			</button>
		</div>
	</NcDialog>
</template>

<script setup>
/*
 * (Job 532, design round 6 step 5, I3) The gallery "Insert"
 * ([data-knorke-insert-gallery]): six tiles ([data-knorke-insert=<key>],
 * insertGallery.js) with a preview, the name and one sentence, three columns
 * (two below 600 px). The arrow keys, Home and End move the focus (a roving
 * tabindex), Enter, Space or a click emit pick(key) once; Esc and the
 * dialog's "×" emit close. The focus starts at the tile of prop start (the
 * key Z: 'plan'; the toolbar's button: the first).
 */
import { nextTick, onMounted, ref } from 'vue'
import NcDialog from '@nextcloud/vue/components/NcDialog'
import { t } from '../util/l10n.js'
import { GALLERY_KEYS, PREVIEW_H, PREVIEW_W, galleryItems, galleryMove, previewOf } from './insertGallery.js'

const props = defineProps({
	/** the key of the tile that gets the focus first */
	start: { type: String, default: 'table' },
})

const emit = defineEmits(['pick', 'close'])

const items = galleryItems()
const previews = Object.fromEntries(GALLERY_KEYS.map((k) => [k, previewOf(k)]))
const gridEl = ref(null)
/** The tile with tabindex 0. */
const focused = ref(Math.max(0, GALLERY_KEYS.indexOf(props.start)))
/** Set by the first pick: a second click on the closing dialog inserts nothing. */
let done = false

/**
 * @param {string} key a gallery key
 */
function pick(key) {
	if (done) return
	done = true
	emit('pick', key)
}

/** @return {number} the columns the grid shows now */
function columns() {
	try {
		return typeof window !== 'undefined' && window.innerWidth < 600 ? 2 : 3
	} catch (e) {
		return 3
	}
}

/** @param {number} i the tile to focus */
function focusTile(i) {
	focused.value = i
	gridEl.value?.querySelectorAll?.('[data-knorke-insert]')?.[i]?.focus?.()
}

/**
 * @param {KeyboardEvent} e keydown on tile i
 * @param {number} i its index
 */
function onKey(e, i) {
	if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(e.key)) {
		e.preventDefault()
		focusTile(galleryMove(i, e.key, columns()))
	}
}

onMounted(async () => {
	await nextTick()
	focusTile(focused.value)
})
</script>

<style scoped>
.knorke-gallery__grid {
	display: grid;
	grid-template-columns: repeat(3, minmax(0, 1fr));
	gap: 8px;
	padding: 4px 0 12px;
}

@media (max-width: 600px) {
	.knorke-gallery__grid {
		grid-template-columns: repeat(2, minmax(0, 1fr));
	}
}

.knorke-gallery__tile {
	display: flex !important;
	flex-direction: column !important;
	align-items: flex-start !important;
	gap: 4px !important;
	min-height: 44px !important;
	margin: 0 !important;
	padding: 8px !important;
	border: 2px solid transparent !important;
	border-radius: 12px !important;
	background: var(--color-main-background) !important;
	color: var(--color-main-text) !important;
	text-align: left !important;
	cursor: pointer;
	font: inherit !important;
}

.knorke-gallery__tile:hover {
	background: var(--color-primary-element-light) !important;
}

.knorke-gallery__tile:focus-visible {
	border-color: var(--color-primary-element) !important;
	outline: 2px solid var(--color-main-text) !important;
	outline-offset: 1px;
}

.knorke-gallery__preview {
	width: 100%;
	height: auto;
	max-width: 176px;
}

.knorke-gallery__name {
	font-size: 14px;
	font-weight: bold;
	overflow-wrap: anywhere;
}

.knorke-gallery__desc {
	font-size: 12px;
	color: var(--color-text-maxcontrast);
	overflow-wrap: anywhere;
}
</style>
