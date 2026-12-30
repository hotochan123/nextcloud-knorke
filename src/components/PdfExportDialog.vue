<!--
  - SPDX-FileCopyrightText: 2026 hotochan123
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->
<template>
	<NcDialog :name="t('knorke', 'Save as PDF')"
		size="small"
		is-form
		class="knorke-dialog knorke-pdfexport"
		data-knorke-dialog="export-pdf"
		@update:open="(o) => !o && $emit('close')"
		@submit="$emit('save', choice, cut > 0 ? texts : undefined)">
		<!-- NcModal ignores Esc inside inputs (useHotKey): the radios close the dialog themselves -->
		<fieldset class="knorke-pdfexport__group" @keydown.esc.stop.prevent="$emit('close')">
			<legend>{{ t('knorke', 'Page size') }}</legend>
			<label v-for="o in OPTIONS"
				:key="o.key"
				class="knorke-pdfexport__option"
				:data-knorke-pdf-page="o.key">
				<input v-model="choice"
					type="radio"
					:name="name"
					:value="o.key">
				<span>{{ o.label() }}</span>
			</label>
		</fieldset>
		<!-- job 635: the choice for cut texts, only when the PDF would show some -->
		<ExportTextsChoice v-if="cut > 0"
			v-model="texts"
			:count="cut"
			@close="$emit('close')" />
		<template #actions>
			<NcButton type="button"
				variant="tertiary"
				@click="$emit('close')">
				{{ t('knorke', 'Cancel') }}
			</NcButton>
			<NcButton type="submit"
				variant="primary"
				data-knorke-action="export-pdf-save">
				{{ t('knorke', 'Save') }}
			</NcButton>
		</template>
	</NcDialog>
</template>

<script setup>
/*
 * "Save as PDF…" (factory job 207): the page size of the PDF, one radio per
 * size in PDF_PAGE_KEYS order, each a whole row
 * [data-knorke-pdf-page=a4|a3|content] ("A4", "A3", "Size of the
 * content"), the one of the prop page checked. "Save"
 * ([data-knorke-action=export-pdf-save], Enter) emits save with the chosen
 * key, "Cancel", Esc (also on a radio) and the close button emit close.
 * The shell saves the file (session.exportVector, which stores the choice).
 * (Job 635) With the prop cut > 0 (items that would show their text cut)
 * the choice of ExportTextsChoice below, the prop texts checked; save then
 * emits it second ('seen' or 'uncut'), else undefined.
 */
import { ref } from 'vue'
import NcButton from '@nextcloud/vue/components/NcButton'
import NcDialog from '@nextcloud/vue/components/NcDialog'
import { PDF_PAGE_KEYS } from '../scene/exportPdf.js'
import { t } from '../util/l10n.js'
import ExportTextsChoice from './ExportTextsChoice.vue'
import { exportTextsChoice } from '../scene/exportUncut.js'

const LABELS = {
	a4: () => t('knorke', 'A4'),
	a3: () => t('knorke', 'A3'),
	content: () => t('knorke', 'Size of the content'),
}
const OPTIONS = PDF_PAGE_KEYS.map((key) => ({ key, label: LABELS[key] }))

let seq = 0

const props = defineProps({
	/** the page size checked when the dialog opens (session.pdfPage) */
	page: { type: String, default: 'content' },
	/** (job 635) how many items show a text cut (0: no choice shown) */
	cut: { type: Number, default: 0 },
	/** (job 635) the choice for cut texts checked when the dialog opens (session.exportTexts) */
	initialTexts: { type: String, default: 'seen' },
})

defineEmits(['save', 'close'])

const name = 'knorke-pdf-page-' + (++seq)
const choice = ref(PDF_PAGE_KEYS.includes(props.page) ? props.page : 'content')
const texts = ref(exportTextsChoice(props.initialTexts))
</script>
