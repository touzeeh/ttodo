import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createInitialSeedData } from '../data/seed'
import { createBackupPayload, migratePersistedData, validateBackupJson } from '../lib/schema'
import { SCHEMA_VERSION, STORAGE_KEY } from '../types/tracker'

class MemoryStorage {
  private map = new Map<string, string>()
  public throwOnSet: Error | null = null
  public throwOnGet: Error | null = null

  constructor(initial: Record<string, string> = {}) {
    for (const [k, v] of Object.entries(initial)) this.map.set(k, v)
  }
  getItem(key: string): string | null {
    if (this.throwOnGet) throw this.throwOnGet
    return this.map.has(key) ? this.map.get(key)! : null
  }
  setItem(key: string, value: string): void {
    if (this.throwOnSet) throw this.throwOnSet
    this.map.set(key, String(value))
  }
  removeItem(key: string): void {
    this.map.delete(key)
  }
  clear(): void {
    this.map.clear()
  }
  key(index: number): string | null {
    return Array.from(this.map.keys())[index] ?? null
  }
  get length(): number {
    return this.map.size
  }
}

function setupWindow(storage: MemoryStorage) {
  const listeners = new Map<string, Array<(e: StorageEvent) => void>>()
  Object.defineProperty(globalThis, 'window', {
    value: {
      localStorage: storage,
      matchMedia: () => ({ matches: false }),
      addEventListener: (type: string, fn: (e: StorageEvent) => void) => {
        const list = listeners.get(type) ?? []
        list.push(fn)
        listeners.set(type, list)
      },
      removeEventListener: () => {},
      dispatchStorage: (key: string, newValue: string | null) => {
        for (const fn of listeners.get('storage') ?? []) {
          fn({ key, newValue } as StorageEvent)
        }
      },
    },
    configurable: true,
  })
}

describe('schema migrations and backup validation', () => {
  it('migrates v0 -> v2 without losing any ticks or unit names', () => {
    const legacyV0 = {
      subjects: [
        {
          id: 'ds',
          name: 'Data Structures',
          semester: 3,
          units: [
            {
              id: 'u1',
              name: 'Arrays & Linked Lists',
              studied: true,
              r1: true,
              r2: false,
              r3: false,
              r4: false,
              r5: false,
            },
          ],
        },
      ],
    }
    const res = migratePersistedData(legacyV0, 0)
    expect(res.ok).toBe(true)
    if (res.ok) {
      expect(res.value.firstExamDate).toBe('2027-01-15')
      expect(res.value.lastBackupAt).toBeNull()
      expect(res.value.subjects[0].inEndSems).toBe(true)
      expect(res.value.subjects[0].units[0].name).toBe('Arrays & Linked Lists')
      expect(res.value.subjects[0].units[0].r1).toBe(true)
      expect(res.value.subjects[0].units[0].pyqs).toBe(false)
    }
  })

  it('migrates v1 -> v2 preserving all v1 fields and adding lastBackupAt: null', () => {
    const seed = createInitialSeedData('dark')
    const { lastBackupAt: _omitted, ...v1State } = seed
    void _omitted
    const res = migratePersistedData(v1State, 1)
    expect(res.ok).toBe(true)
    if (res.ok) {
      expect(res.value.theme).toBe('dark')
      expect(res.value.subjects).toHaveLength(10)
      expect(res.value.lastBackupAt).toBeNull()
    }
  })

  it('rejects malformed, wrong-app, future-schema, duplicate-id, and invalid-date backups', () => {
    const seed = createInitialSeedData('light')
    const valid = JSON.stringify(createBackupPayload(seed))
    const ok = validateBackupJson(valid)
    expect(ok.ok).toBe(true)
    if (ok.ok) {
      expect(ok.value.summary.totalTicks).toBe(48)
      expect(ok.value.summary.studiedUnits).toBe(41)
      expect(ok.value.summary.schemaVersion).toBe(SCHEMA_VERSION)
    }

    expect(validateBackupJson('{bad').ok).toBe(false)
    expect(validateBackupJson('[]').ok).toBe(false)
    expect(validateBackupJson('{"app":"other"}').ok).toBe(false)
    expect(
      validateBackupJson(
        JSON.stringify({ app: 'revision-tracker', schemaVersion: 99, data: {} }),
      ).ok,
    ).toBe(false)

    const dup = createBackupPayload(seed)
    dup.data.subjects[0].units[1].id = dup.data.subjects[0].units[0].id
    expect(validateBackupJson(JSON.stringify(dup)).ok).toBe(false)

    const badDate = createBackupPayload(seed)
    badDate.data.subjects[0].examDate = '2026-02-30'
    expect(validateBackupJson(JSON.stringify(badDate)).ok).toBe(false)

    const badTick = createBackupPayload(seed)
    ;(badTick.data.subjects[0].units[0] as unknown as Record<string, unknown>).r1 = 'yes'
    expect(validateBackupJson(JSON.stringify(badTick)).ok).toBe(false)
  })
})

