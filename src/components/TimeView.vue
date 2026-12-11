<!--
  - SPDX-FileCopyrightText: 2026 hotochan123
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->
<template>
	<section ref="root"
		class="knorke-timeview"
		:class="{ 'knorke-timeview--narrow': narrow }"
		:style="top !== null ? { paddingTop: `calc(${top}px + var(--knorke-gap))` } : null"
		tabindex="-1"
		:aria-label="heading"
		:data-knorke-timeview="shown"
		:data-knorke-timeview-id="id"
		@keydown="onKey">
		<div class="knorke-timeview__page" :class="{ 'knorke-timeview__page--wide': shown === 'lanes' }">
			<div class="knorke-timeview__head">
				<h2 class="knorke-timeview__title">
					{{ heading }}
				</h2>
				<div class="knorke-timeview__switch" role="group" :aria-label="t('knorke', 'View')">
					<button v-for="v in switches"
						:key="v"
						type="button"
						class="knorke-timeview__seg"
						:class="{ 'knorke-timeview__seg--on': v === shown }"
						:aria-pressed="v === shown ? 'true' : 'false'"
						:data-knorke-timeview-switch="v"
						@click="pick(v)">
						{{ viewLabel(v) }}
					</button>
				</div>
				<NcButton variant="tertiary"
					:aria-label="t('knorke', 'Close')"
					:title="t('knorke', 'Close')"
					data-knorke-timeview-close
					@click="$emit('close')">
					<template #icon>
						<NcIconSvgWrapper :path="icons.close" />
					</template>
				</NcButton>
			</div>
			<p v-if="read" class="knorke-timeview__meta">
				<span class="knorke-timeview__chip" data-knorke-timeview-readonly>
					<NcIconSvgWrapper :path="icons.eye" :size="20" />
					{{ t('knorke', 'View only') }}
				</span>
				<span>{{ summary }}</span>
			</p>

			<!-- Z2: the plan as a table -->
			<template v-if="shown === 'table' && plan">
				<p v-if="plan.groups.every((g) => g.entries.length === 0)" class="knorke-timeview__empty" data-knorke-timeview-empty>
					{{ t('knorke', 'No bars yet.') }}
				</p>
				<p v-if="hint" class="knorke-timeview__hint" role="alert" data-knorke-timeview-hint>
					{{ hint }}
				</p>
				<table class="knorke-timeview__table" data-knorke-timeview-table>
					<thead>
						<tr>
							<th v-for="f in FIELDS" :key="f">
								{{ fieldLabel(f) }}
							</th>
						</tr>
					</thead>
					<tbody v-for="g in plan.groups" :key="g.key">
						<tr class="knorke-timeview__group" :data-knorke-timeview-group="g.key">
							<th colspan="4" scope="rowgroup">
								<span class="knorke-timeview__dot" :style="{ background: g.strong }" />
								{{ g.title }}
							</th>
						</tr>
						<tr v-for="e in g.entries" :key="e.id" :data-knorke-timeview-entry="e.id">
							<td v-for="f in FIELDS" :key="f" :data-label="fieldLabel(f)">
								<template v-if="mayEdit(e) && fieldOf(e, f) !== null">
									<input :key="e.id + f"
										type="text"
										:inputmode="f === 'duration' ? 'numeric' : 'text'"
										class="knorke-timeview__input"
										:class="{ 'knorke-timeview__input--short': f === 'duration' }"
										:maxlength="f === 'name' ? 1000 : 40"
										:value="drafts.get(e.id + f) ?? shownValue(e, f)"
										:aria-label="fieldLabel(f) + ': ' + (e.name || shownValue(e, 'start'))"
										:data-knorke-timeview-cell="f"
										@input="(ev) => typed(e, f, ev)"
										@keydown.enter.prevent="(ev) => enter(e, f, ev)"
										@change="(ev) => commit(e, f, ev.target, false)">
									<span v-if="f === 'duration'" class="knorke-timeview__unit">{{ planUnitPlural(plan.unit) }}</span>
								</template>
								<span v-else :data-knorke-timeview-text="f">{{ textValue(e, f) }}</span>
							</td>
						</tr>
					</tbody>
				</table>
			</template>

			<!-- C2: one lane per category -->
			<div v-else-if="shown === 'lanes' && read"
				class="knorke-timeview__lanes"
				data-knorke-timeview-lanes>
				<div class="knorke-timeview__lanebox" :style="{ width: lanes.width + 'px', height: lanes.height + 'px' }">
					<svg :width="lanes.width" :height="lanes.height" aria-hidden="true" class="knorke-timeview__svg">
						<g v-for="b in lanes.bands" :key="'b' + b.id">
							<rect :x="b.x" :y="LANE_TOP - 4" :width="b.w" :height="lanes.lanes.length * LANE_H + 8" :fill="b.light" fill-opacity="0.55" />
							<text :x="b.x + 8" :y="LANE_TOP - 14" class="knorke-timeview__svgname" :fill="b.strong">{{ b.name }}</text>
						</g>
						<g v-for="k in lanes.ticks" :key="'t' + k.x">
							<rect :x="k.x - 0.5" :y="LANE_TOP - 4" width="1" :height="lanes.lanes.length * LANE_H + 8" class="knorke-timeview__svgtick" />
							<text :x="k.x" :y="LANE_TOP + lanes.lanes.length * LANE_H + 26" text-anchor="middle" :class="k.major ? 'knorke-timeview__svgmajor' : 'knorke-timeview__svgminor'">{{ k.label }}</text>
						</g>
						<g v-for="l in lanes.lanes" :key="'l' + l.key">
							<circle cx="22" :cy="l.y" r="6" :fill="l.strong" />
							<text x="36" :y="l.y + 5" class="knorke-timeview__svglane">{{ l.name }}</text>
							<rect :x="LANE_HEAD" :y="l.y - 1.5" :width="lanes.width - LANE_HEAD" height="3" :fill="l.strong" />
						</g>
						<g v-for="b in lanes.brackets" :key="'k' + b.id">
							<rect :x="b.x" :y="b.y" :width="b.w" height="2" :fill="b.strong" />
							<rect :x="b.x" :y="b.y - 6" width="2" height="8" :fill="b.strong" />
							<rect :x="b.x + b.w - 2" :y="b.y - 6" width="2" height="8" :fill="b.strong" />
							<text :x="b.x + b.w / 2" :y="b.y - 10" text-anchor="middle" class="knorke-timeview__svgname" :fill="b.strong">{{ b.text }}</text>
						</g>
						<g v-for="p in lanes.events" :key="'s' + p.id">
							<line :x1="p.x" :y1="p.y" :x2="p.x" :y2="p.below ? p.ty + 4 : p.ty + 30" :stroke="evOf(p.id).strong" stroke-width="1.5" />
						</g>
					</svg>
					<button v-for="p in lanes.events"
						:key="p.id"
						type="button"
						class="knorke-timeview__laneev"
						:style="{ left: (p.x - p.r - 3) + 'px', top: (p.y - p.r - 3) + 'px' }"
						:data-knorke-timeview-event="p.id"
						@click="(ev) => openSheet(p.id, ev)">
						<span class="knorke-timeview__ring"
							:style="{ width: (2 * p.r) + 'px', height: (2 * p.r) + 'px', borderColor: evOf(p.id).strong }" />
						<span class="knorke-timeview__lanetext" :style="{ top: (p.ty - (p.y - p.r - 3)) + 'px', left: (p.tx - (p.x - p.r - 3)) + 'px' }">
							<img v-if="evOf(p.id).img" :src="evOf(p.id).img" alt="" class="knorke-timeview__lanepic" :style="{ width: (p.picW - 8) + 'px' }">
							<span>
								<b class="knorke-timeview__evtitle" data-knorke-timeview-title>{{ evOf(p.id).title }}</b>
								<span class="knorke-timeview__evdate">{{ evOf(p.id).label }}</span>
							</span>
						</span>
					</button>
				</div>
			</div>

			<!-- C3: top to bottom -->
			<template v-else-if="shown === 'vertical' && read">
				<p v-if="read.events.length === 0 && read.periods.length === 0" class="knorke-timeview__empty" data-knorke-timeview-empty>
					{{ t('knorke', 'No events yet.') }}
				</p>
				<ol class="knorke-timeview__vert" data-knorke-timeview-vertical>
					<li v-for="(r, i) in rows"
						:key="i"
						class="knorke-timeview__row"
						:class="['knorke-timeview__row--' + r.t, {
							'knorke-timeview__row--compact': r.compact,
							'knorke-timeview__row--lens': r.lens !== null,
							'knorke-timeview__row--lensfirst': r.lensFirst,
							'knorke-timeview__row--lenslast': r.lensLast,
							'knorke-timeview__row--bandstart': r.compact && r.first,
						}]"
						:style="rowStyle(r, i)"
						:data-knorke-timeview-lens="r.lens !== null ? r.lens : null">
						<span class="knorke-timeview__line" :class="{ 'knorke-timeview__line--band': r.band }" :style="r.band ? { background: r.band.strong } : null" />
						<span v-if="r.t === 'event' && r.first" class="knorke-timeview__bandname" :style="{ color: r.band.strong }">{{ r.band.name }}</span>
						<span v-if="r.t === 'gap'" class="knorke-timeview__gap" data-knorke-timeview-gap>{{ gapText(r.n) }}</span>
						<span v-else-if="r.t === 'period'" class="knorke-timeview__period" :style="{ color: r.p.strong }" data-knorke-timeview-period>
							{{ r.p.name === '' ? r.p.range : r.p.name + ' · ' + r.p.range }}
						</span>
						<template v-else>
							<span v-if="r.lens === null" class="knorke-timeview__year">{{ r.ev.year }}</span>
							<span v-else-if="r.month" class="knorke-timeview__year knorke-timeview__year--month" data-knorke-timeview-month>{{ r.month }}</span>
							<span v-if="r.lensLabel" class="knorke-timeview__lensname" data-knorke-timeview-lensname>{{ t('knorke', 'Magnifier · months') }}</span>
							<span class="knorke-timeview__ring knorke-timeview__ring--vert"
								:class="{ 'knorke-timeview__ring--big': r.ev.kind === 'big', 'knorke-timeview__ring--compact': r.compact }"
								:style="{ borderColor: r.ev.strong }" />
							<!-- (job 554) on the phone an event of a dense spot is a row: title and date -->
							<button v-if="r.compact"
								type="button"
								class="knorke-timeview__card knorke-timeview__card--compact"
								:data-knorke-timeview-event="r.ev.id"
								data-knorke-timeview-compact
								@click="(ev) => openSheet(r.ev.id, ev)">
								<b class="knorke-timeview__evtitle" data-knorke-timeview-title>{{ r.ev.title }}</b>
								<span class="knorke-timeview__evdate">{{ r.ev.label }}</span>
							</button>
							<button v-else
								type="button"
								class="knorke-timeview__card"
								:class="'knorke-timeview__card--' + r.ev.kind"
								:style="r.ev.kind === 'big' ? { '--knorke-ev-light': r.ev.light, '--knorke-ev-strong': r.ev.strong, '--knorke-ev-ink': bigCardInk(r.ev.light) } : r.ev.kind !== 'point' ? { borderColor: r.ev.strong + '38' } : null"
								:data-knorke-timeview-event="r.ev.id"
								@click="(ev) => openSheet(r.ev.id, ev)">
								<img v-if="r.ev.img" :src="r.ev.img" alt="" class="knorke-timeview__pic">
								<span v-if="r.ev.kind !== 'point'" class="knorke-timeview__evline">
									<NcIconSvgWrapper v-if="iconPath(r.ev.icon)" :path="iconPath(r.ev.icon)" :size="20" :style="{ color: r.ev.strong }" />
									<span class="knorke-timeview__evdate">{{ r.ev.label }}</span>
								</span>
								<b class="knorke-timeview__evtitle" data-knorke-timeview-title>{{ r.ev.kind === 'big' ? r.ev.head : r.ev.title }}</b>
								<span v-if="r.ev.kind === 'point'" class="knorke-timeview__evdate">{{ r.ev.label }}</span>
								<span v-if="r.ev.kind === 'big' && r.ev.text" class="knorke-timeview__evtext">{{ r.ev.text }}</span>
							</button>
						</template>
					</li>
				</ol>
			</template>
		</div>

		<!-- A8: the sheet of one event -->
		<div v-if="sheetEv"
			class="knorke-timeview__backdrop"
			data-knorke-timeview-backdrop
			@click.self="closeSheet">
			<div ref="sheetEl"
				class="knorke-timeview__sheet"
				role="dialog"
				aria-modal="true"
				:aria-label="sheetEv.head || sheetEv.label"
				:data-knorke-timeview-sheet="sheetEv.id">
				<span class="knorke-timeview__grip" aria-hidden="true" />
				<NcButton class="knorke-timeview__sheetclose"
					variant="tertiary"
					:aria-label="t('knorke', 'Close')"
					:title="t('knorke', 'Close')"
					data-knorke-timeview-sheet-close
					@click="closeSheet">
					<template #icon>
						<NcIconSvgWrapper :path="icons.close" />
					</template>
				</NcButton>
				<img v-if="sheetEv.img" :src="sheetEv.img" alt="" class="knorke-timeview__sheetpic" data-knorke-timeview-sheet-pic>
				<p v-if="sheetEv.img && sheetEv.src" class="knorke-timeview__src" data-knorke-timeview-sheet-src>
					{{ sheetEv.src }}
				</p>
				<p class="knorke-timeview__sheetmeta">
					<NcIconSvgWrapper v-if="iconPath(sheetEv.icon)" :path="iconPath(sheetEv.icon)" :size="20" :style="{ color: sheetEv.strong }" />
					{{ sheetEv.cat ? sheetEv.cat.name + ' · ' + sheetEv.label : sheetEv.label }}
				</p>
				<h3 class="knorke-timeview__sheettitle" data-knorke-timeview-sheet-title>
					{{ sheetEv.head }}
				</h3>
				<p v-if="sheetEv.text" class="knorke-timeview__sheettext" data-knorke-timeview-sheet-text>
					{{ sheetEv.text }}
				</p>
				<p v-if="!sheetEv.img && sheetEv.src" class="knorke-timeview__src" data-knorke-timeview-sheet-src>
					{{ sheetEv.src }}
				</p>
				<a v-if="sheetEv.link"
					:href="sheetEv.link"
					target="_blank"
					rel="noopener noreferrer"
					class="knorke-timeview__link"
					data-knorke-timeview-sheet-link>
					<NcIconSvgWrapper :path="icons.link" :size="16" />
					{{ t('knorke', 'Open source') }}
				</a>
			</div>
		</div>
	</section>
