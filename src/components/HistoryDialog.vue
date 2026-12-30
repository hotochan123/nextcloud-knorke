<!--
  - SPDX-FileCopyrightText: 2026 hotochan123
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->
<template>
	<NcDialog :name="t('knorke', 'History')"
		size="normal"
		class="knorke-dialog"
		data-knorke-dialog="history"
		@update:open="(o) => !o && $emit('close')">
		<form class="knorke-history__save" @submit.prevent="save">
			<label class="knorke-history__label" for="knorke-history-name">{{ t('knorke', 'Save the board as it is now') }}</label>
			<div class="knorke-history__row">
				<input id="knorke-history-name"
					ref="nameEl"
					v-model="name"
					class="knorke-history__name"
					type="text"
					:maxlength="STATE_NAME_MAX"
					:placeholder="t('knorke', 'Name, e.g. after workshop')"
					:disabled="full || busy"
					data-knorke-field="history-name"
					@keydown.esc.stop="$emit('close')">
				<NcButton type="submit"
					variant="primary"
					:disabled="!canSave"
					data-knorke-action="history-save">
					{{ t('knorke', 'Save state') }}
				</NcButton>
			</div>
			<p v-if="full" class="knorke-history__hint" data-knorke-hint="history-full">
				{{ t('knorke', 'A board keeps at most {n} named states. Delete one to save another.', { n: NAMED_MAX }) }}
			</p>
		</form>
		<p v-if="loading" class="knorke-history__hint">
			{{ t('knorke', 'Loading …') }}
		</p>
		<div v-else-if="failed" class="knorke-history__failed" role="alert" data-knorke-error="history-load">
			<p>{{ t('knorke', 'The history could not be loaded.') }}</p>
			<NcButton data-knorke-action="history-retry" @click="load">
				{{ t('knorke', 'Try again') }}
			</NcButton>
		</div>
		<p v-else-if="states.length === 0" class="knorke-history__hint" data-knorke-hint="history-empty">
			{{ t('knorke', 'No saved states yet. While the board changes, Knorke saves one every hour.') }}
		</p>
		<ul v-if="states.length > 0" class="knorke-history__list" data-knorke-list="history">
			<li v-for="s in states"
				:key="s.id"
				class="knorke-history__item"
				:data-knorke-state="s.id">
				<span class="knorke-history__sketch" aria-hidden="true">
					<TemplateSketch v-if="s.rects.length > 0" :rects="s.rects" />
				</span>
				<span class="knorke-history__text">
					<strong>{{ s.name ?? t('knorke', 'Automatic') }}</strong>
					<span>{{ longTime(s.at) }}</span>
				</span>
				<span class="knorke-history__actions">
					<NcButton :disabled="busy" data-knorke-action="history-open" @click="$emit('open', s)">
						{{ t('knorke', 'Open') }}
					</NcButton>
					<NcButton :disabled="busy" data-knorke-action="history-restore" @click="$emit('restore', s)">
						{{ t('knorke', 'Restore as copy') }}
					</NcButton>
					<NcButton v-if="s.kind === 'named'"
						variant="error"
						:disabled="busy"
						:aria-label="t('knorke', 'Delete state {name}', { name: s.name ?? '' })"
						data-knorke-action="history-delete"
						@click="remove(s)">
						{{ t('knorke', 'Delete') }}
					</NcButton>
				</span>
			</li>
		</ul>
	</NcDialog>
</template>

<script setup>
/*
 * Board history (factory job 287, lazy part `moderate`): the saved states of
 * the board for its owner and facilitators, newest first, each with its
 * sketch, its time (local) and its name or "Automatic". The form on top
 * saves a named state (off while the name is empty or NAMED_MAX named
 * states exist); "Open" emits open(state), "Restore as copy" restore(state)
 * – the board view does both; "Delete" (named states only) asks first.
 * Esc in the name field closes too (Nextcloud's dialog hotkey ignores
 * text fields). A failed load says so in the dialog
 * ([data-knorke-error=history-load]) with "Try again"; states loaded before
 * stay (job 774).
 */
import { computed, nextTick, onMounted, ref } from 'vue'
import NcButton from '@nextcloud/vue/components/NcButton'
import NcDialog from '@nextcloud/vue/components/NcDialog'
import TemplateSketch from './TemplateSketch.vue'
import { sketchRects } from './sketch.js'
import { deleteHistoryState, historyStates, saveHistoryState } from '../api/history.js'
import { NAMED_MAX, STATE_NAME_MAX, longTime } from '../board/history.js'
import { HttpError, isUnanswered } from '../sync/http.js'
import { t } from '../util/l10n.js'
import { showError } from '../util/toast.js'

