import { expect, test } from "bun:test"
import { addActionStore, registerAddAction } from "./add-action"

const noop = (): undefined => undefined

test("tombol Tambah memakai aksi halaman terakhir, kembali ke fallback setelah dilepas", () => {
  expect(addActionStore.get()).toBeNull()
  const wallets = { label: "Tambah rekening", run: noop }
  const goals = { label: "Tambah target", run: noop }
  const offWallets = registerAddAction(wallets)
  const offGoals = registerAddAction(goals)
  expect(addActionStore.get()).toBe(goals)
  offGoals()
  expect(addActionStore.get()).toBe(wallets)
  offWallets()
  expect(addActionStore.get()).toBeNull()
})

test("pelanggan diberi tahu saat aksi berubah", () => {
  let calls = 0
  const unsubscribe = addActionStore.subscribe(() => {
    calls += 1
  })
  const off = registerAddAction({ label: "Tambah aset", run: noop })
  off()
  unsubscribe()
  expect(calls).toBe(2)
})
