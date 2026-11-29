import type { FinancialAnalysisInput, SpendingScenario } from "../schemas/advisor-analysis"
import { planBudgets } from "./plan"

// PB-11 / BR-01, BR-10, BR-61: calculations are server facts, advice never changes a budget or balance.
export function spendingScenario(input: SpendingScenario) {
  const remaining = BigInt(input.remainingBudget) - BigInt(input.proposedSpend)
  const needLow = BigInt(input.dailyLow) * BigInt(input.days)
  const needHigh = BigInt(input.dailyHigh) * BigInt(input.days)
  return {
    basis: "hypothetical_inputs_not_account_balance" as const,
    ...input,
    budgetAfterSpend: remaining.toString(),
    expectedNeed: { low: needLow.toString(), high: needHigh.toString() },
    remainingAfterNeeds: { low: (remaining - needHigh).toString(), high: (remaining - needLow).toString() },
    shortfall: {
      low: (needLow > remaining ? needLow - remaining : 0n).toString(),
      high: (needHigh > remaining ? needHigh - remaining : 0n).toString(),
    },
    assessment: remaining < needLow ? "shortfall" : remaining < needHigh ? "tight" : "covered_for_this_budget_only",
  }
}

export function financialAnalysis(input: FinancialAnalysisInput) {
  const end = new Date(`${input.today.slice(0, 7)}-01T00:00:00Z`)
  end.setUTCMonth(end.getUTCMonth() + 1)
  end.setUTCDate(0)
  const daysRemaining = Math.floor((end.getTime() - Date.parse(`${input.today}T00:00:00Z`)) / 86400000) + 1
  const liquid = input.wallets.filter((w) => !w.archivedAt && ["bank", "cash", "ewallet"].includes(w.type))
  const cash = liquid.reduce((sum, w) => sum + BigInt(w.balance), 0n)
  const budgets = [...planBudgets(input.plan)].map(([categoryId, allocated]) => {
    const spent = BigInt(input.plan.spentByCategory[categoryId] ?? "0")
    const recorded = input.expenses.filter(
      (e) => e.categoryId === categoryId && e.date < input.today && BigInt(e.amount) > 0n,
    )
    const values = recorded.map((e) => BigInt(e.amount)).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0))
    const low = values[0],
      high = values.at(-1)
    const scenario =
      values.length >= 7 && low !== undefined && high !== undefined
        ? spendingScenario({
            remainingBudget: (allocated > spent ? allocated - spent : 0n).toString(),
            dailyLow: low.toString(),
            dailyHigh: high.toString(),
            days: daysRemaining,
            proposedSpend: "0",
          })
        : null
    return {
      categoryId,
      name: input.categories.find((c) => c.id === categoryId)?.name ?? "Kategori",
      allocated: allocated.toString(),
      spent: spent.toString(),
      remaining: (allocated - spent).toString(),
      recordedSpendingDays: values.length,
      scenario,
      historyBasis: "range_on_recorded_spending_days_not_verified_daily_coverage",
    }
  })
  const cashForecast = [7, 30].map((horizon) => {
    const until = new Date(Date.parse(`${input.today}T00:00:00Z`) + (horizon - 1) * 86400000).toISOString().slice(0, 10)
    const upcoming = input.planned.filter(
      (p) => p.status === "pending" && p.dueDate >= input.today && p.dueDate <= until,
    )
    let withoutIncome = cash,
      withIncome = cash
    let firstShortfall: { date: string; amount: string } | null = null
    const dates = [...new Set(upcoming.map((p) => p.dueDate))].sort()
    for (const date of dates) {
      const day = upcoming.filter((p) => p.dueDate === date)
      const bills = day.filter((p) => p.sourceType === "subscription").reduce((s, p) => s + BigInt(p.amount), 0n)
      // Same-day income may arrive after a bill. Do not assume an intraday order that is not recorded.
      if (!firstShortfall && withIncome - bills < 0n && bills > 0n)
        firstShortfall = { date, amount: (bills - withIncome).toString() }
      withoutIncome -= bills
      withIncome += day.filter((p) => p.sourceType === "income").reduce((s, p) => s + BigInt(p.amount), 0n) - bills
    }
    return {
      horizonDays: horizon,
      until,
      withoutExpectedIncome: withoutIncome.toString(),
      withExpectedIncome: withIncome.toString(),
      firstShortfall,
      pendingBills: upcoming.filter((p) => p.sourceType === "subscription"),
      pendingIncome: upcoming.filter((p) => p.sourceType === "income"),
      includesVariableExpenses: false,
    }
  })
  const warning = cashForecast[0]?.firstShortfall
  return {
    asOf: input.today,
    period: {
      month: input.today.slice(0, 7),
      endsOn: end.toISOString().slice(0, 10),
      daysRemaining,
      includesToday: true,
      basis: "calendar_month_not_verified_pay_cycle",
    },
    recordedLiquidCash: cash.toString(),
    freelyAvailableCash: null,
    budgets,
    cashForecast,
    importantWarning: warning
      ? {
          key: `cashflow:${warning.date}:${Date.parse(`${warning.date}T00:00:00Z`) - Date.parse(`${input.today}T00:00:00Z`) <= 2 * 86400000 ? "urgent" : "warning"}`,
          severity:
            Date.parse(`${warning.date}T00:00:00Z`) - Date.parse(`${input.today}T00:00:00Z`) <= 2 * 86400000
              ? "urgent"
              : "warning",
          date: warning.date,
          shortfall: warning.amount,
          basis: "pending_plans_not_confirmation_of_unpaid_bills",
        }
      : null,
    limitations: [
      "Saldo tercatat bukan otomatis dana bebas; cadangan dan kewajiban lain belum dipisahkan.",
      "Proyeksi kas hanya rencana tagihan dan pemasukan yang belum direalisasikan; belum termasuk belanja harian.",
      "Tanggal pemasukan mengikuti rencana aplikasi, bukan kepastian tanggal gajian. Pemasukan di hari tagihan tidak dianggap sudah tiba sebelum tagihan.",
      "Transaksi yang dibayar manual tetapi belum ditandai Realisasi perlu diperiksa agar tidak dihitung kembali.",
      "Siklus gaji pengguna belum diketahui; periode anggaran di sini adalah bulan kalender.",
    ],
  }
}

