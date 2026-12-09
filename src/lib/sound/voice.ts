// The commentator. For now this is the browser's own speech (the Web Speech
// API): free and instant, but how good it sounds depends on the device.
// To use a recorded or AI-generated voice instead, replace speak() and
// stopSpeaking(): nothing else in the game knows how the voice is made.

let chosen: SpeechSynthesisVoice | null | undefined

// Prefer a British voice; the Race is at a British racecourse
function voice(): SpeechSynthesisVoice | null {
  if (chosen !== undefined) return chosen
  const all = window.speechSynthesis.getVoices()
  if (all.length === 0) return null // not loaded yet: try again next line
  chosen =
    all.find((v) => v.lang === "en-GB" && /daniel|google uk english male|arthur/i.test(v.name)) ??
    all.find((v) => v.lang === "en-GB") ??
    all.find((v) => v.lang.startsWith("en")) ??
    null
  return chosen
}

// Speech for a line written for the screen: shouted lines are in capitals,
// which some voices spell out letter by letter.
export function spokenForm(text: string): string {
  const letters = text.replace(/[^A-Za-z]/g, "")
  const shouty = letters.length > 0 && letters === letters.toUpperCase()
  return (shouty ? text.toLowerCase() : text).replace(/…/g, "...")
}

export function speak(text: string, excited: boolean) {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return
  const synth = window.speechSynthesis
  // A commentator never reads old news: if a line is still going when the
  // race has moved on, the new one cuts in.
  if (synth.speaking || synth.pending) synth.cancel()
  const u = new SpeechSynthesisUtterance(spokenForm(text))
  const v = voice()
  if (v) u.voice = v
  u.lang = v?.lang ?? "en-GB"
  u.rate = excited ? 1.25 : 1.1
  u.pitch = excited ? 1.2 : 1
  u.volume = 1
  synth.speak(u)
}

// iOS keeps speech locked until speak() is first called inside a tap, so the
// sound button speaks one silent, empty line to unlock it
export function primeSpeech() {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return
  const u = new SpeechSynthesisUtterance("")
  u.volume = 0
  window.speechSynthesis.speak(u)
}

export function stopSpeaking() {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return
  window.speechSynthesis.cancel()
}
