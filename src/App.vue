<!--
  - SPDX-FileCopyrightText: 2026 hotochan123
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->
<template>
	<NcContent app-name="knorke" class="knorke-app" :data-knorke-features="features">
		<template v-if="route.name === 'list'">
			<NcAppNavigation :aria-label="t('knorke', 'Knorke navigation')">
				<template #list>
					<NcAppNavigationNew :text="t('knorke', 'New board')"
						data-knorke-action="new-board"
						@click="openCreate">
						<template #icon>
							<NcIconSvgWrapper :path="icons.plus" />
						</template>
					</NcAppNavigationNew>
					<NcAppNavigationItem v-for="f in filters"
						:key="f.id"
						:name="f.name"
						:active="filter === f.id"
						:aria-current="filter === f.id ? 'page' : null"
						:data-knorke-filter="f.id"
						@click="(e) => pickFilter(e, f.id)">
						<template #icon>
							<NcIconSvgWrapper :path="f.icon" />
						</template>
					</NcAppNavigationItem>
				</template>
			</NcAppNavigation>
			<NcAppContent>
				<BoardList :boards="boards"
					:loading="loading"
					:error="listError"
					:signed-out="signedOut"
					:filter="filter"
					:favorite-busy="favoriteBusy"
					@open="(id) => push({ name: 'board', id })"
					@retry="retryList"
					@rename="openRename"
					@delete="openDelete"
					@favorite="toggleFavorite" />
			</NcAppContent>
		</template>
		<NcAppContent v-else-if="route.name === 'board'" class="knorke-app__board">
			<BoardView :key="'board-' + route.id + (shownState ? '-state-' + shownState.id : '')"
				mode="user"
				:board-id="route.id"
				:debug="state.debug === true"
				:limits="state.limits || {}"
				:privacy="state.privacy || null"
				:legal="state.legal || null"
				:known-source="listSourceOf(boards, route.id)"
				:history-state="shownState"
				@history-view="(s) => { historyState = s ? { ...s, board: route.id } : null }"
				@open-board="(id) => push({ name: 'board', id })"
				@back="push({ name: 'list' })" />
		</NcAppContent>
		<NcAppContent v-else class="knorke-app__join">
			<NcEmptyContent v-if="joinState === 'revoked'"
				data-knorke-banner="revoked"
				:name="t('knorke', 'This link was revoked')"
				:description="t('knorke', 'Ask the owner of the board for the new link.')" />
			<NcEmptyContent v-else-if="joinState === 'disabled'"
				data-knorke-banner="links_disabled"
				:name="t('knorke', 'Link sharing is disabled')"
				:description="t('knorke', 'The administrator of this Nextcloud does not allow sharing by link, so this board cannot be opened through it.')" />
			<NcEmptyContent v-else-if="joinState === 'expired'"
				data-knorke-banner="expired"
				:name="t('knorke', 'This link has expired.')"
				:description="t('knorke', 'Ask the owner of the board for the new link.')" />
			<NcEmptyContent v-else-if="joinState === 'invalid'"
				data-knorke-banner="invalid"
				:name="t('knorke', 'This link is invalid')"
				:description="t('knorke', 'Check that you copied the whole link.')" />
			<NcEmptyContent v-else-if="joinState === 'limited'"
				:name="t('knorke', 'Too many attempts')"
				:description="t('knorke', 'Please wait a moment and try again.')" />
			<NcEmptyContent v-else-if="joinState === 'error'"
				:name="t('knorke', 'Could not join the board')"
				:description="t('knorke', 'Something went wrong. Please try again.')" />
			<NcEmptyContent v-else-if="joinState === 'confirm'"
				data-knorke-banner="join-confirm"
				:name="t('knorke', 'Join this board?')"
				:description="joinConfirmText">
				<template #action>
					<NcButton data-knorke-action="join-cancel" @click="push({ name: 'list' })">
						{{ t('knorke', 'Cancel') }}
					</NcButton>
					<NcButton variant="primary"
						data-knorke-action="join-confirm"
						:disabled="joinBusy"
						@click="join(route.token, null, true)">
						{{ t('knorke', 'Join board') }}
					</NcButton>
				</template>
			</NcEmptyContent>
			<NcEmptyContent v-else-if="joinState === 'password'"
				:name="t('knorke', 'Join board')"
				:description="t('knorke', 'Enter the password for this board.')">
				<template #action>
					<NcButton variant="primary" @click="passwordOpen = true">
						{{ t('knorke', 'Enter password') }}
					</NcButton>
				</template>
			</NcEmptyContent>
			<div v-else class="knorke-board__loading">
				<NcLoadingIcon :size="44" :name="t('knorke', 'Joining board …')" />
			</div>
		</NcAppContent>

		<LinkPasswordDialog v-if="route.name === 'join' && joinState === 'password' && passwordOpen"
			:key="passwordKey"
			:error="passwordError"
			:error-code="passwordCode"
			:busy="joinBusy"
			@submit="(pw) => join(route.token, pw)"
			@cancel="passwordOpen = false" />
		<ConfirmDialog v-if="dialog === 'create'"
			:name="t('knorke', 'New board')"
			size="large"
			:confirm-label="t('knorke', 'Create')"
			:busy="busy"
			:confirm-disabled="draft.trim() === ''"
			data-knorke-dialog="new-board"
			@confirm="create"
			@cancel="closeDialog">
			<NcTextField v-model="draft"
				:label="t('knorke', 'Title')"
				:maxlength="maxTitle"
				required
				data-knorke-field="title" />
			<fieldset v-if="newTemplatesShown" class="knorke-newboard__templates">
				<legend class="knorke-newboard__legend">
					{{ t('knorke', 'Template') }}
				</legend>
				<TemplateGrid v-model:pick="pick"
					mode="pick"
					:own="newTemplates"
					@cancel="closeDialog" />
			</fieldset>
		</ConfirmDialog>
		<ConfirmDialog v-if="dialog === 'rename'"
			:name="t('knorke', 'Rename board')"
			:confirm-label="t('knorke', 'Rename')"
			:busy="busy"
			:confirm-disabled="draft.trim() === ''"
			@confirm="rename"
			@cancel="closeDialog">
			<NcTextField v-model="draft"
				:label="t('knorke', 'Title')"
				:maxlength="maxTitle"
				required
				data-knorke-field="title" />
		</ConfirmDialog>
		<ConfirmDialog v-if="dialog === 'delete'"
			:name="t('knorke', 'Delete board?')"
			:message="t('knorke', '“{title}” and everything on it will be deleted for everyone. This cannot be undone.', { title: target ? target.title : '' })"
			:confirm-label="t('knorke', 'Delete')"
			:busy="busy"
			danger
			@confirm="remove"
			@cancel="closeDialog" />
	</NcContent>