</template>

<script setup>
/*
 * The views of a project plan and a chronology (factory job 534, design
 * round 6 Z2, C2, C3, A8), a lazy part (util/parts.js timeView). Like the
 * outline (job 274) it covers the board, which stays mounted (inert); only
 * this tab's choice, nothing is stored or sent by looking.
 *
 * - table: the plan's bars and milestones by row (model/timeViews.js
 *   planTableRows); name, start, end and duration are typed when the plan
 *   may be edited here (source().editable, neither the plan nor the item
 *   locked); a value goes to the session (setField, rename) on Enter or
 *   when the field is left, only when it changed; Enter moves to the same
 *   column one line down
 * - lanes (C2) and vertical (C3): view only; a click, tap or Enter on an
 *   event opens its sheet (picture, source, category and date, title,
 *   text, "Open source" for a link); Esc, its close button or a tap beside
 *   it closes it and the focus goes back to the event
 * - below NARROW_PX (F8) a chronology shows only "Vertical" and "Line";
 *   (job 554, round 6b step 11) there an event of a dense spot is a compact
 *   row (title and date, 48 high), picture cards and key events stay cards,
 *   and a magnifier of a "lens" line is a grey strip with the months left
 *   of the line, named "Magnifier · months"
 *
 * Every text is plain text ({{ }}), never HTML; a link only through
 * sourceLink (http, https). Every key stays here (stopPropagation), Esc
 * closes the sheet, then the view.
 *
 * Props: source(id) → {model, title, editable} | null, id, view ('table',
 * 'lanes', 'vertical'), rev, setField(id, field, text), rename(id, text).
 * Events: close, view(v).
 */
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import NcButton from '@nextcloud/vue/components/NcButton'
import NcIconSvgWrapper from '@nextcloud/vue/components/NcIconSvgWrapper'
import { icons } from './icons.js'
import { planFieldLabel, planFieldNotice, planUnitPlural } from './labels.js'
import { localToday } from '../model/chrono.js'
import { NARROW_PX } from '../model/chronoEdit.js'
import { PHOSPHOR, PHOSPHOR_SCALE } from '../model/phosphor.js'
import { scalePath } from '../model/svgPath.js'
import { checkPlanField } from '../model/planFields.js'
import { inputDay } from '../model/timeFormat.js'
import { LANE_H, LANE_HEAD, LANE_TOP, bigCardInk, chronoRead, lanesLayout, planTableRows, verticalLayout } from '../model/timeViews.js'
import { language, n, t } from '../util/l10n.js'

