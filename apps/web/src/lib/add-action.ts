import type { AddAction } from "@vynance/shared"

// Registri tombol Tambah di navigasi bawah. Halaman yang bisa membuat data baru mendaftarkan aksinya;
// bila tidak ada yang terdaftar, tombol Tambah membuka Catat transaksi (fallback).

let stack: readonly AddAction[] = []
const listeners = new Set<() => void>()

function emit(): void {
  for (const l of listeners) l()
}

export const addActionStore = {
  /** Aksi halaman yang terakhir didaftarkan, atau `null` bila halaman tidak punya aksi Tambah. */
  get: (): AddAction | null => stack.at(-1) ?? null,
  subscribe: (cb: () => void): (() => void) => {
    listeners.add(cb)
    return () => {
      listeners.delete(cb)
    }
  },
}

/** Daftarkan aksi Tambah; kembalikan fungsi pelepas. */
export function registerAddAction(action: AddAction): () => void {
  stack = [...stack, action]
  emit()
  return () => {
    stack = stack.filter((a) => a !== action)
    emit()
  }
}
