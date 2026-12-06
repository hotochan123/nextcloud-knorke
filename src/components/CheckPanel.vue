<!--
  - SPDX-FileCopyrightText: 2026 hotochan123
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->
<template>
	<section class="knorke-check"
		:class="{ 'knorke-check--sheet': narrow }"
		role="dialog"
		:aria-label="t('knorke', 'Diagram check')"
		data-knorke-check
		data-knorke-chrome
		@keydown.esc.stop.prevent="$emit('close')">
		<header class="knorke-check__head">
			<button type="button"
				class="knorke-check__title"
				:aria-expanded="folded ? 'false' : 'true'"
				data-knorke-action="check-fold"
				@click="folded = !folded">
				<strong>{{ t('knorke', 'Diagram check') }}</strong>
				<span class="knorke-check__summary" aria-live="polite" data-knorke-check-summary>{{ summary }}</span>
			</button>
			<NcButton variant="tertiary"
				:aria-label="t('knorke', 'Check again')"
				:title="t('knorke', 'Check again')"
				data-knorke-action="check-again"
				@click="$emit('again', view.ids)">
				<template #icon>
					<NcIconSvgWrapper :path="icons.refresh" />
				</template>
			</NcButton>
			<NcButton variant="tertiary"
				:aria-label="t('knorke', 'Close')"
				:title="t('knorke', 'Close')"
				data-knorke-action="check-close"
				@click="$emit('close')">
				<template #icon>
					<NcIconSvgWrapper :path="icons.close" />
				</template>
			</NcButton>
		</header>
		<ul v-if="!folded && view.entries.length > 0" class="knorke-check__list" :aria-label="t('knorke', 'Findings')">
			<li v-for="e in view.entries" :key="e.key">
				<button type="button"
					class="knorke-check__entry"
					:class="'knorke-check__entry--' + e.grade"
					data-knorke-check-entry
					:data-knorke-check-grade="e.grade"
					:data-knorke-check-rule="e.rule"
					@click="pick(e)">
					<span class="knorke-check__dot" aria-hidden="true">{{ e.grade === 'error' ? '!' : 'i' }}</span>
					<span class="knorke-check__text">
						<span class="hidden-visually">{{ e.grade === 'error' ? t('knorke', 'Error:') : t('knorke', 'Hint:') }}</span>
						{{ e.text }}
						<span class="knorke-check__names">{{ e.names.join(', ') }}</span>
					</span>
				</button>
			</li>
		</ul>
		<p v-if="!folded" class="knorke-check__note">
			{{ t('knorke', 'Only the form is checked, not whether the content is right. Only you see this check.') }}
		</p>
	</section>
</template>

<script setup>
/*
 * "Check diagram" (factory job 360), a lazy part (util/parts.js checkPanel,
 * with board/diagramCheck.js): the list of a check, on the right like the
 * comments, a sheet at the bottom on phones (narrow). view = the session's
 * ui.onCheck (diagramCheck.js checkView): a summary, one entry per finding
 * (its rule's text and the names of its shapes, as text, never markup),
 * errors before hints. A click, Enter or tap on an entry emits jump(id) of
 * its first shape; on phones the list folds after a jump so the shape stays
 * visible (the title opens it again). "Check again" emits again(ids), × and
 * Esc close.
 */
import { computed, ref } from 'vue'
import NcButton from '@nextcloud/vue/components/NcButton'
import NcIconSvgWrapper from '@nextcloud/vue/components/NcIconSvgWrapper'
import { icons } from './icons.js'
import { n, t } from '../util/l10n.js'

const props = defineProps({
	view: { type: Object, required: true },
	narrow: { type: Boolean, default: false },
})

const emit = defineEmits(['jump', 'again', 'close'])

const folded = ref(false)

const summary = computed(() => {
	const { errors, hints } = props.view
	if (errors === 0 && hints === 0) {
		return t('knorke', 'No problems found')
	}
	return [errors > 0 ? n('knorke', '%n error', '%n errors', errors) : '', hints > 0 ? n('knorke', '%n hint', '%n hints', hints) : '']
		.filter((s) => s !== '').join(', ')
})

/** @param {object} e entry */
function pick(e) {
	emit('jump', e.ids[0])
	if (props.narrow) {
		folded.value = true
	}
}
</script>