/** Longest wait (ms) between a change of the board and the view. */
const RECOUNT_MS = 60
const FIELDS = Object.freeze(['name', 'start', 'end', 'duration'])

const props = defineProps({
	source: { type: Function, required: true },
	id: { type: String, required: true },
	view: { type: String, default: 'table' },
	rev: { type: Number, default: 0 },
	setField: { type: Function, default: () => false },
	rename: { type: Function, default: () => false },
	/** the bottom edge of the top bar and the notices, board px (null: the CSS default) */
	top: { type: Number, default: null },
})
const emit = defineEmits(['close', 'view'])

const root = ref(null)
const sheetEl = ref(null)
const src = shallowRef(null)
const plan = shallowRef(null)
const read = shallowRef(null)
const width = ref(globalThis.window?.innerWidth ?? 1024)
const sheetId = ref(null)
let sheetFrom = null
/** Typed and not yet taken text per field (entry id + field): a redraw for a change elsewhere keeps it. */
const drafts = new Map()
/** Drafts sent to the session: the next count shows the stored value instead. */
const taken = new Set()
/** The visible note of the last invalid value (also for touch, where a title never shows). */
const hint = ref('')
let timer = null

const narrow = computed(() => width.value < NARROW_PX)
const shown = computed(() => (plan.value !== null ? 'table' : narrow.value ? 'vertical' : props.view === 'lanes' ? 'lanes' : 'vertical'))
const switches = computed(() => (plan.value !== null ? ['plan', 'table'] : narrow.value ? ['vertical', 'line'] : ['line', 'lanes', 'vertical']))
const heading = computed(() => {
	const s = src.value?.title?.trim() ?? ''
	return s !== '' ? s : plan.value !== null ? t('knorke', 'Project plan') : t('knorke', 'Chronology')
})
const lanes = computed(() => (read.value && shown.value === 'lanes' ? lanesLayout(read.value, { today: localToday(), noCat: t('knorke', 'No category') }) : null))
const rows = computed(() => (read.value && shown.value === 'vertical' ? verticalLayout(read.value, { compact: narrow.value }) : []))
const evById = computed(() => new Map((read.value?.events ?? []).map((e) => [e.id, e])))
const sheetEv = computed(() => (sheetId.value !== null ? evById.value.get(sheetId.value) ?? null : null))
const summary = computed(() => {
	const evs = read.value?.events ?? []
	const count = n('knorke', '%n event', '%n events', evs.length)
	if (evs.length === 0) return count
	const a = evs[0].label
	const b = evs[evs.length - 1].label
	return count + ' · ' + (a === b ? a : a + ' – ' + b)
})

