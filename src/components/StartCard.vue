<!--
  - SPDX-FileCopyrightText: 2026 hotochan123
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->
<template>
	<section ref="cardEl"
		class="knorke-startcard"
		data-knorke-start-card
		data-knorke-chrome
		:data-knorke-start-kind="card.kind"
		role="dialog"
		:aria-label="title"
		:style="place"
		@keydown.esc.stop.prevent="$emit('skip')"
		@pointerdown.stop
		@wheel.stop>
		<h3 class="knorke-startcard__title">
			{{ title }}
		</h3>
		<form class="knorke-startcard__fields" @submit.prevent="done">
			<template v-if="card.kind === 'plan'">
				<label class="knorke-startcard__field knorke-startcard__field--date">
					<span class="knorke-startcard__label">{{ t('knorke', 'Starting') }}</span>
					<input ref="firstEl"
						v-model="start"
						type="text"
						data-knorke-start-field="start"
						:aria-invalid="bad === 'start' ? 'true' : 'false'"
						:title="bad === 'start' ? t('knorke', 'Not a date. Type e.g. {example}.', { example: dayText('2026-11-30') + ', 30.11.2026' }) : null">
				</label>
				<label class="knorke-startcard__field">
					<span class="knorke-startcard__label">{{ t('knorke', 'Unit') }}</span>
					<select v-model="unit" data-knorke-start-field="unit">
						<option v-for="u in TL_UNITS" :key="u" :value="u">{{ tlUnitLabel(u) }}</option>
					</select>
				</label>
				<label class="knorke-startcard__field knorke-startcard__field--length">
					<span class="knorke-startcard__label">{{ t('knorke', 'Length') }}</span>
					<span class="knorke-startcard__length">
						<input v-model="length"
							type="number"
							inputmode="numeric"
							:min="PLAN_LENGTH_MIN"
							:max="PLAN_LENGTH_MAX"
							step="1"
							data-knorke-start-field="length"
							:aria-invalid="bad === 'length' ? 'true' : 'false'"
							:title="bad === 'length' ? t('knorke', 'Type a whole number from {min} to {max}.', { min: PLAN_LENGTH_MIN, max: PLAN_LENGTH_MAX }) : null">
						<span class="knorke-startcard__unit" aria-hidden="true">{{ unitWord }}</span>
					</span>
				</label>
			</template>
			<template v-else>
				<label class="knorke-startcard__field knorke-startcard__field--date">
					<span class="knorke-startcard__label">{{ t('knorke', 'From') }}</span>
					<input ref="firstEl"
						v-model="from"
						type="text"
						data-knorke-start-field="from"
						:aria-invalid="bad === 'from' ? 'true' : 'false'"
						:title="bad === 'from' ? t('knorke', 'Not a date. Type e.g. 1989-11-09, 1492 or 44 BC.') : null">
				</label>
				<label class="knorke-startcard__field knorke-startcard__field--date">
					<span class="knorke-startcard__label">{{ t('knorke', 'To') }}</span>
					<input v-model="to"
						type="text"
						data-knorke-start-field="to"
						:aria-invalid="bad === 'to' ? 'true' : 'false'"
						:title="bad === 'to' ? t('knorke', 'Not a date. Type e.g. 1989-11-09, 1492 or 44 BC.') : null">
				</label>
				<label class="knorke-startcard__field">
					<span class="knorke-startcard__label">{{ t('knorke', 'Unit') }}</span>
					<select v-model="unit" data-knorke-start-field="unit">
						<option v-for="u in CH_START_UNITS"
							:key="u"
							:value="u"
							:disabled="u !== 'year' && bc">
							{{ tlUnitLabel(u) }}
						</option>
					</select>
				</label>
			</template>
			<div class="knorke-startcard__actions">
				<button type="button"
					class="knorke-startcard__skip"
					data-knorke-action="start-skip"
					@click="$emit('skip')">
					{{ t('knorke', 'Skip') }}
				</button>
				<button type="submit"
					class="knorke-startcard__done"
					data-knorke-action="start-done">
					{{ t('knorke', 'Finish') }}
				</button>
			</div>
		</form>
	</section>
</template>

