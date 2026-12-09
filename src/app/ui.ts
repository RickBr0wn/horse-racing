// The game's shared look, as Tailwind class strings. One dark-green world from
// sign-in to final standings: glass cards on emerald-950, gold for the one
// thing to press next, white for content, emerald for labels.
// Use these instead of restyling a control in place, so screens stay alike.
export const ui = {
  // Layout
  page: "min-h-screen bg-emerald-950 px-4 py-10",
  card: "bg-white/10 rounded-2xl p-6",

  // Type scale: eyebrow (small caps label) > page title > card title > body > hint
  eyebrow: "text-emerald-400 text-xs font-medium uppercase tracking-widest",
  pageTitle: "text-3xl font-bold text-white",
  pageSubtitle: "mt-1 text-sm text-emerald-300",
  cardTitle: "text-emerald-300 text-sm font-medium",
  hint: "mt-1 text-xs text-white/70",

  // Controls (every one at least 44px tall)
  primaryButton:
    "w-full min-h-12 py-3 px-4 bg-amber-400 hover:bg-amber-300 disabled:opacity-40 disabled:cursor-not-allowed text-emerald-950 font-bold rounded-xl transition-colors cursor-pointer",
  secondaryButton:
    "min-h-11 px-4 py-2 bg-white/10 hover:bg-white/20 disabled:opacity-40 text-white rounded-xl transition-colors cursor-pointer",
  label: "block text-sm font-medium text-emerald-200 mb-1.5",
  input:
    "w-full min-h-11 px-3 py-2 bg-white/10 border border-white/20 rounded-xl text-white placeholder:text-white/60 focus:border-amber-400",
  backLink: "inline-flex items-center min-h-11 text-emerald-400 hover:text-emerald-300 text-sm transition-colors",
  link: "text-amber-300 font-medium hover:underline",

  // Messages
  error: "text-sm text-red-200 bg-red-900/30 border border-red-700 rounded-xl px-3 py-2",
  notice: "text-sm text-emerald-100 bg-emerald-800/40 border border-emerald-600 rounded-xl px-3 py-2",
} as const