/** Reads the plan or chronology again; gone: the view closes. */
function recount() {
	clearTimeout(timer)
	timer = null
	for (const k of taken) drafts.delete(k)
	taken.clear()
	const s = props.source?.(props.id) ?? null
	src.value = s
	plan.value = s ? planTableRows(s.model, props.id) : null
	read.value = s && plan.value === null ? chronoRead(s.model, props.id, { today: localToday() }) : null
	if (plan.value === null && read.value === null) {
		emit('close')
		return
	}
	if (sheetId.value !== null && !evById.value.has(sheetId.value)) sheetId.value = null
}

function later() {
	if (timer === null) timer = setTimeout(recount, RECOUNT_MS)
}

/**
 * C3: a row's room above it; (job 554) the grey strip of a magnifier starts 8 above its first event.
 *
 * @param {object} r a row of verticalLayout
 * @param {number} i its index
 * @return {object} its style
 */
function rowStyle(r, i) {
	const pad = r.t === 'gap' ? r.space : r.t === 'event' ? r.space + (i > 0 && !r.tight ? 20 : 0) : 12
	return r.lensFirst ? { paddingTop: pad + 'px', '--knorke-lens-top': Math.max(0, pad - 8) + 'px' } : { paddingTop: pad + 'px' }
}

/** @param {string} v a switch: plan or line back to the board, else that view */
function pick(v) {
	if (v === 'plan' || v === 'line') emit('close')
	else emit('view', v)
}

/** @param {string} v a view @return {string} its label */
function viewLabel(v) {
	switch (v) {
	case 'plan': return t('knorke', 'Plan')
	case 'table': return t('knorke', 'Table')
	case 'line': return t('knorke', 'Line')
	case 'lanes': return t('knorke', 'Lanes')
	default: return t('knorke', 'Vertical')
	}
}

