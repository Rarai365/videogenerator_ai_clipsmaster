import { Link } from "react-router-dom";

const FEATURES = [
  {
    title: "Explainable AI scoring",
    body: "Every clip gets an AI Content Potential Score broken down by hook strength, emotional intensity, clarity, pacing, and more — never a black-box number.",
    icon: "🧠",
  },
  {
    title: "Dynamic category detection",
    body: "The AI discovers whichever categories your content actually contains — funny, emotional, educational, scenic, motivational — instead of forcing a fixed taxonomy.",
    icon: "🏷️",
  },
  {
    title: "Grounded quotes & hooks",
    body: "Generated quotes are verified against your transcript so nothing gets misattributed to the speaker. Three alternative hooks per clip, always editable.",
    icon: "💬",
  },
  {
    title: "Intelligent reframing",
    body: "Automatic vertical reframing follows the speaker using face-tracking, with a manual override when you want full control.",
    icon: "📐",
  },
  {
    title: "Mood-matched music",
    body: "Music recommendations by mood, tempo, and intensity, sourced from licensed/royalty-free catalogs — never copyrighted audio baked in without rights.",
    icon: "🎵",
  },
  {
    title: "Honest publishing",
    body: "Direct publish where platform APIs genuinely support it (YouTube, Facebook); clean export & manual upload everywhere else. No fake publish buttons.",
    icon: "🚀",
  },
];

export function LandingPage() {
  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-6 py-6">
        <div className="flex items-center gap-2 text-lg font-semibold">
          <span>🎞️</span> ClipForge
        </div>
        <div className="flex items-center gap-3">
          <Link to="/login" className="text-sm font-medium text-slate-300 hover:text-white">
            Log in
          </Link>
          <Link
            to="/register"
            className="rounded-lg bg-brand-500 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-600"
          >
            Get started free
          </Link>
        </div>
      </header>

      <section className="mx-auto max-w-4xl px-6 py-20 text-center">
        <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">
          Turn long videos into <span className="text-brand-400">short-form clips</span> that explain their own potential
        </h1>
        <p className="mx-auto mt-6 max-w-2xl text-lg text-slate-400">
          Upload a podcast, interview, or webinar. ClipForge transcribes it, finds the moments worth clipping, scores
          them transparently, and gets you to publish-ready vertical clips in minutes — not hours of scrubbing.
        </p>
        <div className="mt-8 flex justify-center gap-4">
          <Link
            to="/register"
            className="rounded-lg bg-brand-500 px-6 py-3 text-sm font-semibold text-white hover:bg-brand-600"
          >
            Start clipping for free
          </Link>
          <a
            href="#features"
            className="rounded-lg border border-slate-700 px-6 py-3 text-sm font-semibold text-slate-200 hover:bg-slate-900"
          >
            See how it works
          </a>
        </div>
      </section>

      <section id="features" className="mx-auto max-w-6xl px-6 py-16">
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((f) => (
            <div key={f.title} className="rounded-2xl border border-slate-800 bg-slate-900/50 p-6">
              <div className="mb-3 text-2xl">{f.icon}</div>
              <h3 className="mb-2 font-semibold text-slate-100">{f.title}</h3>
              <p className="text-sm text-slate-400">{f.body}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-4xl px-6 py-16 text-center">
        <h2 className="text-2xl font-semibold">From upload to publish-ready clips</h2>
        <div className="mt-8 grid gap-4 text-left sm:grid-cols-2 lg:grid-cols-4">
          {["Upload your video", "AI analyzes & scores clips", "Edit captions, music, crop", "Export or publish"].map(
            (step, i) => (
              <div key={step} className="rounded-xl border border-slate-800 bg-slate-900/40 p-4">
                <div className="mb-2 text-sm font-semibold text-brand-400">Step {i + 1}</div>
                <div className="text-sm text-slate-300">{step}</div>
              </div>
            ),
          )}
        </div>
      </section>

      <footer className="border-t border-slate-800 py-8 text-center text-xs text-slate-500">
        ClipForge is an independent product and is not affiliated with or endorsed by any social media platform.
      </footer>
    </div>
  );
}
