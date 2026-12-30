<!--
  - SPDX-FileCopyrightText: 2026 hotochan123
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->
<template>
	<NcDialog :name="t('knorke', 'Create with AI')"
		size="normal"
		class="knorke-dialog knorke-aidialog"
		data-knorke-dialog="ai-diagram"
		@update:open="(o) => !o && $emit('close')">
		<!-- NcModal ignores Esc inside inputs (useHotKey): the fields close the dialog themselves -->
		<div class="knorke-aidialog__body" @keydown.esc.stop.prevent="$emit('close')">
			<div class="knorke-aidialog__shapes"
				role="radiogroup"
				:aria-label="t('knorke', 'Diagram')"
				@keydown="onShapeKey">
				<button v-for="s in SHAPES"
					:key="s.id"
					type="button"
					role="radio"
					class="knorke-chip"
					:class="{ 'knorke-chip--active': shape === s.id }"
					:aria-checked="shape === s.id ? 'true' : 'false'"
					:tabindex="shape === s.id ? 0 : -1"
					:disabled="working"
					:data-knorke-ai-shape="s.id"
					@click="shape = s.id">
					{{ s.label }}
				</button>
			</div>
			<label v-if="shape === 'flowchart'" class="knorke-aidialog__lanes">
				<input v-model="lanes"
					type="checkbox"
					:disabled="working"
					data-knorke-field="ai-lanes">
				<span>{{ t('knorke', 'Lanes per role') }}</span>
			</label>
			<label class="knorke-aidialog__field">
				<span class="hidden-visually">{{ t('knorke', 'What should the diagram show?') }}</span>
				<textarea ref="promptEl"
					v-model="prompt"
					rows="3"
					:maxlength="PROMPT_MAX"
					:placeholder="t('knorke', 'What should the diagram show?')"
					:disabled="working"
					data-knorke-field="ai-prompt"
					@keydown.enter="(e) => (e.ctrlKey || e.metaKey) && (e.preventDefault(), create())" />
			</label>
			<p v-if="count >= COUNT_FROM" class="knorke-aidialog__count" aria-live="polite">
				{{ count }} / {{ PROMPT_MAX }}
			</p>
			<p v-if="working" class="knorke-aidialog__working" role="status" data-knorke-ai="diagram-working">
				<span class="knorke-aidialog__spinner" aria-hidden="true" />
				{{ t('knorke', 'AI is working …') }}
			</p>
			<p v-else-if="view && view.error" class="knorke-dialog__error" role="alert" data-knorke-ai="diagram-error">
				{{ view.error }}
			</p>
			<FlowPreview v-if="preview && !working" :preview="preview" data-knorke-ai="diagram-preview" />
			<!-- job 361: what the diagram says, beside what was asked for -->
			<section v-if="compare && preview && !working" class="knorke-ptext__compare" data-knorke-ai-compare="panel">
				<div class="knorke-ptext__cols">
					<div v-if="prompt.trim() !== ''" class="knorke-ptext__col">
						<h3 class="knorke-ptext__head">
							{{ t('knorke', 'Your description') }}
						</h3>
						<p class="knorke-ptext__prose" data-knorke-ai-compare="prose">
							{{ prompt }}
						</p>
					</div>
					<div class="knorke-ptext__col">
						<h3 class="knorke-ptext__head">
							{{ t('knorke', 'What the diagram says') }}
						</h3>
						<pre class="knorke-ptext__text" data-knorke-ai-compare="text">{{ compare.text }}</pre>
					</div>
				</div>
				<p class="knorke-ptext__summary" data-knorke-ai-compare="summary">
					{{ checkSummary }}
				</p>
				<ul v-if="compare.entries.length > 0" class="knorke-ptext__findings">
					<li v-for="e in compare.entries"
						:key="e.key"
						data-knorke-ai-compare="entry"
						:data-knorke-check-grade="e.grade">
						{{ e.text }}: {{ e.names.join(', ') }}
					</li>
				</ul>
				<p class="knorke-ptext__note">
					{{ t('knorke', 'Only the form is checked, not whether the content is right.') }}
				</p>
			</section>
		</div>
		<template #actions>
			<NcButton variant="secondary"
				data-knorke-action="ai-diagram-cancel"
				@click="$emit('close')">
				{{ t('knorke', 'Cancel') }}
			</NcButton>
			<NcButton v-if="preview && !working"
				variant="secondary"
				:disabled="!canCreate"
				data-knorke-action="ai-diagram-retry"
				@click="create">
				{{ t('knorke', 'Try again') }}
			</NcButton>
			<NcButton v-if="preview && !working"
				variant="primary"
				data-knorke-action="ai-diagram-insert"
				@click="$emit('insert')">
				{{ t('knorke', 'Insert') }}
			</NcButton>
			<NcButton v-else
				variant="primary"
				:disabled="!canCreate"
				data-knorke-action="ai-diagram-create"
				@click="create">
				{{ t('knorke', 'Create') }}
			</NcButton>
		</template>
	</NcDialog>