/** @param {string} f a field @return {string} its column */
function fieldLabel(f) {
	return f === 'name' ? t('knorke', 'Task') : planFieldLabel(f)
}

/** @param {object} e an entry @return {boolean} its fields may be typed */
function mayEdit(e) {
	return src.value?.editable === true && !e.locked
}

/** @param {object} e an entry @param {string} f a field @return {string|number|null} its value; null: no field (a milestone's end, duration) */
function fieldOf(e, f) {
	if (f === 'name') return e.name
	if (f === 'start') return e.start
	if (e.kind === 'ms') return null
	return f === 'end' ? e.end : e.units
}

/** @return {string} the value an input shows */
function shownValue(e, f) {
	const v = fieldOf(e, f)
	if (f === 'start' || f === 'end') return inputDay(v ?? '', language())
	return v === null ? '' : String(v)
}

/** @return {string} the value a cell shows as text */
function textValue(e, f) {
	if (e.kind === 'ms' && f === 'end') return '–'
	if (e.kind === 'ms' && f === 'duration') return t('knorke', 'Milestone')
	if (f === 'duration') return shownValue(e, f) + ' ' + planUnitPlural(plan.value?.unit)
	return shownValue(e, f)
}

/**
 * Input: the text is a draft until it is taken; the field is no longer marked invalid.
 *
 * @param {object} e the entry
 * @param {string} f the field
 * @param {Event} ev input
 */
function typed(e, f, ev) {
	drafts.set(e.id + f, ev.target.value)
	taken.delete(e.id + f)
	ev.target.removeAttribute('aria-invalid')
	hint.value = ''
}

/**
 * A typed value: checked like the context bar's (a date, a whole number from
 * 1); an invalid one marks the field and sends nothing. A refused value
 * (outside the plan's dates, the session says so) gives way to the shown one.
 *
 * @param {object} e the entry
 * @param {string} f the field
 * @param {HTMLInputElement} el the input
 * @param {boolean} keep keep the typed text when it is invalid (Enter), else show the stored value again
 * @return {boolean} valid (sent or unchanged)
 */
function commit(e, f, el, keep) {
	const v = el.value.trim()
	const was = shownValue(e, f)
	const key = e.id + f
	if (v === was.trim()) {
		drafts.delete(key)
		return true
	}
	const ok = f === 'name' || checkPlanField(f, v).ok
	if (!ok) {
		const note = planFieldNotice(f)
		el.setAttribute('aria-invalid', 'true')
		el.setAttribute('title', note)
		hint.value = note
		if (!keep) {
			drafts.delete(key)
			el.value = was
		}
		return false
	}
	hint.value = ''
	const sent = f === 'name' ? props.rename(e.id, el.value) : props.setField(e.id, e.kind === 'ms' && f === 'start' ? 'date' : f, v)
	if (sent) {
		// shown until the next count brings the stored value
		taken.add(key)
	} else {
		drafts.delete(key)
		el.value = was
	}
	return true
}

/** Enter: the value, then the same column one line down. */
function enter(e, f, ev) {
	const el = ev.target
	if (!commit(e, f, el, true)) return
	const all = [...(root.value?.querySelectorAll?.(`[data-knorke-timeview-cell="${f}"]`) ?? [])]
	const next = all[all.indexOf(el) + 1]
	// the last line keeps its field (and so Esc and Tab work on)
	const target = next ?? el
	target.focus?.()
	target.select?.()
}

/** @param {string} id an event @return {object} what chronoRead says of it */
function evOf(id) {
	return evById.value.get(id) ?? {}
}

/** @param {string|null} name a symbol of an event @return {string|null} its path on the 24 grid */
function iconPath(name) {
	const d = typeof name === 'string' ? PHOSPHOR[name] : undefined
	return typeof d === 'string' ? scalePath(d, PHOSPHOR_SCALE) : null
}

/** @param {number} k years @return {string} "n years later" */
function gapText(k) {
	return n('knorke', '%n year later', '%n years later', k)
}

/** Opens the sheet of an event; the focus goes into it. */
function openSheet(id, ev) {
	sheetFrom = ev?.currentTarget ?? null
	sheetId.value = id
	nextTick(() => sheetEl.value?.querySelector?.('button')?.focus?.())
}

/** Closes the sheet; the focus goes back to its event. */
function closeSheet() {
	sheetId.value = null
	const back = sheetFrom
	sheetFrom = null
	nextTick(() => (back?.isConnected ? back.focus() : root.value?.focus?.({ preventScroll: true })))
}

/** @param {KeyboardEvent} e keydown inside the view */
function onKey(e) {
	if (e.key === 'Escape' && !e.isComposing) {
		e.preventDefault()
		if (sheetId.value !== null) closeSheet()
		else emit('close')
	}
	e.stopPropagation()
}

function onResize() {
	width.value = globalThis.window?.innerWidth ?? width.value
}

function focus() {
	root.value?.focus?.({ preventScroll: true })
}

watch(() => props.rev, later)
watch(() => props.id, () => {
	sheetId.value = null
	recount()
})
recount()
onMounted(() => {
	globalThis.window?.addEventListener?.('resize', onResize)
	nextTick(focus)
})
onBeforeUnmount(() => {
	globalThis.window?.removeEventListener?.('resize', onResize)
	clearTimeout(timer)
	timer = null
})
defineExpose({ focus, recount })
</script>