const props = defineProps({
	boardId: { type: Number, required: true },
	/** asks before deleting ({name, confirmLabel}) → Promise<boolean> */
	confirm: { type: Function, default: null },
	/** the board view is busy restoring */
	restoring: { type: Boolean, default: false },
	/** the calls (tests) */
	api: { type: Object, default: () => ({ historyStates, saveHistoryState, deleteHistoryState }) },
})

defineEmits(['open', 'restore', 'close'])

const states = ref([])
const loading = ref(true)
/** (job 774) the last load failed: said in the dialog, never "No saved states yet" */
const failed = ref(false)
const working = ref(false)
const name = ref('')
const nameEl = ref(null)
const busy = computed(() => working.value || props.restoring)
const full = computed(() => states.value.filter((s) => s.kind === 'named').length >= NAMED_MAX)
const canSave = computed(() => !busy.value && !full.value && name.value.trim() !== '')

async function load() {
	loading.value = states.value.length === 0
	try {
		states.value = (await props.api.historyStates(props.boardId)).map((s) => ({ ...s, rects: sketchRects(s.sketch) }))
		failed.value = false
	} catch (e) {
		failed.value = true
	} finally {
		loading.value = false
	}
}

async function save() {
	if (!canSave.value) {
		return
	}
	working.value = true
	const wanted = name.value.trim()
	const before = loading.value || failed.value ? null : new Set(states.value.map((s) => s.id))
	try {
		await props.api.saveHistoryState(props.boardId, wanted)
		name.value = ''
		await load()
	} catch (e) {
		if (isUnanswered(e)) {
			// (job 774) the state may be saved all the same: the list tells
			await load()
			if (failed.value || before === null) {
				showError(t('knorke', 'No answer from the server. Check the list before you try again.'), { hook: 'history-failed' })
				return
			}
			if (states.value.some((s) => s.kind === 'named' && s.name === wanted && !before.has(s.id))) {
				name.value = ''
				return
			}
		}
		showError(e?.code === 'history_full'
			? t('knorke', 'A board keeps at most {n} named states. Delete one to save another.', { n: NAMED_MAX })
			: t('knorke', 'The state could not be saved.'), { hook: 'history-failed' })
	} finally {
		working.value = false
		// the button was off while saving: the focus goes back into the dialog (Esc, Tab)
		await nextTick()
		nameEl.value?.focus()
	}
}

async function remove(s) {
	if (props.confirm && !(await props.confirm({ name: t('knorke', 'Delete the state "{name}"?', { name: s.name ?? '' }), confirmLabel: t('knorke', 'Delete') }))) {
		return
	}
	working.value = true
	try {
		await props.api.deleteHistoryState(props.boardId, s.id).catch((e) => {
			// deleted in another tab: what was wanted
			if (!(e instanceof HttpError && e.status === 404)) {
				throw e
			}
		})
		await load()
	} catch (e) {
		showError(t('knorke', 'The state could not be deleted.'), { hook: 'history-failed' })
	} finally {
		working.value = false
	}
}

onMounted(load)
</script>

<style scoped>
.knorke-history__save {
	margin: 0 0 12px;
}

.knorke-history__row {
	display: flex;
	gap: 8px;
	align-items: center;
	flex-wrap: wrap;
}

.knorke-history__name {
	flex: 1 1 200px;
	min-height: 44px;
	margin: 0;
}

.knorke-history__hint {
	color: var(--color-text-maxcontrast);
	margin: 8px 0;
}

.knorke-history__failed {
	margin: 8px 0;
	color: var(--knorke-error-text);
}

.knorke-history__failed p {
	margin: 0 0 8px;
}

.knorke-history__list {
	list-style: none;
	margin: 0;
	padding: 0;
	max-height: 50vh;
	overflow-y: auto;
}

.knorke-history__item {
	display: flex;
	gap: 12px;
	align-items: center;
	flex-wrap: wrap;
	padding: 8px 0;
	border-top: 1px solid var(--color-border);
}

.knorke-history__sketch {
	flex: 0 0 96px;
	width: 96px;
	height: 60px;
	background: var(--knorke-board-bg, var(--color-background-dark));
	border-radius: var(--border-radius);
	overflow: hidden;
}

.knorke-history__text {
	display: flex;
	flex-direction: column;
	flex: 1 1 140px;
	min-width: 0;
	overflow-wrap: anywhere;
}

.knorke-history__actions {
	display: flex;
	gap: 6px;
	flex-wrap: wrap;
}

.knorke-history__row :deep(button),
.knorke-history__actions :deep(button) {
	min-height: 44px;
}
</style>
