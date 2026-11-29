import { expect, test } from "bun:test"
import { readFileSync } from "node:fs"
import { createContext, runInContext } from "node:vm"

function worker() {
  const handlers = new Map<string, (event: unknown) => void>()
  const shown: { title: string; options: { data: { url: string } } }[] = []
  const navigated: string[] = []
  let focused = false
  const client = {
    url: "https://vynance.vylab.id/",
    navigate: async (url: string) => {
      navigated.push(url)
    },
    focus: async () => {
      focused = true
    },
  }
  const sandbox = createContext({
    URL,
    self: {
      location: { origin: "https://vynance.vylab.id" },
      addEventListener: (name: string, fn: (event: unknown) => void) => handlers.set(name, fn),
      registration: {
        showNotification: async (title: string, options: { data: { url: string } }) => {
          shown.push({ title, options })
        },
      },
      clients: {
        matchAll: async () => [client],
        openWindow: async (url: string) => {
          navigated.push(url)
        },
      },
    },
  })
  runInContext(readFileSync(new URL("../../public/sw.js", import.meta.url), "utf8"), sandbox)
  const dispatch = async (name: string, fields: Record<string, unknown>) => {
    let promise: Promise<unknown> | undefined
    const fn = handlers.get(name)
    if (!fn) throw new Error("Missing worker handler")
    fn({
      ...fields,
      waitUntil: (pending: Promise<unknown>) => {
        promise = pending
      },
    })
    await promise
  }
  return { dispatch, shown, navigated, focused: () => focused }
}

test("push tampil lewat service worker dan klik membuka buku yang dirujuk", async () => {
  const w = worker(),
    target = `/notifikasi?buku=${"0".repeat(26)}`
  await w.dispatch("push", {
    data: {
      json: () => ({
        title: "Peringatan keuangan Vynance",
        body: "Buka Vynance untuk rinciannya.",
        url: target,
        tag: "finance",
      }),
    },
  })
  expect(w.shown[0]?.options.data.url).toBe(target)
  await w.dispatch("notificationclick", { notification: { close: () => undefined, data: { url: target } } })
  expect(w.navigated).toEqual([target])
  expect(w.focused()).toBe(true)
})

test("URL lintas origin dan jalur selain notifikasi tidak dijalankan dari push", async () => {
  for (const url of [
    "https://evil.example/",
    "//evil.example/",
    "/api/v1/auth/sign-out",
    "/notifikasi?buku=bad&redirect=https://evil.example",
  ]) {
    const w = worker()
    await w.dispatch("push", { data: { json: () => ({ url }) } })
    expect(w.shown[0]?.options.data.url).toBe("/")
    await w.dispatch("notificationclick", { notification: { close: () => undefined, data: { url } } })
    expect(w.navigated).toEqual(["/"])
  }
})