<style scoped>
.knorke-timeview {
	position: absolute;
	inset: 0;
	z-index: 29;
	box-sizing: border-box;
	padding: calc(var(--knorke-gap) * 2 + var(--knorke-bar-h)) var(--knorke-gap) var(--knorke-gap);
	overflow-x: hidden;
	overflow-y: auto;
	color: var(--color-main-text);
	background: var(--color-main-background, #fff);
	outline: none;
	font-family: Arial, sans-serif;
	--default-clickable-area: var(--knorke-btn);
}

.knorke-timeview__page {
	box-sizing: border-box;
	max-width: 760px;
	margin: 0 auto;
	padding: 8px 16px 48px;
}

.knorke-timeview__page--wide {
	max-width: none;
}

.knorke-timeview--narrow .knorke-timeview__page {
	padding-inline: 0;
}

.knorke-timeview__head {
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	gap: 8px;
	margin-bottom: 8px;
}

.knorke-timeview__title {
	flex: 1 1 200px;
	min-width: 0;
	margin: 0;
	font-size: 20px;
	font-weight: 700;
	overflow-wrap: anywhere;
}

.knorke-timeview__switch {
	display: flex;
	padding: 3px;
	border-radius: 22px;
	background: var(--color-background-dark, #ededeb);
}

.knorke-timeview__seg {
	min-width: 72px;
	min-height: 38px;
	margin: 0 !important;
	padding: 0 14px !important;
	border: none !important;
	border-radius: 19px !important;
	background: transparent !important;
	color: var(--color-main-text) !important;
	font-size: 14px;
	cursor: pointer;
}

.knorke-timeview__seg--on {
	background: var(--color-primary-element) !important;
	color: var(--color-primary-element-text) !important;
	font-weight: 700;
}

.knorke-timeview__seg:focus-visible {
	outline: 2px solid var(--color-primary-element);
	outline-offset: 2px;
}

.knorke-timeview__meta {
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	gap: 12px;
	margin: 0 0 16px;
	color: var(--color-text-maxcontrast);
	font-size: 12px;
}

.knorke-timeview__chip {
	display: inline-flex;
	align-items: center;
	gap: 4px;
	padding: 2px 10px 2px 8px;
	border-radius: 11px;
	background: var(--color-background-dark, #ededeb);
	color: var(--color-main-text, #191b1d);
}

.knorke-timeview__empty {
	color: var(--color-text-maxcontrast);
}

/* Z2 */
.knorke-timeview__table {
	width: 100%;
	border-collapse: collapse;
	font-size: 13px;
}

.knorke-timeview__table th,
.knorke-timeview__table td {
	padding: 4px 8px;
	border-bottom: 1px solid var(--color-border, #e0e0dd);
	text-align: start;
	vertical-align: middle;
}

.knorke-timeview__table thead th {
	color: var(--color-text-maxcontrast);
	font-size: 12px;
	font-weight: 700;
}

.knorke-timeview__group th {
	padding-top: 12px;
	font-size: 14px;
	font-weight: 700;
	overflow-wrap: anywhere;
}

.knorke-timeview__dot {
	display: inline-block;
	width: 10px;
	height: 10px;
	margin-inline-end: 6px;
	border-radius: 50%;
}

.knorke-timeview__input {
	box-sizing: border-box;
	width: 100%;
	min-width: 0;
	min-height: 32px;
	margin: 0;
	font-size: 13px;
}

.knorke-timeview__input--short {
	width: 5em;
}

.knorke-timeview__input[aria-invalid='true'] {
	border-color: var(--color-error-text, #8a0000) !important;
	box-shadow: 0 0 0 1px var(--color-error-text, #8a0000) !important;
}

.knorke-timeview__unit {
	margin-inline-start: 6px;
	color: var(--color-text-maxcontrast);
}

@media (pointer: coarse) {
	.knorke-timeview__input {
		min-height: 44px;
	}
}

.knorke-timeview--narrow .knorke-timeview__table thead {
	display: none;
}

.knorke-timeview--narrow .knorke-timeview__table tr {
	display: flex;
	flex-wrap: wrap;
	padding: 6px 0;
	border-bottom: 1px solid var(--color-border, #e0e0dd);
}

.knorke-timeview--narrow .knorke-timeview__table th,
.knorke-timeview--narrow .knorke-timeview__table td {
	display: block;
	box-sizing: border-box;
	border-bottom: none;
}

.knorke-timeview--narrow .knorke-timeview__group th {
	width: 100%;
}

.knorke-timeview--narrow .knorke-timeview__table td {
	flex: 1 1 30%;
	min-width: 0;
	padding: 2px 4px;
}

.knorke-timeview--narrow .knorke-timeview__table td:first-child {
	flex-basis: 100%;
	font-weight: 700;
}

/* C2 */
.knorke-timeview__lanes {
	overflow-x: auto;
}

.knorke-timeview__lanebox {
	position: relative;
}

.knorke-timeview__svg {
	position: absolute;
	inset: 0;
}

.knorke-timeview__svglane {
	font: 700 15px Arial, sans-serif;
	fill: var(--color-main-text, #191b1d);
}

.knorke-timeview__svgname {
	font: 700 13px Arial, sans-serif;
}

.knorke-timeview__svgmajor {
	font: 700 13px Arial, sans-serif;
	fill: var(--color-main-text, #191b1d);
}

.knorke-timeview__svgminor {
	font: 12px Arial, sans-serif;
	fill: var(--color-text-maxcontrast, #5c5f63);
}

.knorke-timeview__laneev {
	position: absolute;
	display: block;
	min-width: 44px;
	min-height: 44px;
	margin: 0 !important;
	padding: 0 !important;
	border: none !important;
	background: transparent !important;
	text-align: start;
	cursor: pointer;
}

.knorke-timeview__lanetext {
	position: absolute;
	display: flex;
	gap: 8px;
	align-items: flex-start;
	white-space: nowrap;
	color: var(--color-main-text, #191b1d);
}

.knorke-timeview__lanetext > span {
	display: flex;
	flex-direction: column;
}

.knorke-timeview__lanepic {
	height: 48px;
	object-fit: cover;
	border-radius: 4px;
}

.knorke-timeview__ring {
	display: block;
	box-sizing: border-box;
	margin-inline-start: 3px;
	border: 3px solid var(--color-border-maxcontrast, #6f6f6d);
	border-radius: 50%;
	background: var(--color-main-background, #fff);
}

/* a lane event: the ring at the button corner, its centre on the lane (a button centres its content, so place it) */
.knorke-timeview__laneev > .knorke-timeview__ring {
	position: absolute;
	top: 3px;
	left: 3px;
	margin: 0;
}

/* C3 */
.knorke-timeview__vert {
	margin: 0;
	padding: 0;
	list-style: none;
}

.knorke-timeview__row {
	position: relative;
	box-sizing: border-box;
	min-height: 24px;
	padding-inline: 108px 16px;
}

.knorke-timeview__line {
	position: absolute;
	top: 0;
	bottom: 0;
	left: 82px;
	width: 4px;
	background: var(--color-main-text, #3d4044);
}

.knorke-timeview__row:first-child .knorke-timeview__line {
	top: 18px;
}

.knorke-timeview__row:last-child .knorke-timeview__line {
	bottom: auto;
	height: 18px;
}

.knorke-timeview__row:first-child:last-child .knorke-timeview__line {
	display: none;
}

.knorke-timeview__line--band {
	left: 79px;
	width: 10px;
	border-radius: 5px;
}

.knorke-timeview__bandname {
	position: absolute;
	left: 4px;
	width: 70px;
	margin-top: 40px;
	font-size: 12px;
	font-weight: 700;
	text-align: end;
	overflow-wrap: anywhere;
}

.knorke-timeview__gap,
.knorke-timeview__period {
	display: block;
	margin-top: -20px;
	padding-bottom: 4px;
	color: var(--color-text-maxcontrast, #5c5f63);
	font-size: 12px;
}

.knorke-timeview__row--gap {
	min-height: 0;
}

.knorke-timeview__gap {
	position: relative;
	top: -2px;
	margin-top: 0;
}

.knorke-timeview__period {
	margin-top: 0;
	font-weight: 700;
	overflow-wrap: anywhere;
}

.knorke-timeview__year {
	position: absolute;
	left: 0;
	width: 54px;
	margin-top: 8px;
	font-size: 15px;
	font-weight: 700;
	text-align: end;
	overflow-wrap: anywhere;
}

.knorke-timeview__ring--vert {
	position: absolute;
	left: 77px;
	width: 14px;
	height: 14px;
	margin: 11px 0 0;
}

.knorke-timeview__ring--compact {
	left: 78px;
	width: 12px;
	height: 12px;
	margin-top: 12px;
}

.knorke-timeview__ring--big {
	left: 75px;
	width: 18px;
	height: 18px;
	margin-top: 9px;
}

.knorke-timeview__card {
	display: flex !important;
	flex-direction: column;
	gap: 4px;
	box-sizing: border-box;
	width: 100%;
	min-height: 44px;
	margin: 0 !important;
	padding: 10px 12px !important;
	border: 1px solid var(--color-border, #e0e0dd) !important;
	border-radius: 8px !important;
	background: var(--color-main-background, #fff) !important;
	color: var(--color-main-text, #191b1d) !important;
	text-align: start;
	box-shadow: 0 1px 2px rgba(0, 0, 0, 0.1), 0 5px 14px rgba(0, 0, 0, 0.09);
	cursor: pointer;
	overflow: hidden;
}

/* (job 554) a compact row of a dense spot on the phone: 48 high, title 15 bold, date 13 */
.knorke-timeview__card.knorke-timeview__card--compact {
	gap: 2px;
	height: 48px;
	min-height: 48px;
	padding: 6px 0 !important;
	border: none !important;
	background: transparent !important;
	box-shadow: none;
}

.knorke-timeview__card--compact .knorke-timeview__evtitle {
	/* the server's button style would make it regular */
	font-weight: 700 !important;
	overflow: hidden;
	white-space: nowrap;
	text-overflow: ellipsis;
	line-height: 19px;
}

.knorke-timeview__card--compact .knorke-timeview__evdate {
	font-size: 13px;
	line-height: 16px;
}

/* (job 554) a magnifier on the phone: a grey strip over the whole width, the line runs through it; the strip lies
   behind the row's content (its own stacking context), else it would take the taps on the row's button */
.knorke-timeview__row--lens {
	isolation: isolate;
}

.knorke-timeview__row--lens::before {
	content: '';
	position: absolute;
	z-index: -1;
	top: 0;
	right: 0;
	bottom: 0;
	left: 0;
	/* #e0e0dd at 55 % on white (design), the theme's own grey in the dark */
	background: var(--color-background-dark, rgba(224, 224, 221, 0.55));
}

.knorke-timeview__row--lensfirst::before {
	top: var(--knorke-lens-top, 0);
}

.knorke-timeview__row--lenslast {
	padding-bottom: 8px;
}

/* (job 554, rounds 2 and 3) a period starting at a compact row: its name in one line under the row's date, inside its
   own row (room below it), so neither the next row nor its strip covers it */
.knorke-timeview__row--bandstart {
	padding-bottom: 18px;
}

.knorke-timeview__row--bandstart .knorke-timeview__bandname {
	/* in the content column under the date, the whole width right of the line */
	right: 16px;
	left: 108px;
	width: auto;
	margin-top: 46px;
	text-align: start;
	overflow: hidden;
	white-space: nowrap;
	text-overflow: ellipsis;
	overflow-wrap: normal;
}

.knorke-timeview__year--month {
	left: 18px;
	width: 36px;
	font-size: 13px;
	color: var(--color-text-maxcontrast, #5c5f63);
}

.knorke-timeview__lensname {
	position: absolute;
	bottom: 8px;
	left: 2px;
	color: var(--color-text-maxcontrast, #5c5f63);
	font-size: 12px;
	font-weight: 700;
	line-height: 14px;
	white-space: nowrap;
	writing-mode: vertical-rl;
	transform: rotate(180deg);
}

.knorke-timeview__card--point {
	padding: 6px 0 !important;
	border: none !important;
	background: transparent !important;
	box-shadow: none;
}

.knorke-timeview__card:focus-visible,
.knorke-timeview__laneev:focus-visible {
	outline: 2px solid var(--color-primary-element);
	outline-offset: 2px;
}

.knorke-timeview__pic {
	display: block;
	width: calc(100% + 24px);
	max-width: none;
	height: auto;
	margin: -10px -12px 4px;
}

.knorke-timeview__evline {
	display: flex;
	align-items: center;
	gap: 6px;
}

.knorke-timeview__evtitle {
	font-size: 15px;
	font-weight: 700;
	overflow-wrap: anywhere;
}

/* a big card keeps its pastel category colour in both themes, its text dark on it (white on "Black"); the colours come as
   variables, an inline background would lose against the card's own background !important (job 555) */
.knorke-timeview__card.knorke-timeview__card--big {
	border-color: var(--knorke-ev-strong, #6f6f6d) !important;
	background: var(--knorke-ev-light, #e0e0dd) !important;
}

.knorke-timeview__card.knorke-timeview__card--big,
.knorke-timeview__card--big * {
	color: var(--knorke-ev-ink, #191b1d) !important;
}

.knorke-timeview__svgtick {
	fill: var(--color-border-maxcontrast, #6f6f6d);
	fill-opacity: 0.35;
}

.knorke-timeview__hint {
	margin: 0 0 8px;
	color: var(--color-error-text, #8a0000);
	font-size: 13px;
}

.knorke-timeview__card--big .knorke-timeview__evtitle {
	font-size: 22px;
}

.knorke-timeview__evdate {
	color: var(--color-text-maxcontrast, #5c5f63);
	font-size: 12px;
}

.knorke-timeview__evtext {
	display: -webkit-box;
	-webkit-line-clamp: 2;
	-webkit-box-orient: vertical;
	overflow: hidden;
	font-size: 13px;
}

/* A8: the sheet */
.knorke-timeview__backdrop {
	position: fixed;
	inset: 0;
	z-index: 40;
	background: rgba(25, 27, 29, 0.35);
}

.knorke-timeview__sheet {
	position: absolute;
	right: 0;
	bottom: 0;
	left: 0;
	box-sizing: border-box;
	max-width: 640px;
	max-height: 90%;
	margin: 0 auto;
	padding: 24px 16px 24px;
	overflow-y: auto;
	border-radius: 16px 16px 0 0;
	background: var(--color-main-background, #fff);
	color: var(--color-main-text, #191b1d);
	box-shadow: 0 -4px 20px rgba(0, 0, 0, 0.2);
}

.knorke-timeview__grip {
	position: absolute;
	top: 8px;
	left: calc(50% - 20px);
	width: 40px;
	height: 4px;
	border-radius: 2px;
	background: var(--color-border-maxcontrast, #e0e0dd);
}

.knorke-timeview__sheetclose {
	position: absolute !important;
	top: 4px;
	right: 4px;
}

.knorke-timeview__sheetpic {
	display: block;
	width: 100%;
	height: auto;
	margin-top: 24px;
	border-radius: 8px;
}

.knorke-timeview__src {
	margin: 6px 0 0;
	color: var(--color-text-maxcontrast, #5c5f63);
	font-size: 10px;
	overflow-wrap: anywhere;
}

.knorke-timeview__sheetmeta {
	display: flex;
	align-items: center;
	gap: 6px;
	margin: 16px 0 0;
	color: var(--color-text-maxcontrast, #5c5f63);
	font-size: 13px;
}

.knorke-timeview__sheettitle {
	margin: 8px 0 0;
	font-size: 26px;
	font-weight: 700;
	overflow-wrap: anywhere;
}

.knorke-timeview__sheettext {
	margin: 8px 0 0;
	font-size: 16px;
	line-height: 1.35;
	white-space: pre-line;
	overflow-wrap: anywhere;
}

.knorke-timeview__link {
	display: inline-flex;
	align-items: center;
	gap: 6px;
	min-height: 44px;
	margin-top: 8px;
	color: var(--color-primary-element);
	font-size: 15px;
	font-weight: 700;
}
</style>