</template>

<script setup>
/*
 * "Create with AI" (factory job 268): a mind map, org chart or tree from a
 * prompt; (job 269) or a flowchart (its boxes as outlines, b.d, its
 * arrows with tips and labels). The choice ([data-knorke-ai-shape], a radio group: arrow keys),
 * the request ([data-knorke-field=ai-prompt], at most PROMPT_MAX
 * characters, the count from COUNT_FROM; Ctrl/⌘+Enter = Create), "AI is
 * working…" while the task runs, the message of a failed one, and the
 * preview (aiPreview.js: boxes and lines as SVG, texts as text) with
 * "Insert", "Try again" and "Cancel". Emits run(shape, prompt), insert and
 * close (Cancel, Esc, the close button); the board session does the rest
 * (sessionAi.js diagram). view = ui.onAiDiagram {working, shape, tree, error}.
 * (Job 340) The choice "Process (BPMN)"; with "Flowchart" the tick "Lanes
 * per role" ([data-knorke-field=ai-lanes], off when the window opens, from
 * view.lanes after a reload); run(shape, prompt, lanes). A preview in lanes
 * draws its pool (preview.pool) and the dashed associations (preview.dashed).
 * (Job 361) Below the preview of a flowchart or process
 * [data-knorke-ai-compare=panel]: the prompt and the process text of the
 * answer side by side (stacked on a narrow screen), the findings of "Check
 * diagram" on it, and that only the form is checked.
 */
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import NcButton from '@nextcloud/vue/components/NcButton'
import NcDialog from '@nextcloud/vue/components/NcDialog'
import { PROMPT_MAX } from '../board/sessionAi.js'
import { n, t } from '../util/l10n.js'
import { aiPreview } from './aiPreview.js'
import FlowPreview from './FlowPreview.vue'

/** The count of characters shows from here. */
const COUNT_FROM = 900

const SHAPES = [
	{ id: 'mindmap', label: t('knorke', 'Mind map') },
	{ id: 'org', label: t('knorke', 'Org chart') },
	{ id: 'tree', label: t('knorke', 'Tree') },
	{ id: 'flowchart', label: t('knorke', 'Flowchart') },
	{ id: 'process', label: t('knorke', 'Process (BPMN)') },
	{ id: 'workshop', label: t('knorke', 'Workshop') },
]

const props = defineProps({
	view: { type: Object, default: null },
})

const emit = defineEmits(['run', 'insert', 'close'])

const shape = ref(SHAPES.some((s) => s.id === props.view?.shape) ? props.view.shape : 'mindmap')
const prompt = ref('')
const lanes = ref(props.view?.lanes === true)
const promptEl = ref(null)

const working = computed(() => props.view?.working === true)
const count = computed(() => [...prompt.value].length)
const canCreate = computed(() => !working.value && prompt.value.trim() !== '' && count.value <= PROMPT_MAX)
const preview = computed(() => (props.view?.tree ? aiPreview(props.view.tree, props.view.shape) : null))
/** (Job 361) the text of a flowchart's or process's answer and its check (board/processText.js flowCompare, a part) */
const compare = ref(null)
const checkSummary = computed(() => {
	const c = compare.value
	if (!c) return ''
	if (c.errors === 0 && c.hints === 0) return t('knorke', 'No problems found')
	return [c.errors > 0 ? n('knorke', '%n error', '%n errors', c.errors) : '', c.hints > 0 ? n('knorke', '%n hint', '%n hints', c.hints) : ''].filter((x) => x !== '').join(', ')
})
watch(() => [props.view?.tree, props.view?.shape], async ([tree, s]) => {
	compare.value = null
	if (!tree || (s !== 'flowchart' && s !== 'process')) return
	// a dynamic import of the part (util/parts.js stays in main: the vendor chunk would take it)
	const m = await import('../board/processText.js').catch(() => null)
	if (m && props.view?.tree === tree) compare.value = m.flowCompare(tree, s, t('knorke', 'Other'))
}, { immediate: true })

watch(() => props.view?.shape, (s) => {
	if (SHAPES.some((x) => x.id === s)) shape.value = s
})
watch(() => props.view?.lanes, (v) => {
	if (v === true) lanes.value = true
})

onMounted(() => nextTick(() => promptEl.value?.focus?.()))

function create() {
	if (canCreate.value) emit('run', shape.value, prompt.value, shape.value === 'flowchart' && lanes.value)
}

/** Arrow keys move the choice (radio group). @param {KeyboardEvent} e */
function onShapeKey(e) {
	const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0
	if (step === 0 || working.value) return
	e.preventDefault()
	const group = e.currentTarget
	const i = SHAPES.findIndex((s) => s.id === shape.value)
	shape.value = SHAPES[(i + step + SHAPES.length) % SHAPES.length].id
	nextTick(() => group?.querySelector?.('[aria-checked="true"]')?.focus?.())
}
</script>
