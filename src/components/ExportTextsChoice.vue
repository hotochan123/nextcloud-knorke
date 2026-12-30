<!--
  - SPDX-FileCopyrightText: 2026 hotochan123
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->
<template>
	<fieldset class="knorke-pdfexport__group knorke-exportcut__group" @keydown.esc.stop.prevent="$emit('close')">
		<legend>{{ t('knorke', 'Cut texts') }}</legend>
		<p class="knorke-exportcut__count" data-knorke-export-cut-count>
			{{ n('knorke', '%n item shows its text cut with “…”.', '%n items show their text cut with “…”.', count) }}
		</p>
		<label v-for="o in OPTIONS"
			:key="o.key"
			class="knorke-pdfexport__option"
			:data-knorke-export-texts="o.key">
			<input :checked="modelValue === o.key"
				type="radio"
				:name="name"
				:value="o.key"
				@change="$emit('update:modelValue', o.key)">
			<span>{{ o.label() }}</span>
		</label>
	</fieldset>
</template>

<script setup>
/*
 * (Factory job 635) The choice for cut texts of an export (ExportCutDialog,
 * PdfExportDialog): the count of items that show a text cut
 * ([data-knorke-export-cut-count]) and one radio per choice, a whole row each
 * ([data-knorke-export-texts=seen|uncut]: "As seen", "Uncut"). Esc on a radio
 * emits close (NcModal ignores Esc inside inputs, as in the PDF dialog).
 */
import { EXPORT_TEXTS } from '../scene/exportUncut.js'
import { n, t } from '../util/l10n.js'

const LABELS = {
	seen: () => t('knorke', 'As seen'),
	uncut: () => t('knorke', 'Uncut'),
}
const OPTIONS = EXPORT_TEXTS.map((key) => ({ key, label: LABELS[key] }))

let seq = 0

defineProps({
	/** 'seen' or 'uncut' */
	modelValue: { type: String, default: 'seen' },
	/** how many items show a text cut */
	count: { type: Number, default: 0 },
})

defineEmits(['update:modelValue', 'close'])

const name = 'knorke-export-texts-' + (++seq)
</script>
