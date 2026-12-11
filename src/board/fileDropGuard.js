/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/**
 * (Factory job 623) A file dragged from the desktop never leaves the board.
 * Wherever nobody takes it (the scene takes it on a chronology's line and
 * on the picture field of its selected event), the browser would open the
 * file in the tab or in a new one. The guard listens on the document in the
 * bubble phase, after everyone else:
 *
 * - dragover with files that nobody allowed: allowed with the drop effect
 *   "copy", so the browser sends the drop to the page;
 * - drop with files that nobody took: cancelled, with a hint.
 *
 * Not the effect "none": with it Chrome sends no drop to the page and opens
 * the file itself (seen on Windows with 0.6.0 plus job 623).
 *
 * A file input keeps its own handling.
 */

/**
 * @param {Event} e a drag event
 * @return {boolean} it carries files
 */
function hasFiles(e) {
	return Array.from(e?.dataTransfer?.types ?? []).includes('Files')
}

/**
 * @param {EventTarget|null} el the target
 * @return {boolean} a file input (the browser's own drop target)
 */
function isFileInput(el) {
	return String(el?.tagName ?? '').toLowerCase() === 'input' && String(el.type ?? '').toLowerCase() === 'file'
}

/**
 * @param {Document} doc the board's document
 * @param {{hint: () => void}} o hint: a file was let go where nothing takes it
 * @return {() => void} detaches the guard
 */
export function attachFileDropGuard(doc, o) {
	const onOver = (e) => {
		if (!hasFiles(e) || e.defaultPrevented || isFileInput(e.target)) return
		e.preventDefault()
		try {
			e.dataTransfer.dropEffect = 'copy'
		} catch (err) {
			// read-only in some browsers
		}
	}
	const onDrop = (e) => {
		if (!hasFiles(e) || e.defaultPrevented || isFileInput(e.target)) return
		e.preventDefault()
		o.hint()
	}
	doc.addEventListener('dragover', onOver)
	doc.addEventListener('drop', onDrop)
	return () => {
		doc.removeEventListener('dragover', onOver)
		doc.removeEventListener('drop', onDrop)
	}
}
