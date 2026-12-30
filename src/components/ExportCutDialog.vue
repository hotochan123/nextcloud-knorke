<!--
  - SPDX-FileCopyrightText: 2026 hotochan123
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->
<template>
	<NcDialog :name="format === 'svg' ? t('knorke', 'Save as SVG') : t('knorke', 'Save as PNG')"
		size="small"
		is-form
		class="knorke-dialog knorke-pdfexport knorke-exportcut"
		data-knorke-dialog="export-cut"
		@update:open="(o) => !o && $emit('close')"
		@submit="$emit('save', choice)">
		<ExportTextsChoice v-model="choice" :count="count" @close="$emit('close')" />
		<template #actions>
			<NcButton type="button"
				variant="tertiary"
				@click="$emit('close')">
				{{ t('knorke', 'Cancel') }}
			</NcButton>
			<NcButton type="submit"
				variant="primary"
				data-knorke-action="export-cut-save">
				{{ t('knorke', 'Save') }}
			</NcButton>
		</template>
	</NcDialog>
</template>

<script setup>
/*
 * (Factory job 635) "Save as PNG" / "Save as SVG" when the export would show
 * texts cut with "…": how many items do (ExportTextsChoice) and the choice
 * "As seen" / "Uncut", the prop texts checked. "Save"
 * ([data-knorke-action=export-cut-save], Enter) emits save with 'seen' or
 * 'uncut'; "Cancel", Esc (also on a radio) and the close button emit close.
 * The shell saves the file (session.exportPng / exportVector with {texts},
 * which stores the choice).
 */
import { ref } from 'vue'
import NcButton from '@nextcloud/vue/components/NcButton'
import NcDialog from '@nextcloud/vue/components/NcDialog'
import ExportTextsChoice from './ExportTextsChoice.vue'
import { exportTextsChoice } from '../scene/exportUncut.js'
import { t } from '../util/l10n.js'

const props = defineProps({
	/** 'png' or 'svg' */
	format: { type: String, default: 'png' },
	/** how many items show a text cut */
	count: { type: Number, default: 0 },
	/** the choice checked when the dialog opens (session.exportTexts) */
	texts: { type: String, default: 'seen' },
})

defineEmits(['save', 'close'])

const choice = ref(exportTextsChoice(props.texts))
</script>