</template>

<script setup>
/*
 * Shell of signed-in users (SPEC-M0 §6.6): board list | board | join, with a
 * mini router over the History API. The list page has the app navigation;
 * the board page uses the whole content area for the canvas.
 *
 * SPEC-M1 stage 2:
 * - Navigation filters "All", "Mine", "Shared with me"
 *   ([data-knorke-filter=all|mine|shared], the active one with
 *   aria-current="page", R13); BoardList applies them (components/share.js).
 * - Opening a link with a password (/join/{token} answering 403
 *   password_required, R13 E29): LinkPasswordDialog
 *   ([data-knorke-dialog=link-password]); a wrong password shows "Wrong
 *   password.", the lock-out (429 slow_down with reason 'password', never
 *   repeated) its text with the minutes.
 * - The root carries data-knorke-features ("voting" with FEATURES.voting,
 *   else "") for the E cases (R13).
 *
 * M2 privacy notice: the board view gets the initial state `privacy` (the
 * text and privacy policy URL in the account's language) for its badge card
 * and one-time info on boards open by link.
 *
 * Factory job 049: the board view gets the board's origin from the list this
 * tab loaded last (components/share.js listSourceOf; null after a full page
 * load), so a final 404 when opening it can say that a link access ended.
 *
 * Factory job 219: the navigation has "Favorites" second
 * ([data-knorke-filter=favorites]); a star in the list flips at once and
 * goes to the server (useFavorites, a failure flips it back with a toast);
 * entering a board (also after joining a link) tells the server it was
 * opened (route 56) for the sort "Last opened".
 *
 * Factory job 232 (redesign board list): "New board"
 * ([data-knorke-dialog=new-board]) has the title and the template grid
 * (TemplateGrid mode pick, "Blank" picked when it opens; route 28 loads
 * then for the adopted templates, the newest answer wins, right null: the
 * built-in ones only). A board created with a template gets it through
 * startWith: the board view inserts it once it has loaded the empty board.
 * (Round 2) A device that only views (util/device.js isViewOnlyDevice: no
 * mouse or pen when the dialog opens) cannot insert, so there the dialog
 * has no template grid and the board starts blank.
 */
