/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Factory job 217: the parts most visitors never use (src/util/parts.js
 * PARTS), each one lazy chunk js/<area>-*.chunk.mjs. vite.config.js puts a
 * root and every module only the area imports into it; build/check-bundle.mjs
 * checks that the roots sit in that chunk and in no file a page loads at once.
 * Paths relative to the app root.
 */
export const LAZY_AREAS = Object.freeze({
	vector: Object.freeze(['src/scene/vectorContext.js', 'src/scene/layoutCheck.js', 'src/scene/exportSvg.js', 'src/scene/exportPdf.js', 'src/components/PdfExportDialog.vue', 'src/components/ExportCutDialog.vue', 'src/components/ExportTextsChoice.vue']),
	bpmn: Object.freeze(['src/board/bpmnFile.js', 'src/util/xmlRead.js']),
	csv: Object.freeze(['src/board/csvFile.js']),
	shapelib: Object.freeze(['src/board/shapeImport.js', 'src/components/ShapeLibDialog.vue']),
	admin: Object.freeze(['src/admin/AdminSettings.vue', 'src/admin/ShapeLibAdmin.vue', 'src/admin/TemplateAdmin.vue']),
	share: Object.freeze(['src/components/ShareDialog.vue', 'src/components/SharePeople.vue', 'src/components/ShareLinks.vue', 'src/components/LinkSettings.vue', 'src/components/PresentLinkDialog.vue', 'src/components/QrCode.vue', 'src/components/qr.js']),
	shortcuts: Object.freeze(['src/components/ShortcutsDialog.vue', 'src/components/shortcutList.js']),
	search: Object.freeze(['src/components/SearchPanel.vue', 'src/board/search.js']),
	outline: Object.freeze(['src/components/OutlineView.vue', 'src/board/outline.js']),
	// factory job 275: the moderators' dialogs (private writing, voting, timer)
	moderate: Object.freeze(['src/components/PrivateWritingDialog.vue', 'src/components/VoteSetupDialog.vue', 'src/components/TimerDialog.vue', 'src/components/HistoryDialog.vue', 'src/board/history.js', 'src/api/history.js']),
	// factory job 360: "Check diagram" (also the preview of "Change with AI" uses its rules)
	check: Object.freeze(['src/board/diagramCheck.js', 'src/components/CheckPanel.vue']),
	// factory job 361: process text ⇔ diagram and its window
	ptext: Object.freeze(['src/board/processText.js', 'src/board/filesSave.js', 'src/components/ProcessTextDialog.vue']),
	// (job 361: with the two previews the process text window shares)
	ai: Object.freeze(['src/components/AiDiagramDialog.vue', 'src/components/aiPreview.js', 'src/board/aiFlow.js', 'src/board/aiChange.js', 'src/components/AiChangeDialog.vue', 'src/components/FlowPreview.vue', 'src/components/ChangePreview.vue']),
	// factory job 532: the gallery "Insert" with its previews and the start card
	insert: Object.freeze(['src/components/InsertGallery.vue', 'src/components/insertGallery.js', 'src/components/StartCard.vue']),
	// factory job 534: the views of a project plan and a chronology
	timeview: Object.freeze(['src/components/TimeView.vue', 'src/model/timeViews.js']),
})
