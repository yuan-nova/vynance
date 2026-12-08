import type { AddAction } from "@vynance/shared"
import { useEffect, useRef, useSyncExternalStore } from "react"
import { addActionStore, registerAddAction } from "../add-action"

/**
 * Jadikan tombol Tambah di navigasi bawah menjalankan aksi halaman ini (mis. Tambah rekening).
 * `run = null` berarti halaman sedang tidak bisa menambah; tombol kembali ke Catat transaksi.
 */
export function useAddAction(label: string, run: (() => void) | null): void {
  const runRef = useRef(run)
  runRef.current = run
  const enabled = run !== null
  // sinkron: registri tombol Tambah milik shell tab (lib/add-action)
  useEffect(() => {
    if (!enabled) return
    return registerAddAction({ label, run: () => runRef.current?.() })
  }, [enabled, label])
}

/** Aksi Tambah halaman aktif, atau `null` bila memakai fallback Catat transaksi. */
export function useCurrentAddAction(): AddAction | null {
  return useSyncExternalStore(addActionStore.subscribe, addActionStore.get, () => null)
}
