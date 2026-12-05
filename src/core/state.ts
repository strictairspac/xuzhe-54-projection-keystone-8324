import { fields, seedRecords } from '../domain/records'
import { controls } from '../domain/controls'
import { readState, writeState } from './storage'
import { evaluate } from '../domain/analysis'
import { createSwitchboard, validateSubtitleBox } from '../domain/subtitle'
import { corners } from '../domain/homography'
import { validateFields } from './validation'
import type { FrameSlot, Item, Parameters, Role, SlotKey, Snapshot, State, SubtitleBox, Switchboard } from './types'

export function createWorkspace() {
  let current: State = readState() ?? { items: structuredClone(seedRecords), runs: [], handoffs: [], role: 'operator', switchboard: createSwitchboard(structuredClone(seedRecords)) }
  const observers = new Set<() => void>()

  function commit(next: State) {
    const error = writeState(next)
    if (!error) {
      current = next
      for (const refresh of observers) refresh()
    }
    return error
  }

  function patchBoard(patch: (board: Switchboard) => Switchboard) {
    return commit({ ...current, switchboard: patch(current.switchboard) })
  }

  function patchSlot(key: SlotKey, patch: (slot: FrameSlot) => FrameSlot) {
    return patchBoard(board => ({ ...board, slots: { ...board.slots, [key]: patch(board.slots[key]) } }))
  }

  return {
    state: () => current,
    subscribe(refresh: () => void) {
      observers.add(refresh)
      return () => { observers.delete(refresh) }
    },
    role(role: Role) { return commit({ ...current, role }) },
    save(source: Item) {
      if (current.role !== 'operator') return '当前身份仅可查看原始记录。'
      const item = { ...source, name: source.name.trim(), group: source.group.trim(), values: { ...source.values } }
      if (!item.name || !item.group) return '请填写记录名称和分组。'
      const error = validateFields(fields, item.values)
      if (error) return error
      if (!item.id) return commit({ ...current, items: [...current.items, { ...item, id: crypto.randomUUID() }] })
      return commit({ ...current, items: current.items.map(existing => existing.id === item.id ? item : existing) })
    },
    remove(id: string) {
      if (current.role !== 'operator') return '当前身份仅可查看原始记录。'
      return commit({ ...current, items: current.items.filter(item => item.id !== id) })
    },
    run(parameters: Parameters, scenario: string, selected: string[]) {
      if (current.role === 'reader') return '访客仅可查看已有结论。'
      const items = current.items.filter(item => selected.includes(item.id))
      if (!items.length) return '请至少选择一条记录。'
      const error = validateFields(controls, parameters)
      if (error) return error
      try {
        const run: Snapshot = {
          id: crypto.randomUUID(),
          at: new Date().toISOString(),
          scenario,
          parameters: { ...parameters },
          inputs: items.map(item => item.name + ' · ' + item.id),
          result: evaluate(items, parameters),
        }
        return commit({ ...current, runs: [run, ...current.runs] })
      } catch {
        return '演算未完成，请检查当前输入和参数。'
      }
    },
    sign(runId: string, note: string) {
      if (current.role !== 'reviewer') return '请切换到复核员后签发。'
      if (!note.trim()) return '请填写交接说明。'
      if (!current.runs.some(run => run.id === runId)) return '这份演算记录已经不存在。'
      if (current.handoffs.some(handoff => handoff.runId === runId)) return '这份记录已签发。'
      const handoffs = [{ runId, at: new Date().toISOString(), note: note.trim() }, ...current.handoffs]
      return commit({ ...current, handoffs })
    },
    switchRecord(key: SlotKey, itemId: string) {
      if (current.role === 'reader') return '访客仅可查看交接状态。'
      const item = current.items.find(entry => entry.id === itemId)
      if (!item) return '请选择有效的机位记录。'
      const cornerText = String(item.values.corners ?? '')
      const aspect = String(item.values.aspect ?? '')
      if (key === 'main') {
        if (!corners(cornerText)) return '该记录四角无法构成凸四边形，不能作为主位实测。'
        const measurement = { phase: 'opening' as const, corners: cornerText, aspect, at: new Date().toISOString() }
        return patchSlot('main', () => ({
          itemId, status: 'measured', corners: cornerText, aspect,
          current: measurement, history: [measurement],
        }))
      }
      // 备用位切换记录只更新待核对的基础信息：正在挪架，复测前不放行。
      return patchSlot('backup', slot => ({ ...slot, itemId, corners: cornerText, aspect, status: 'pending', current: null }))
    },
    registerLateMeasurement() {
      if (current.role === 'reader') return '访客仅可查看交接状态。'
      const slot = current.switchboard.slots.backup
      if (!corners(slot.corners)) return '备用位缺少有效的挪架前四角。'
      const entry = { phase: 'late-pre-move' as const, corners: slot.corners, aspect: slot.aspect, at: new Date().toISOString() }
      // 迟到的挪架前测量只入册存档，不改变待测状态，也不能放行换位。
      return patchSlot('backup', currentSlot => ({
        ...currentSlot,
        status: 'pending',
        current: null,
        history: [...currentSlot.history.filter(record => record.phase !== 'late-pre-move'), entry],
      }))
    },
    beginRemeasure() {
      if (current.role === 'reader') return '访客仅可查看交接状态。'
      // 复测开始即回到挪架后的待测状态；中断重开也停在这里。
      return patchSlot('backup', slot => ({ ...slot, status: 'pending', current: null }))
    },
    submitRemeasure(cornerText: string) {
      if (current.role === 'reader') return '访客仅可查看交接状态。'
      const slot = current.switchboard.slots.backup
      const text = cornerText.trim()
      if (!corners(text)) return '复测四角须按左上、右上、右下、左下排成凸四边形。'
      const entry = { phase: 'post-move' as const, corners: text, aspect: slot.aspect, at: new Date().toISOString() }
      return patchSlot('backup', currentSlot => ({
        ...currentSlot,
        status: 'measured',
        corners: text,
        current: entry,
        history: [...currentSlot.history, entry],
      }))
    },
    cancelRemeasure() {
      if (current.role === 'reader') return '访客仅可查看交接状态。'
      // 复测中断后重开：恢复到挪架后的待测状态，未提交的草稿不落库。
      return patchSlot('backup', slot => ({ ...slot, status: 'pending', current: null }))
    },
    updateSubtitleBox(box: SubtitleBox) {
      if (current.role === 'reader') return '访客仅可查看交接状态。'
      const error = validateSubtitleBox(box)
      if (error) return error
      return patchBoard(board => ({ ...board, box }))
    },
    updateWall(width: number, height: number) {
      if (current.role === 'reader') return '访客仅可查看交接状态。'
      if (![width, height].every(Number.isFinite) || width <= 0 || height <= 0) return '白墙宽高须为正数。'
      return patchBoard(board => ({ ...board, wall: { width, height } }))
    },
    resetSwitchboard() {
      if (current.role === 'reader') return '访客仅可查看交接状态。'
      return commit({ ...current, switchboard: createSwitchboard(current.items) })
    },
  }
}

export const workspace = createWorkspace()
