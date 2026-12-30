<!--
  - SPDX-FileCopyrightText: 2026 hotochan123
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->
<template>
	<NcDialog :name="name"
		:message="message"
		:size="size"
		is-form
		:no-close="busy"
		class="knorke-dialog"
		@keydown.esc="onEsc"
		@update:open="onOpen"
		@submit="onSubmit">
		<slot />
		<template #actions>
			<NcButton v-if="!hideCancel"
				type="button"
				variant="tertiary"
				:disabled="busy"
				@click="$emit('cancel')">
				{{ cancelLabel || t('knorke', 'Cancel') }}
			</NcButton>
			<NcButton v-if="discardLabel"
				type="button"
				variant="tertiary"
				:disabled="busy"
				data-knorke-action="discard"
				@click="$emit('discard')">
				{{ discardLabel }}
			</NcButton>
			<NcButton type="submit"
				:variant="danger ? 'error' : 'primary'"
				:disabled="busy || confirmDisabled"
				data-knorke-action="confirm">
				{{ confirmLabel || t('knorke', 'OK') }}
			</NcButton>
		</template>
	</NcDialog>
</template>

<script setup>
/*
 * The one confirmation dialog of the shell (SPEC-M0 §6.6, §6.8). Its
 * confirming button carries [data-knorke-action=confirm]; the caller renders
 * the dialog with v-if, so only one is in the DOM at a time. Enter in a field
 * of the default slot submits (NcDialog is-form). Esc cancels wherever the
 * focus is: NcModal's own hotkey ignores it in a field (job 774).
 */
import NcButton from '@nextcloud/vue/components/NcButton'
import NcDialog from '@nextcloud/vue/components/NcDialog'

const props = defineProps({
	name: { type: String, required: true },
	message: { type: String, default: '' },
	confirmLabel: { type: String, default: '' },
	cancelLabel: { type: String, default: '' },
	danger: { type: Boolean, default: false },
	busy: { type: Boolean, default: false },
	confirmDisabled: { type: Boolean, default: false },
	hideCancel: { type: Boolean, default: false },
	/** (job 774) a second answer beside the confirming one ("Discard"): emits discard; closing stays cancel */
	discardLabel: { type: String, default: '' },
	/** (job 232) NcDialog size: "New board" with its template grid is wider */
	size: { type: String, default: 'small' },
})

const emit = defineEmits(['confirm', 'cancel', 'discard'])

/** @param {boolean} open new open state from NcDialog (close button, Esc) */
function onOpen(open) {
	if (!open && !props.busy) {
		emit('cancel')
	}
}

/** @param {KeyboardEvent} e Esc inside the dialog */
function onEsc(e) {
	if (e.isComposing) {
		return
	}
	e.preventDefault()
	e.stopPropagation()
	if (!props.busy) {
		emit('cancel')
	}
}

function onSubmit() {
	if (!props.busy && !props.confirmDisabled) {
		emit('confirm')
	}
}
</script>