<script setup>
/*
 * (Job 532, design round 6 step 5, I3; runde6.html#I3, src6/anlegen6.js
 * startCard) The start card of a new project plan or chronology
 * ([data-knorke-start-card]), an island in screen size over the object
 * (prop at: its box in container px, the selection box of the context bar;
 * the card is CARD_W wide, at most the view's width − 16, centred over it,
 * CARD_DY below its top, kept inside the view below prop top; job 656: in a
 * view narrower than the card with its margins at the bottom between the bars
 * of prop insets, and the new object lies above it, placeNew.placeIntent).
 * - plan: "Starting" (a date in the language's form, timeFormat.js
 *   inputDay), "Unit" (day, week, month, quarter), "Length" (whole units,
 *   PLAN_LENGTH_MIN–PLAN_LENGTH_MAX) with the unit's name;
 * - chronology: "From", "To" (chrono.js chInput; "44 BC" too), "Unit" (day,
 *   week, month, year; a From before Christ allows only year).
 * "Finish" (or Enter in a field) gives what is typed to prop apply (the
 * session checks it: model/startSetup.js); a field it refuses gets
 * aria-invalid and the hint as title, and the focus goes back there.
 * "Skip" and Esc emit skip. The focus starts in the first field.
 */
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { CH_START_UNITS, PLAN_LENGTH_MAX, PLAN_LENGTH_MIN, START_CARD_MARGIN, START_CARD_NARROW_PX, START_CARD_W } from '../model/startSetup.js'
import { chInput, parseChDate } from '../model/chrono.js'
import { TL_UNITS } from '../model/timeline.js'
import { inputDay } from '../model/timeFormat.js'
import { language, n, t } from '../util/l10n.js'
import { tlUnitLabel } from './labels.js'

/** The card's width and its distance below the object's top (screen px). */
const CARD_W = START_CARD_W
const CARD_DY = 48
const MARGIN = START_CARD_MARGIN

const props = defineProps({
	/** {id, kind: 'plan'|'chrono', values} (BoardSession.openStartCard) */
	card: { type: Object, required: true },
	/** {box: {x, y, w, h}} the object on the screen (container px), null while it moves */
	at: { type: Object, default: null },
	/** the container's size {w, h} */
	view: { type: Object, default: () => ({ w: 1024, h: 768 }) },
	/** container px the top bars cover */
	top: { type: Number, default: 0 },
	/** (job 656) container px the bars cover at the left, right and bottom edge (without the card itself) */
	insets: { type: Object, default: null },
	/** (values) → {ok} | {error}: "Finish" (BoardSession.applyStartCard); an error naming a field marks it */
	apply: { type: Function, required: true },
})

defineEmits(['skip'])

const cardEl = ref(null)
const firstEl = ref(null)
const v = props.card.values ?? {}
const dayText = (s) => inputDay(s ?? '', language())
const start = ref(dayText(v.start))
const unit = ref(v.unit ?? (props.card.kind === 'plan' ? 'week' : 'year'))
const length = ref(v.length ?? PLAN_LENGTH_MIN)
const from = ref(chInput(v.from ?? '', language()))
const to = ref(chInput(v.to ?? '', language()))
const bad = ref(null)

const title = computed(() => props.card.kind === 'plan' ? t('knorke', 'Set up project plan') : t('knorke', 'Set up chronology'))
/** The unit after the length, in the number's form ("12 weeks" → "weeks"). */
const unitWord = computed(() => {
	const k = Number.isInteger(Number(length.value)) ? Number(length.value) : 2
	const u = unit.value
	const s = u === 'week' ? n('knorke', '%n week', '%n weeks', k)
		: u === 'month' ? n('knorke', '%n month', '%n months', k)
			: u === 'quarter' ? n('knorke', '%n quarter', '%n quarters', k) : n('knorke', '%n day', '%n days', k)
	return s.replace(String(k), '').trim()
})
/** A From before Christ: only years. */
const bc = computed(() => (parseChDate(from.value) ?? '').startsWith('-'))
watch(bc, (on) => {
	if (on) unit.value = 'year'
})