describe('store corruption guard, quota warning, scoped undo, and two-tab sync', () => {
  beforeEach(() => {
    vi.resetModules()
  })

  it('blocks writes when localStorage contains corrupted JSON', async () => {
    const storage = new MemoryStorage({ [STORAGE_KEY]: '{not-valid-json' })
    setupWindow(storage)
    const { useTrackerStore } = await import('../store/useTrackerStore')
    expect(useTrackerStore.getState().loadError?.kind).toBe('corrupted')
    useTrackerStore.getState().toggleTick('data-structures', 'data-structures-u1', 'r1')
    useTrackerStore.getState().setTheme('dark')
    expect(storage.getItem(STORAGE_KEY)).toBe('{not-valid-json')
  })

  it('blocks writes when localStorage uses a newer schema version', async () => {
    const future = JSON.stringify({ version: 99, state: {} })
    const storage = new MemoryStorage({ [STORAGE_KEY]: future })
    setupWindow(storage)
    const { useTrackerStore } = await import('../store/useTrackerStore')
    expect(useTrackerStore.getState().loadError?.kind).toBe('newer-version')
    useTrackerStore.getState().setSubjectInEndSems('oopm', false)
    expect(storage.getItem(STORAGE_KEY)).toBe(future)
  })

  it('surfaces saveError when localStorage is full (QuotaExceededError)', async () => {
    const storage = new MemoryStorage()
    setupWindow(storage)
    const { useTrackerStore } = await import('../store/useTrackerStore')
    const quotaErr = new Error('full')
    quotaErr.name = 'QuotaExceededError'
    storage.throwOnSet = quotaErr

    useTrackerStore.getState().toggleTick('data-structures', 'data-structures-u1', 'r1')
    await Promise.resolve()
    expect(useTrackerStore.getState().saveError).toMatch(/storage is full/i)
  })

  it('scoped Undo preserves changes made to other units and renames on the same unit', async () => {
    const storage = new MemoryStorage()
    setupWindow(storage)
    const { useTrackerStore } = await import('../store/useTrackerStore')
    const store = useTrackerStore.getState()

    store.toggleTick('data-structures', 'data-structures-u1', 'r1')
    store.toggleTick('data-structures', 'data-structures-u1', 'pyqs')
    // Untick Studied -> clears Studied, R1, PYQs
    store.toggleTick('data-structures', 'data-structures-u1', 'studied')
    // Make OTHER changes while the Undo toast is still open!
    store.renameUnit('data-structures', 'data-structures-u1', 'Arrays')
    store.toggleTick('data-structures', 'data-structures-u3', 'studied')
    const addedId = store.addUnit('oopm', 'SOLID')!

    // Now click Undo -> must restore Unit 1's ticks WITHOUT wiping rename, Unit 3, or OOPM unit!
    useTrackerStore.getState().applyUndo()

    const after = useTrackerStore.getState()
    const u1 = after.subjects.find((s) => s.id === 'data-structures')!.units[0]
    const u3 = after.subjects.find((s) => s.id === 'data-structures')!.units[2]
    const oopm = after.subjects.find((s) => s.id === 'oopm')!

    expect(u1.name).toBe('Arrays')
    expect(u1.studied).toBe(true)
    expect(u1.r1).toBe(true)
    expect(u1.pyqs).toBe(true)
    expect(u3.studied).toBe(true)
    expect(oopm.units.some((u) => u.id === addedId && u.name === 'SOLID')).toBe(true)
  })

  it('Today advances through studied and the next revision, with Undo scoped to that step', async () => {
    const storage = new MemoryStorage()
    setupWindow(storage)
    const { useTrackerStore } = await import('../store/useTrackerStore')
    const store = useTrackerStore.getState()
    const unitId = store.addUnit('data-structures', 'Queue')!

    store.advanceUnitStep('data-structures', unitId)
    let unit = useTrackerStore
      .getState()
      .subjects.find((subject) => subject.id === 'data-structures')!
      .units.find((item) => item.id === unitId)!
    expect(unit.studied).toBe(true)
    expect(unit.r1).toBe(false)

    store.advanceUnitStep('data-structures', unitId)
    unit = useTrackerStore
      .getState()
      .subjects.find((subject) => subject.id === 'data-structures')!
      .units.find((item) => item.id === unitId)!
    expect(unit.studied).toBe(true)
    expect(unit.r1).toBe(true)

    useTrackerStore.getState().applyUndo()
    unit = useTrackerStore
      .getState()
      .subjects.find((subject) => subject.id === 'data-structures')!
      .units.find((item) => item.id === unitId)!
    expect(unit.studied).toBe(true)
    expect(unit.r1).toBe(false)
  })

  it('reconciles with newer disk state before mutating so a stale tab never overwrites another tab', async () => {
    const storage = new MemoryStorage()
    setupWindow(storage)
    const { useTrackerStore } = await import('../store/useTrackerStore')

    // Simulate Tab A writing newer progress directly into localStorage (without firing storage event yet)
    const raw = JSON.parse(storage.getItem(STORAGE_KEY)!)
    raw.state.subjects.find((s: { id: string }) => s.id === 'oopm').units[0].r1 = true
    raw.state.lastSavedAt = new Date(Date.now() + 5000).toISOString()
    storage.setItem(STORAGE_KEY, JSON.stringify(raw))

    // Stale Tab B toggles a DIFFERENT subject — must keep Tab A's OOPM R1 tick!
    useTrackerStore.getState().toggleTick('data-structures', 'data-structures-u1', 'r1')

    const persisted = JSON.parse(storage.getItem(STORAGE_KEY)!)
    expect(
      persisted.state.subjects.find((s: { id: string }) => s.id === 'oopm').units[0].r1,
    ).toBe(true)
    expect(
      persisted.state.subjects.find((s: { id: string }) => s.id === 'data-structures').units[0].r1,
    ).toBe(true)
  })
})
