import { Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

const STEPS = [
  { title: "Upload your video", body: "Drop in a podcast, interview, webinar, or stream — up to a few hours long." },
  { title: "AI analyzes it", body: "We transcribe, detect moments, score candidates, and generate captions & metadata." },
  { title: "Review your clips", body: "Browse clips by category and AI Content Potential Score, with a clear rationale for each." },
  { title: "Edit & publish", body: "Fine-tune captions, crop, and music, then export or publish to connected platforms." },
];

export function OnboardingPage() {
  const { user } = useAuth();
  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-950 px-4">
      <div className="w-full max-w-2xl text-center">
        <h1 className="text-3xl font-bold">Welcome to ClipForge, {user?.name?.split(" ")[0]} 👋</h1>
        <p className="mt-3 text-slate-400">Here's how we'll turn your first long video into short-form clips.</p>

        <div className="mt-10 grid gap-4 text-left sm:grid-cols-2">
          {STEPS.map((step, i) => (
            <div key={step.title} className="card">
              <div className="mb-2 text-sm font-semibold text-brand-400">Step {i + 1}</div>
              <h3 className="font-semibold text-slate-100">{step.title}</h3>
              <p className="mt-1 text-sm text-slate-400">{step.body}</p>
            </div>
          ))}
        </div>

        <Link to="/upload" className="btn-primary mt-10 inline-block">
          Upload my first video
        </Link>
      </div>
    </div>
  );
}