const place = computed(() => {
	const W = props.view?.w ?? 1024
	const H = props.view?.h ?? 768
	const w = Math.max(200, Math.min(CARD_W, W - 2 * MARGIN))
	const b = props.at?.box ?? null
	const cx = b ? b.x + b.w / 2 : W / 2
	const x = Math.max(MARGIN, Math.min(W - w - MARGIN, cx - w / 2))
	// (job 656) a view narrower than the card: at the bottom between the bars, never on one (the new object lies above it)
	if (W < START_CARD_NARROW_PX) {
		const e = (k) => (Number.isFinite(props.insets?.[k]) && props.insets[k] > 0 ? props.insets[k] : 0)
		return { left: Math.round(e('left') + MARGIN) + 'px', bottom: Math.round(e('bottom') + MARGIN) + 'px', width: Math.round(Math.max(200, W - e('left') - e('right') - 2 * MARGIN)) + 'px' }
	}
	const y0 = b ? b.y + CARD_DY : H / 3
	const y = Math.max(props.top + MARGIN, Math.min(H - 200, y0))
	return { left: Math.round(x) + 'px', top: Math.round(y) + 'px', width: Math.round(w) + 'px' }
})

/** The fields a refusal can name. */
const FIELDS = ['start', 'length', 'from', 'to']

/**
 * "Finish": what is typed, to the session; a field it refuses is marked and gets the focus again.
 *
 * @return {Promise<object>} the session's answer
 */
async function done() {
	const r = props.apply(props.card.kind === 'plan'
		? { start: start.value, unit: unit.value, length: Number(length.value) }
		: { from: from.value, to: to.value, unit: unit.value }) ?? {}
	bad.value = FIELDS.includes(r.error) ? r.error : null
	if (bad.value !== null) {
		await nextTick()
		cardEl.value?.querySelector?.(`[data-knorke-start-field="${bad.value}"]`)?.focus?.()
	}
	return r
}

onMounted(async () => {
	await nextTick()
	firstEl.value?.focus?.()
})
</script>

<style scoped>
.knorke-startcard {
	position: absolute;
	z-index: 30;
	box-sizing: border-box;
	padding: 16px 16px 12px;
	border-radius: 12px;
	background: var(--color-main-background);
	color: var(--color-main-text);
	box-shadow: 0 2px 12px var(--color-box-shadow);
}

.knorke-startcard__title {
	margin: 0 0 12px 4px;
	font-size: 16px;
	font-weight: bold;
}

.knorke-startcard__fields {
	display: flex;
	flex-wrap: wrap;
	gap: 10px;
	align-items: flex-end;
}

.knorke-startcard__field {
	display: flex;
	flex-direction: column;
	gap: 2px;
	flex: 1 1 120px;
	min-width: 0;
}

.knorke-startcard__field--date {
	flex-basis: 150px;
}

.knorke-startcard__label {
	font-size: 12px;
	color: var(--color-text-maxcontrast);
}

.knorke-startcard__field input,
.knorke-startcard__field select {
	box-sizing: border-box;
	width: 100%;
	min-height: 44px;
	margin: 0;
	font-size: 14px;
}

.knorke-startcard__field input[aria-invalid='true'] {
	border-color: var(--color-error);
}

.knorke-startcard__length {
	display: flex;
	align-items: center;
	gap: 6px;
}

.knorke-startcard__length input {
	flex: 1 1 60px;
}

.knorke-startcard__unit {
	font-size: 14px;
	white-space: nowrap;
}

.knorke-startcard__actions {
	display: flex;
	flex: 1 0 100%;
	justify-content: flex-end;
	gap: 8px;
	margin-top: 4px;
}

.knorke-startcard__skip,
.knorke-startcard__done {
	min-height: 44px !important;
	margin: 0 !important;
	padding: 0 18px !important;
	border-radius: 22px !important;
	font-size: 14px !important;
	font-weight: bold !important;
	cursor: pointer;
}

.knorke-startcard__skip {
	border: none !important;
	background: transparent !important;
	color: var(--color-primary-element) !important;
}

.knorke-startcard__done {
	border: none !important;
	background: var(--color-primary-element) !important;
	color: var(--color-primary-element-text) !important;
}

.knorke-startcard__skip:focus-visible,
.knorke-startcard__done:focus-visible {
	outline: 2px solid var(--color-main-text) !important;
	outline-offset: 2px;
}
</style>