import { computed, inject, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import { emit as emitBus } from '@nextcloud/event-bus'
import NcAppContent from '@nextcloud/vue/components/NcAppContent'
import NcAppNavigation from '@nextcloud/vue/components/NcAppNavigation'
import NcAppNavigationItem from '@nextcloud/vue/components/NcAppNavigationItem'
import NcAppNavigationNew from '@nextcloud/vue/components/NcAppNavigationNew'
import NcButton from '@nextcloud/vue/components/NcButton'
import NcContent from '@nextcloud/vue/components/NcContent'
import NcEmptyContent from '@nextcloud/vue/components/NcEmptyContent'
import NcIconSvgWrapper from '@nextcloud/vue/components/NcIconSvgWrapper'
import NcLoadingIcon from '@nextcloud/vue/components/NcLoadingIcon'
import NcTextField from '@nextcloud/vue/components/NcTextField'
import * as boardsApi from './api/boards.js'
import * as templatesApi from './api/templates.js'
import { createListSync, patchBoard, startPick, startWith, useFavorites } from './components/boardList.js'
import ConfirmDialog from './components/ConfirmDialog.vue'
import { icons } from './components/icons.js'
import { accountJoinState, joinConfirmInfo } from './components/join.js'
import LinkPasswordDialog from './components/LinkPasswordDialog.vue'
import { errorText, listSourceOf } from './components/share.js'
import TemplateGrid from './components/TemplateGrid.vue'
import { useTheme } from './components/theme.js'
import { current, onRouteChange, push, replace } from './router.js'
import { HttpError, isUnanswered } from './sync/http.js'
import { isViewOnlyDevice } from './util/device.js'
import { FEATURES } from './util/features.js'
import { t } from './util/l10n.js'
import { hardReload } from './util/reload.js'
import { showError } from './util/toast.js'
import { wellFormed } from './util/unicode.js'
import BoardList from './views/BoardList.vue'
import BoardView from './views/BoardView.vue'

const state = inject('knorke-state', {})
// job 226: the menus' container and the dark mark on <body>
useTheme()
const route = ref(current())
/** (job 287) the board history state shown read-only ({board, id, at, kind, name}); any route change ends it */
const historyState = ref(null)
const shownState = computed(() => (route.value.name === 'board' && historyState.value?.board === route.value.id ? historyState.value : null))
const boards = ref([])
const loading = ref(false)
const listError = ref('')
/** Job 774 (F2): the list failed because the session ended ("Sign in again" instead of "Try again"). */
const signedOut = ref(false)
/** Job 774 (F4): the list loaded at least once, so `boards` tells old from new. */
let listed = false
const dialog = ref(null)
/** Job 232: the tile picked in "New board" ('blank', a template key, 'own:<id>'). */
const pick = ref('blank')
/** Job 232: what "New board" shows of route 28 ({state, templates, pending}), null: nothing loads. */
const newTemplates = shallowRef(null)
/** Job 232 (round 2): "New board" offers templates (not on a device that only views). */
const newTemplatesShown = ref(false)
let newLoad = 0
const draft = ref('')
const target = ref(null)
const busy = ref(false)
const joinState = ref('pending')
/** (Security audit, info item "auto-join") The board the preview asks about: {title, owner}. */
const joinConfirm = ref({ title: '', owner: '' })
const joinConfirmText = computed(() => {
	const { title, owner } = joinConfirm.value
	const who = t('knorke', 'The owner and the people on the board will see your name.')
	if (title !== '' && owner !== '') {
		return t('knorke', 'You opened a link to "{title}" by {owner}.', { title, owner }) + ' ' + who
	}
	return t('knorke', 'You opened a link to a board.') + ' ' + who
})
const maxTitle = computed(() => state.limits?.maxTitle || 200)
const features = FEATURES.voting ? 'voting' : ''
/** Board list filter (R13; job 219: favorites): 'all' | 'favorites' | 'mine' | 'shared'. */
const filter = ref('all')
const filters = [
	{ id: 'all', name: t('knorke', 'All boards'), icon: icons.board },
	{ id: 'favorites', name: t('knorke', 'Favorites'), icon: icons.star },
	{ id: 'mine', name: t('knorke', 'Mine'), icon: icons.account },
	{ id: 'shared', name: t('knorke', 'Shared with me'), icon: icons.share },
]
const passwordOpen = ref(false)
const passwordError = ref('')
const passwordCode = ref('')
const passwordKey = ref(0)
const joinBusy = ref(false)
/** Job 774 (F1): the list never falls back behind a change made while it loads. */
const listSync = createListSync()
/** Job 219: the star of a row, at once in the list, then on the server. */
const { busy: favoriteBusy, toggle: toggleFavorite } = useFavorites(boards, {
	save: (id, favorite) => listSync.track(() => boardsApi.setFavorite(id, favorite)),
	onError: () => showError(t('knorke', 'Could not change the favorite. Please try again.')),
})

let unsubscribe = null

onMounted(() => {
	unsubscribe = onRouteChange(onRoute)
	enter(route.value)
})

onBeforeUnmount(() => {
	unsubscribe?.()
})

/** @param {object} r new route; what was open on the old page goes with it (job 774, F5: the dialogs too) */
function onRoute(r) {
	historyState.value = null
	dialog.value = null
	target.value = null
	route.value = r
}

watch(route, (r) => enter(r))

/** @param {object} r route entered */
function enter(r) {
	if (r.name === 'list') {
		loadBoards()
	} else if (r.name === 'board') {
		markOpened(r.id)
	} else if (r.name === 'join') {
		join(r.token)
	}
}

/**
 * Job 219: the account opened a board ("Last opened" of the list). Not
 * awaited, a failure only loses this one time; the list's copy moves at
 * once, the server's time comes with the next list load.
 *
 * @param {number} id board id
 */
function markOpened(id) {
	patchBoard(boards, id, { openedAt: Date.now() })
	boardsApi.markOpened(id).catch(() => {})
}

async function loadBoards() {
	loading.value = true
	listError.value = ''
	try {
		const list = await listSync.load(boardsApi.listBoards)
		if (list === null) {
			return // a newer load goes on
		}
		boards.value = list
		listed = true
	} catch (e) {
		signedOut.value = e instanceof HttpError && e.status === 401
		listError.value = signedOut.value
			? t('knorke', 'Your session has ended. Please sign in again.')
			: t('knorke', 'Please try again in a moment.')
	}
	loading.value = false
}

/** Job 774 (F2): the button of a failed list; without a session the reload leads to Nextcloud's login. */
function retryList() {
	if (signedOut.value) {
		hardReload(window)
	} else {
		loadBoards()
	}
}

/**
 * @param {MouseEvent} e click on a navigation item
 * @param {string} id filter
 */
function pickFilter(e, id) {
	e?.preventDefault?.()
	filter.value = id
	// (job 774, F6) below this width (NcAppNavigation) the navigation lies over the list
	if (document.documentElement.clientWidth < 1024) {
		emitBus('toggle-navigation', { open: false })
	}
}

/**
 * (Security audit, info item "auto-join") Opening /join/{token} only asks
 * (preview): another site can send a signed-in account here, so a new
 * membership waits for "Join board" (confirmed) or the typed link password.
 *
 * @param {string} token link token from the URL
 * @param {string|null} [password] link password (LinkPasswordDialog)
 * @param {boolean} [confirmed] the account pressed "Join board"
 */
async function join(token, password = null, confirmed = false) {
	if (joinBusy.value) {
		return
	}
	if (password === null) {
		joinState.value = 'pending'
	}
	joinBusy.value = true
	try {
		const id = await boardsApi.joinLink(token, password, password === null && !confirmed)
		passwordOpen.value = false
		replace({ name: 'board', id })
	} catch (e) {
		// final states, no retry (components/join.js; U12: links_disabled; M1: expired)
		joinState.value = accountJoinState(e)
		if (joinState.value === 'confirm') {
			joinConfirm.value = joinConfirmInfo(e)
		} else if (joinState.value === 'password') {
			// the first ask carries no hint; a wrong password or the lock-out does
			const x = password === null && e instanceof HttpError && e.code === 'password_required' ? null : errorText(e)
			passwordError.value = x ? x.text : ''
			passwordCode.value = x ? x.code : ''
			if (!passwordOpen.value) {
				passwordKey.value++
			}
			passwordOpen.value = true
		} else if (joinState.value === 'limited') {
			showError(t('knorke', 'Too many attempts. Please wait a moment and try again.'))
		}
	} finally {
		joinBusy.value = false
	}
}

function openCreate() {
	draft.value = ''
	target.value = null
	pick.value = 'blank'
	newTemplatesShown.value = !isViewOnlyDevice()
	dialog.value = 'create'
	if (newTemplatesShown.value) {
		loadNewTemplates()
	}
}

/** (Job 232) Route 28 for the adopted templates of "New board" (the newest load wins). */
async function loadNewTemplates() {
	const n = ++newLoad
	newTemplates.value = { state: 'loading', templates: [], pending: [] }
	try {
		const res = await templatesApi.listTemplates()
		if (n === newLoad) {
			newTemplates.value = res.right === null ? null : { state: 'ready', templates: res.templates, pending: [] }
		}
	} catch (e) {
		if (n === newLoad) {
			newTemplates.value = { state: 'error', templates: [], pending: [] }
		}
	}
}

/** @param {object} b board */
function openRename(b) {
	draft.value = b.title
	target.value = b
	dialog.value = 'rename'
}

/** @param {object} b board */
function openDelete(b) {
	target.value = b
	dialog.value = 'delete'
}

function closeDialog() {
	if (!busy.value) {
		dialog.value = null
		target.value = null
	}
}

/*
 * Job 774 (F8): "Rename" and "Delete" close their menu, so their dialog has no
 * entry to give the focus back to: the card's "…" takes it (on a phone its
 * link), after the dialog's own focus trap, which returns it in a timeout.
 */
watch(target, (now, old) => {
	if (now === null && old) {
		setTimeout(() => {
			if (typeof document !== 'undefined' && (!document.activeElement || document.activeElement === document.body)) {
				const card = document.querySelector(`[data-knorke-board="${old.id}"]`)
				;(card?.querySelector('.knorke-list__actions button') ?? card?.querySelector('a'))?.focus()
			}
		}, 0)
	}
}, { flush: 'post' })

/**
 * @param {unknown} e error
 * @param {string} fallback generic message
 * @return {string} message for a toast
 */
function messageOf(e, fallback) {
	if (e instanceof HttpError && e.status === 400) {
		return t('knorke', 'Please enter a title (1–200 characters).')
	}
	if (e instanceof HttpError && e.status === 429) {
		return t('knorke', 'You have created too many boards. Please wait a moment.')
	}
	return fallback
}

/**
 * Job 774 (F4): no answer to "Create": the list, loaded again, tells whether
 * the board exists all the same.
 *
 * @param {string} title title of the new board
 * @param {Set<number>|null} before ids of the boards before, null: the list was never loaded
 * @return {Promise<{board: object|null, sure: boolean}>} the new board; sure: the list could tell
 */
async function findCreated(title, before) {
	await loadBoards()
	if (listError.value !== '' || before === null) {
		return { board: null, sure: false }
	}
	return { board: boards.value.find((b) => b.role === 'owner' && b.title === title && !before.has(b.id)) ?? null, sure: true }
}

async function create() {
	const title = wellFormed(draft.value.trim())
	if (title === '' || busy.value) {
		return
	}
	const before = listed ? new Set(boards.value.map((b) => b.id)) : null
	busy.value = true
	try {
		const b = await boardsApi.createBoard(title)
		// job 232: the board view inserts the picked template
		startWith(b.id, startPick(pick.value))
		dialog.value = null
		push({ name: 'board', id: b.id })
	} catch (e) {
		if (isUnanswered(e)) {
			const found = await findCreated(title, before)
			if (found.board) {
				startWith(found.board.id, startPick(pick.value))
				dialog.value = null
				push({ name: 'board', id: found.board.id })
				return
			}
			if (!found.sure) {
				showError(t('knorke', 'No answer from the server. Check the list before you try again.'))
				return
			}
		}
		showError(messageOf(e, t('knorke', 'The board could not be created.')))
	} finally {
		busy.value = false
	}
}

/**
 * @param {unknown} e error of a board request
 * @return {boolean} the board does not exist any more
 */
function isGone(e) {
	return e instanceof HttpError && e.status === 404
}

/** @param {number} id a board that is gone: its row and the dialog about it go too */
function forget(id) {
	boards.value = boards.value.filter((x) => x.id !== id)
	dialog.value = null
	target.value = null
}

async function rename() {
	const title = wellFormed(draft.value.trim())
	if (title === '' || busy.value || !target.value) {
		return
	}
	busy.value = true
	const id = target.value.id
	try {
		const b = await listSync.track(() => boardsApi.renameBoard(id, title))
		boards.value = boards.value.map((x) => (x.id === b.id ? { ...x, ...b } : x))
		dialog.value = null
		target.value = null
	} catch (e) {
		if (isGone(e)) {
			forget(id)
			showError(t('knorke', 'This board no longer exists.'))
			return
		}
		showError(messageOf(e, t('knorke', 'The board could not be renamed.')))
	} finally {
		busy.value = false
	}
}

async function remove() {
	if (busy.value || !target.value) {
		return
	}
	busy.value = true
	const id = target.value.id
	try {
		await listSync.track(() => boardsApi.deleteBoard(id))
		forget(id)
	} catch (e) {
		if (isGone(e)) {
			forget(id) // deleted in another tab: what was wanted
			return
		}
		showError(t('knorke', 'The board could not be deleted.'))
	} finally {
		busy.value = false
	}
}
</script>
