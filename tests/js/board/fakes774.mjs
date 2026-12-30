/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/* A last-write-wins server for the session tests of job 774: put, patch, remove, and changes of another person (write). */
import { applyPatch, itemFromPut } from '../../../src/model/paths.js'

/**
 * @param {object[]} items the board's items
 * @return {object} {rev, apply(ops), since(rev), items(), write(ops), live}
 */
export function lwwServer(items) {
	const srv = { live: new Map(items.map((it) => [it.id, structuredClone(it)])), rev: 5, changed: [] }
	const one = (op) => {
		if (op.o === 'put') {
			if (srv.live.has(op.id)) return 'dup'
			srv.live.set(op.id, itemFromPut(structuredClone(op)))
		} else if (op.o === 'patch') {
			if (!srv.live.has(op.id)) return 'gone'
			applyPatch(srv.live.get(op.id), structuredClone(op.p))
		} else if (op.o === 'remove') {
			if (!srv.live.delete(op.id)) return 'gone'
		} else return 'bad'
		srv.rev++
		srv.changed.push([srv.rev, op.id])
		return 'ok'
	}
	srv.apply = (ops) => ops.map(one)
	srv.write = srv.apply
	srv.items = () => [...srv.live.values()].map((it) => structuredClone(it))
	srv.since = (rev) => {
		const ids = [...new Set(srv.changed.filter(([r]) => r > rev).map(([, id]) => id))]
		return { items: ids.filter((id) => srv.live.has(id)).map((id) => structuredClone(srv.live.get(id))), removed: ids.filter((id) => !srv.live.has(id)) }
	}
	return srv
}
