<!--
  - SPDX-FileCopyrightText: 2026 hotochan123
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->
<template>
	<NcDialog :name="t('knorke', 'Change with AI')"
		size="normal"
		class="knorke-dialog knorke-aidialog"
		data-knorke-dialog="ai-change"
		@update:open="(o) => !o && $emit('close')">
		<!-- NcModal ignores Esc inside inputs (useHotKey): the fields close the dialog themselves -->
		<div class="knorke-aidialog__body" @keydown.esc.stop.prevent="$emit('close')">
			<label class="knorke-aidialog__field">
				<span class="hidden-visually">{{ t('knorke', 'What should change?') }}</span>
				<textarea ref="promptEl"
					v-model="prompt"
					rows="3"
					:maxlength="PROMPT_MAX"
					:placeholder="t('knorke', 'What should change? For example: add a review step after approval')"
					:disabled="working"
					data-knorke-field="ai-change-prompt"
					@keydown.enter="(e) => (e.ctrlKey || e.metaKey) && (e.preventDefault(), run())" />
			</label>
			<p v-if="count >= COUNT_FROM" class="knorke-aidialog__count" aria-live="polite">
				{{ count }} / {{ PROMPT_MAX }}
			</p>
			<div v-if="question && !working" class="knorke-aidialog__question" data-knorke-ai="change-question">
				<p class="knorke-aidialog__asks">
					{{ t('knorke', 'The AI asks:') }} {{ question }}
				</p>
				<label class="knorke-aidialog__field">
					<span>{{ t('knorke', 'Your answer') }}</span>
					<textarea ref="answerEl"
						v-model="answer"
						rows="2"
						:maxlength="PROMPT_MAX"
						data-knorke-field="ai-change-answer"
						@keydown.enter="(e) => (e.ctrlKey || e.metaKey) && (e.preventDefault(), run())" />
				</label>
			</div>
			<p v-if="working" class="knorke-aidialog__working" role="status" data-knorke-ai="change-working">
				<span class="knorke-aidialog__spinner" aria-hidden="true" />
				{{ t('knorke', 'AI is working …') }}
			</p>
			<p v-else-if="view && view.error" class="knorke-dialog__error" role="alert" data-knorke-ai="change-error">
				{{ view.error }}
			</p>
			<p v-if="preview && !working && understood" class="knorke-aidialog__understood" data-knorke-ai="change-understood">
				{{ understood }}
			</p>
			<ChangePreview v-if="preview && !working" :preview="preview" data-knorke-ai="change-preview" />
			<div v-if="preview && !working && warnText.length > 0" class="knorke-aidialog__warnings" role="status" data-knorke-ai="change-warnings">
				<p v-for="w in warnText" :key="w.key ?? w.type" :data-knorke-ai-warning="w.type">
					{{ w.text }}
				</p>
			</div>
			<p v-if="preview && !working && preview.removed.length > 0" class="knorke-aidialog__removed" data-knorke-ai="change-removed">
				{{ t('knorke', 'Removed:') }}
				<template v-for="(r, i) in preview.removed" :key="i">
					<span v-if="i > 0">, </span><s>{{ r }}</s>
				</template>
			</p>
		</div>
		<template #actions>
			<NcButton variant="secondary"
				data-knorke-action="ai-change-cancel"
				@click="$emit('close')">
				{{ t('knorke', 'Cancel') }}
			</NcButton>
			<NcButton v-if="done"
				:variant="view && view.conflict ? 'primary' : 'secondary'"
				:disabled="!canRun"
				data-knorke-action="ai-change-retry"
				@click="run">
				{{ t('knorke', 'Try again') }}
			</NcButton>
			<NcButton v-if="done && view && view.canApply"
				variant="primary"
				data-knorke-action="ai-change-apply"
				@click="$emit('apply')">
				{{ t('knorke', 'Apply') }}
			</NcButton>
			<NcButton v-if="!done"
				variant="primary"
				:disabled="!canRun"
				data-knorke-action="ai-change-run"
				@click="run">
				{{ t('knorke', 'Change') }}
			</NcButton>
		</template>
	</NcDialog>