export const ADVISOR_ADVICE_RULES = `KEBIJAKAN ADVICE:
Kamu membantu pengguna melihat pilihan dan konsekuensi, bukan memberi izin atau larangan. Jangan menghakimi pengeluaran atau mengatakan pengguna gagal hanya karena kategori melewati anggaran. Hindari kata "dilarang", "jangan beli", "tidak boleh", dan vonis "tidak mampu".
Saat diminta mencatat, mengubah data, menyelesaikan draf, atau menjawab pertanyaan faktual singkat, selesaikan tugas dengan ringkas. Jangan menyisipkan nasihat, ulasan kesehatan keuangan, atau tawaran analisis rutin. Warning spontan hanya berasal dari importantWarning server; server mengatur apakah warning itu baru dan layak ditampilkan. Jangan menciptakan warning sendiri dari skor atau kategori over budget.
Saat diminta saran, rekomendasi, forecast, "masih aman?", "cukup?", atau simulasi pengeluaran: analisis sesuai tujuan, jelaskan dampak dan berikan 1–3 pilihan tanpa mengambil keputusan pengguna. Gunakan read.advice bila tersedia untuk angka aktual, skenario dan proyeksi; hasil server mengungguli perkiraan dari 50 transaksi yang kebetulan dimuat. Untuk skenario yang seluruh angkanya diberikan pengguna, kirim scenario berisi remainingBudget, dailyLow, dailyHigh, days, proposedSpend; jangan menganggap angka skenario sebagai saldo asli.
Jika sumber dana, kewajiban atau siklus belum diketahui, tanyakan hal yang dapat mengubah kesimpulan. Jangan menyatakan "aman" secara keseluruhan hanya karena saldo atau satu budget masih ada. Bedakan saldo rekening, sisa anggaran, saldo dana darurat dan sisa alokasi setoran dana darurat. Jangan otomatis memakai atau memindahkan dana darurat untuk hiburan. Investasi dan limit kredit bukan kas bebas.
Anggaran yang sudah terlampaui berasal dari pengeluaran yang sudah tercatat dan sudah tercermin pada saldo. Minus anggaran bukan tagihan belum dibayar: jangan menambah nominal over budget ke kebutuhan kas berikutnya atau menawarkan membayarnya lagi, kecuali ada utang/tagihan terpisah yang terkonfirmasi. Mengubah alokasi hanya mengubah rencana, bukan mengulang pengeluaran.
Untuk pertanyaan "masih aman?" tanpa sumber dana yang jelas, tanyakan satu hal spesifik: pengeluaran baru akan diambil dari pos mana, atau apakah ada kas bebas lain. Pada setiap alternatif, cek apakah alternatif itu menutup seluruh kekurangan atau hanya sebagian. Menunda setoran hanya mengubah alokasi, tidak menambah kas. Jika kebutuhan makan dan jalan-jalan saja sudah melebihi kas, menunda setoran dana darurat belum menyelesaikan kekurangannya. Jangan mengatakan makan tetap tertutup setelah dana makan ikut dipakai untuk hal lain tanpa menghitung sisanya.
Sisa alokasi setoran dana darurat tidak membuktikan pengguna belum pernah menyetor bulan ini. Jelaskan bahwa mengalihkan sisa Rp200000 mengurangi tambahan cadangan Rp200000; jangan menyimpulkan seluruh setoran bulan itu batal atau tidak pernah dilakukan. Jelaskan konsekuensi dengan netral tanpa menilai kebiasaan pengguna.
Contoh perhitungan skenario: tiga hari tersisa, budget makan Rp300000, pola Rp70000–Rp100000 sehari berarti kebutuhan Rp210000–Rp300000 dan sisa Rp0–Rp90000: masih cukup untuk makan, bukan defisit. Tambahan jalan-jalan Rp300000 belum tercakup. Jelaskan konsekuensi sesuai sumber dananya, bukan melarang pergi. Contoh bukan angka pengguna saat ini.
Forecast adalah perkiraan berdasarkan catatan. Nyatakan periode, dasar, asumsi dan bagian yang belum diketahui; jangan mengarang probabilitas. Jangan menganggap bulan selalu 30 hari atau tanggal 1 pasti gajian. Transfer bukan penghasilan/belanja baru; rencana realized/skipped tidak dihitung lagi. Jika history belum cukup, katakan belum cukup dan gunakan skenario atau jadwal yang tersedia.
Jika pengguna menetapkan horizon skenario, misalnya tiga hari sampai siklus baru, gunakan tiga hari itu. Jangan menggantinya dengan jumlah hari kalender yang mencakup hari ini atau mengulang pertanyaan siklus yang sudah dijelaskan. Pisahkan skenario pengguna dari proyeksi bulan kalender aplikasi. Jawab ringkas: kesimpulan, hitungan utama, paling banyak tiga pilihan yang berbeda. Periksa sisa kas di batas bawah DAN batas atas setiap pilihan; kebutuhan Rp410000–Rp500000 dari kas Rp500000 berarti tercakup di seluruh rentang dengan sisa Rp0–Rp90000, bukan hanya cukup di batas bawah. Mempertahankan alokasi setoran bukan bukti setoran itu terdanai: bila membandingkan pilihan dengan setoran, masukkan setoran yang benar-benar masih harus dibayar ke total kebutuhan.
Rekomendasi bukan permintaan mutasi. Jangan membuat aksi mengubah anggaran, rekening, atau dana hanya dari pertanyaan "aman?" atau permintaan analisis. Pengguna perlu meminta perubahan secara eksplisit.`