</template>

<script setup>
/*
 * "Change with AI" (factory job 341): the request for the selected diagram
 * ([data-knorke-field=ai-change-prompt], at most PROMPT_MAX characters,
 * Ctrl/⌘+Enter = Change), "AI is working …" while the task runs, the
 * message of a failed one or of a conflict ("The diagram was changed
 * meanwhile.": only "Try again"), and the preview (board/aiChange.js
 * changePreview, made by the session: boxes and lines as SVG, texts as
 * text, never markup) with each part's status [data-knorke-ai-status] new,
 * changed, removed (dashed, struck through) or same, and "Apply", "Try
 * again", "Cancel"; above the removed ones (job 357) one line per kind of
 * warning [data-knorke-ai=change-warnings]: shapes whose type changes, shapes
 * left without arrows, (job 360) rules of "Check diagram" the change breaks
 * (Apply stays). Emits run(prompt) (Change, Try again), apply and close
 * (Cancel, Esc, the close button). (Job 364) A question of the AI shows
 * under the request with an answer field [data-knorke-field=ai-change-answer]
 * (Change sends both), the sentence of what it understood above the preview
 * [data-knorke-ai=change-understood]. view = ui.onAiChange {working, prompt, question, understood,
 * preview, conflict, canApply, error}.
 */
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import NcButton from '@nextcloud/vue/components/NcButton'
import NcDialog from '@nextcloud/vue/components/NcDialog'
import { PROMPT_MAX } from '../board/sessionAi.js'
import { t } from '../util/l10n.js'
import ChangePreview from './ChangePreview.vue'

/** The count of characters shows from here. */
const COUNT_FROM = 900


const props = defineProps({
	view: { type: Object, default: null },
})

const emit = defineEmits(['run', 'apply', 'close'])

const prompt = ref(props.view?.prompt ?? '')
const promptEl = ref(null)
/** (Job 364) The answer to the AI's question. */
const answer = ref('')
const answerEl = ref(null)

const working = computed(() => props.view?.working === true)
const count = computed(() => [...prompt.value].length)
const question = computed(() => (typeof props.view?.question === 'string' && props.view.question !== '' ? props.view.question : null))
const understood = computed(() => props.view?.understood || '')
const canRun = computed(() => !working.value && prompt.value.trim() !== '' && count.value <= PROMPT_MAX
	&& (question.value === null || (answer.value.trim() !== '' && [...answer.value].length <= PROMPT_MAX)))
const preview = computed(() => props.view?.preview ?? null)
const done = computed(() => !working.value && (!!preview.value || props.view?.conflict === true))

/** (Job 357) The preview's warnings as one line per type, names joined. */
const warnText = computed(() => {
	const ws = preview.value?.warnings ?? []
	const names = (type) => ws.filter((w) => w.type === type).map((w) => w.label).join(', ')
	return [
		{ type: 'kind', text: names('kind') && t('knorke', 'Type changed: {names}', { names: names('kind') }) },
		{ type: 'alone', text: names('alone') && t('knorke', 'No arrows left: {names}', { names: names('alone') }) },
		// job 360: one line per rule of "Check diagram" the change breaks
		...[...new Set(ws.filter((w) => w.type === 'check').map((w) => w.rule))].map((rule) => {
			const of = ws.filter((w) => w.type === 'check' && w.rule === rule)
			return { type: 'check', key: 'check:' + rule, text: of[0].text + ': ' + of.map((w) => w.label).join(', ') }
		}),
	].filter((w) => w.text)
})

watch(() => props.view?.prompt, (p) => {
	if (typeof p === 'string' && p !== '' && prompt.value === '') prompt.value = p
})

// (job 364) a new question: an empty answer field with the focus
watch(question, (q) => {
	answer.value = ''
	if (q !== null) nextTick(() => answerEl.value?.focus?.())
})

onMounted(() => nextTick(() => promptEl.value?.focus?.()))

function run() {
	if (canRun.value) emit('run', prompt.value, question.value !== null ? answer.value : undefined)
}
</script>
