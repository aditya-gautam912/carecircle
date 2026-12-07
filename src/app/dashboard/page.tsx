"use client";

export const dynamic = "force-dynamic";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { Card, Button, EmptyState, Skeleton, Input, ConfirmDialog } from "@/components/ui";
import { Header } from "@/components/header";

type Elder = {
  id: string;
  name: string;
  photo_url: string | null;
  date_of_birth: string | null;
  created_by: string;
};

type OnboardingStep = "welcome" | "elder" | "checkin" | "medication" | "contact" | "complete";

export default function DashboardPage() {
  const router = useRouter();
  const supabase = createClient();
  const [elders, setElders] = useState<Elder[]>([]);
  const [userName, setUserName] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [newName, setNewName] = useState("");
  const [newDob, setNewDob] = useState("");
  const [creating, setCreating] = useState(false);
  const [onboardingStep, setOnboardingStep] = useState<OnboardingStep>("welcome");
  const [onboardingComplete, setOnboardingComplete] = useState(false);
  const [confirmDialog, setConfirmDialog] = useState<{
    open: boolean;
    title: string;
    message: string;
    onConfirm: () => void;
  }>({ open: false, title: "", message: "", onConfirm: () => {} });
  const [toast, setToast] = useState<{ message: string; type: "success" | "error" } | null>(null);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [deletingElderId, setDeletingElderId] = useState<string | null>(null);

  async function loadData() {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      router.push("/login");
      return;
    }
    setCurrentUserId(user.id);

    const { data: owned } = (await supabase
      .from("elders")
      .select("*")
      .eq("created_by", user.id)
      .order("created_at", { ascending: false })) as { data: Elder[] | null };

    const { data: familyLinks } = (await supabase
      .from("family_members")
      .select("elder_id")
      .eq("user_id", user.id)) as { data: { elder_id: string }[] | null };

    let elderList = owned ?? [];
    if (familyLinks) {
      const knownIds = new Set(elderList.map((e) => e.id));
      const newIds = familyLinks
        .map((f) => f.elder_id)
        .filter((id) => !knownIds.has(id));
      if (newIds.length > 0) {
        const { data: extra } = (await supabase
          .from("elders")
          .select("*")
          .in("id", newIds)) as { data: Elder[] | null };
        elderList = [...elderList, ...(extra ?? [])];
      }
    }
    setElders(elderList);
    setUserName(user.email ?? null);
    setLoading(false);

    // Auto-advance onboarding based on existing data
    if (elders.length === 0 && onboardingStep === "welcome") {
      setOnboardingStep("elder");
    } else if (elders.length > 0 && onboardingStep === "elder") {
      setOnboardingStep("checkin");
    }
  }

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadData();
  }, []);

  async function createElder(e: React.FormEvent) {
    e.preventDefault();
    setCreating(true);
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;

    const { data, error } = await supabase
      .from("elders")
      .insert({
        name: newName,
        date_of_birth: newDob || null,
        created_by: user.id,
      })
      .select()
      .single();

    if (error) {
      setCreating(false);
      return;
    }

    await supabase.from("family_members").insert({
      elder_id: data.id,
      user_id: user.id,
      role: "admin",
    });

    setNewName("");
    setNewDob("");
    setCreating(false);
    setOnboardingStep("checkin");
    loadData();
  }

  async function deleteElder(elderId: string) {
    setDeletingElderId(elderId);
    const { error } = await supabase.from("elders").delete().eq("id", elderId);
    if (error) {
      setDeletingElderId(null);
      showToast(error.message, "error");
      return;
    }
    setConfirmDialog({ open: false, title: "", message: "", onConfirm: () => {} });
    setDeletingElderId(null);
    // Small delay so dialog closes smoothly before reload
    setTimeout(() => {
      loadData();
      showToast("Loved one removed");
    }, 300);
  }

  function skipOnboarding() {
    setOnboardingComplete(true);
    setOnboardingStep("welcome");
  }

  function nextOnboardingStep(step: OnboardingStep) {
    setOnboardingStep(step);
  }

  function showToast(message: string, type: "success" | "error" = "success") {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3000);
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-[var(--background)]">
        <Header />
        <main className="mx-auto max-w-4xl px-4 py-8 space-y-4">
          <Skeleton className="h-8 w-48" />
          <div className="grid gap-4 sm:grid-cols-2">
            <Skeleton className="h-28" />
            <Skeleton className="h-28" />
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[var(--background)]">
      <Header userName={userName} />

      <ConfirmDialog
        open={confirmDialog.open}
        title={confirmDialog.title}
        message={confirmDialog.message}
        confirmLabel="Remove"
        variant="danger"
        onConfirm={() => {
          confirmDialog.onConfirm();
          setConfirmDialog({ open: false, title: "", message: "", onConfirm: () => {} });
        }}
        onCancel={() => setConfirmDialog({ open: false, title: "", message: "", onConfirm: () => {} })}
      />

      {toast && (
        <div className={`animate-slide-up fixed bottom-6 right-6 z-50 flex items-center gap-3 rounded-xl border px-5 py-3 shadow-lg ${
          toast.type === "success"
            ? "bg-emerald-50 dark:bg-emerald-900/40 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200"
            : "bg-red-50 dark:bg-red-900/40 border-red-200 dark:border-red-800 text-red-800 dark:text-red-200"
        }`}>
          <span>{toast.type === "success" ? "✅" : "❌"}</span>
          <p className="text-sm font-medium">{toast.message}</p>
        </div>
      )}

      <main className="mx-auto max-w-4xl px-4 py-8">
        {/* Onboarding Welcome Step */}
        {onboardingStep === "welcome" && !onboardingComplete && (
          <div className="animate-fade-in mb-8">
            <Card className="border-indigo-100 dark:border-indigo-900/50 bg-gradient-to-r from-indigo-50 dark:from-indigo-950/50 to-white dark:to-[var(--card-bg)] p-8 rounded-2xl">
              <div className="flex items-center gap-4 mb-6">
                <div className="flex h-12 w-12 items-center justify-center rounded-full bg-indigo-100 dark:bg-indigo-900/30 text-indigo-600 dark:text-indigo-400 text-2xl">
                  🎉
                </div>
                <div>
                  <h2 className="text-xl font-bold text-[var(--foreground)]">Welcome to CareCircle!</h2>
                  <p className="text-sm text-[var(--muted)]">
                    Let&apos;s set up your care circle in 30 seconds.
                  </p>
                </div>
              </div>
              <div className="space-y-4">
                <div className="flex items-start gap-3">
                  <span className="text-indigo-600 dark:text-indigo-400 font-bold">1</span>
                  <p className="text-sm text-[var(--foreground)]">
                    Add your first loved one (elder family member)
                  </p>
                </div>
                <div className="flex items-start gap-3">
                  <span className="text-indigo-600 dark:text-indigo-400 font-bold">2</span>
                  <p className="text-sm text-[var(--foreground)]">
                    Record their first check-in
                  </p>
                </div>
                <div className="flex items-start gap-3">
                  <span className="text-indigo-600 dark:text-indigo-400 font-bold">3</span>
                  <p className="text-sm text-[var(--foreground)]">
                    Add medications and emergency contacts
                  </p>
                </div>
              </div>
              <div className="flex gap-3 mt-6">
                <Button
                  onClick={() => nextOnboardingStep("elder")}
                  className="flex-1 bg-indigo-600 hover:bg-indigo-700 text-white px-6 py-2.5 rounded-lg text-sm font-semibold transition-colors"
                >
                  Get Started
                </Button>
                <Button
                  variant="ghost"
                  onClick={skipOnboarding}
                  className="flex-1 border-[var(--border)] hover:border-[var(--border-glow)] text-[var(--foreground)] px-6 py-2.5 rounded-lg text-sm font-semibold transition-colors"
                >
                  Skip for now
                </Button>
              </div>
            </Card>
          </div>
        )}

        {/* Onboarding Elder Step */}
        {onboardingStep === "elder" && !onboardingComplete && (
          <div className="animate-fade-in mb-8">
            <Card className="border-indigo-100 dark:border-indigo-900/50 bg-gradient-to-r from-indigo-50 dark:from-indigo-950/50 to-white dark:to-[var(--card-bg)] p-8 rounded-2xl">
              <div className="flex items-center gap-4 mb-6">
                <div className="flex h-12 w-12 items-center justify-center rounded-full bg-indigo-100 dark:bg-indigo-900/30 text-indigo-600 dark:text-indigo-400 text-2xl">
                  1️⃣
                </div>
                <div>
                  <h2 className="text-xl font-bold text-[var(--foreground)]">Add Your First Loved One</h2>
                  <p className="text-sm text-[var(--muted)]">
                    Create a profile for the elder you want to care for.
                  </p>
                </div>
              </div>
              <form onSubmit={createElder} className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <Input
                    label="Name"
                    type="text"
                    required
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    placeholder="e.g. Mom, Dad"
                  />
                  <Input
                    label="Date of birth (optional)"
                    type="date"
                    value={newDob}
                    onChange={(e) => setNewDob(e.target.value)}
                  />
                </div>
                <div className="flex gap-3">
                  <Button type="submit" disabled={creating} size="md" className="flex-1 bg-indigo-600 hover:bg-indigo-700 text-white">
                    {creating ? "Saving..." : "Save & Continue"}
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => nextOnboardingStep("checkin")}
                    size="md"
                  >
                    Skip
                  </Button>
                </div>
              </form>
            </Card>
          </div>
        )}

        {/* Onboarding Check-in Step */}
        {onboardingStep === "checkin" && !onboardingComplete && elders.length > 0 && (
          <div className="animate-fade-in mb-8">
            <Card className="border-emerald-100 dark:border-emerald-900/50 bg-gradient-to-r from-emerald-50 dark:from-emerald-900/50 to-white dark:to-[var(--card-bg)] p-8 rounded-2xl">
              <div className="flex items-center gap-4 mb-6">
                <div className="flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 dark:bg-emerald-900/30 text-emerald-600 dark:text-emerald-400 text-2xl">
                  2️⃣
                </div>
                <div>
                  <h2 className="text-xl font-bold text-[var(--foreground)]">Record a Check-in</h2>
                  <p className="text-sm text-[var(--muted)]">
                    Let family know how your loved one is doing today.
                  </p>
                </div>
              </div>
              <div className="flex gap-3">
                <Button
                  onClick={() => router.push(`/elders/${elders[0].id}`)}
                  className="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white px-6 py-3 rounded-lg text-sm font-semibold transition-colors"
                >
                  Go to Check-ins
                </Button>
                <Button
                  variant="ghost"
                  onClick={() => nextOnboardingStep("medication")}
                  size="md"
                >
                  Skip
                </Button>
              </div>
            </Card>
          </div>
        )}

        {/* Onboarding Medication Step */}
        {onboardingStep === "medication" && !onboardingComplete && elders.length > 0 && (
          <div className="animate-fade-in mb-8">
            <Card className="border-amber-100 dark:border-amber-900/50 bg-gradient-to-r from-amber-50 dark:from-amber-900/50 to-white dark:to-[var(--card-bg)] p-8 rounded-2xl">
              <div className="flex items-center gap-4 mb-6">
                <div className="flex h-12 w-12 items-center justify-center rounded-full bg-amber-100 dark:bg-amber-900/30 text-amber-600 dark:text-amber-400 text-2xl">
                  3️⃣
                </div>
                <div>
                  <h2 className="text-xl font-bold text-[var(--foreground)]">Add Medications</h2>
                  <p className="text-sm text-[var(--muted)]">
                    Track medications and schedules for your loved one.
                  </p>
                </div>
              </div>
              <div className="flex gap-3">
                <Button
                  onClick={() => router.push(`/elders/${elders[0].id}`)}
                  className="flex-1 bg-amber-600 hover:bg-amber-700 text-white px-6 py-3 rounded-lg text-sm font-semibold transition-colors"
                >
                  Go to Medications
                </Button>
                <Button
                  variant="ghost"
                  onClick={() => nextOnboardingStep("contact")}
                  size="md"
                >
                  Skip
                </Button>
              </div>
            </Card>
          </div>
        )}

        {/* Onboarding Contact Step */}
        {onboardingStep === "contact" && !onboardingComplete && elders.length > 0 && (
          <div className="animate-fade-in mb-8">
            <Card className="border-rose-100 dark:border-rose-900/50 bg-gradient-to-r from-rose-50 dark:from-rose-900/50 to-white dark:to-[var(--card-bg)] p-8 rounded-2xl">
              <div className="flex items-center gap-4 mb-6">
                <div className="flex h-12 w-12 items-center justify-center rounded-full bg-rose-100 dark:bg-rose-900/30 text-rose-600 dark:text-rose-400 text-2xl">
                  4️⃣
                </div>
                <div>
                  <h2 className="text-xl font-bold text-[var(--foreground)]">Add Emergency Contacts</h2>
                  <p className="text-sm text-[var(--muted)]">
                    Add important phone numbers for quick access during emergencies.
                  </p>
                </div>
              </div>
              <div className="flex gap-3">
                <Button
                  onClick={() => router.push(`/elders/${elders[0].id}`)}
                  className="flex-1 bg-rose-600 hover:bg-rose-700 text-white px-6 py-3 rounded-lg text-sm font-semibold transition-colors"
                >
                  Go to Contacts
                </Button>
                <Button
                  variant="ghost"
                  onClick={() => setOnboardingComplete(true)}
                  size="md"
                >
                  Finish Setup
                </Button>
              </div>
            </Card>
          </div>
        )}

        {/* Onboarding Complete */}
        {onboardingStep === "complete" && !onboardingComplete && (
          <div className="animate-fade-in mb-8">
            <Card className="border-emerald-100 dark:border-emerald-900/50 bg-gradient-to-r from-emerald-50 dark:from-emerald-900/50 to-white dark:to-[var(--card-bg)] p-8 rounded-2xl text-center">
              <div className="flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100 dark:bg-emerald-900/30 text-emerald-600 dark:text-emerald-400 text-3xl mx-auto mb-4">
                ✅
              </div>
              <h2 className="text-xl font-bold text-[var(--foreground)] mb-2">
                You&apos;re all set!
              </h2>
              <p className="text-sm text-[var(--muted)] mb-6">
                Your care circle is ready. Start adding loved ones and tracking their care.
              </p>
              <Button
                onClick={() => setOnboardingComplete(true)}
                className="bg-emerald-600 hover:bg-emerald-700 text-white px-8 py-2 rounded-lg font-semibold"
              >
                Start Using CareCircle
              </Button>
            </Card>
          </div>
        )}

        {elders.length === 0 && !onboardingStep && !onboardingComplete ? (
          <EmptyState
            icon="👴"
            title="Add your first loved one"
            description="Start by adding an elder family member you want to help care for."
            action={
              <Button onClick={() => setOnboardingStep("elder")}>
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
                </svg>
                Add loved one
              </Button>
            }
          />
        ) : (
          !onboardingComplete && (
            <div className="grid gap-4 sm:grid-cols-2 animate-fade-in">
              {elders.map((elder, i) => (
                <Link
                  key={elder.id}
                  href={`/elders/${elder.id}`}
                  className="animate-slide-up group"
                  style={{ animationDelay: `${i * 80}ms` }}
                >
                  <Card className="group-hover:border-indigo-400 group-hover:shadow-md transition-all duration-200">
                    <div className="flex items-center gap-4">
                      <div className="flex h-14 w-14 items-center justify-center rounded-full bg-gradient-to-br from-indigo-100 dark:from-indigo-900/50 to-purple-100 dark:to-purple-900/50 text-2xl shadow-sm group-hover:scale-105 transition-transform">
                        👤
                      </div>
                      <div className="flex-1 min-w-0">
                        <h3 className="font-semibold text-[var(--foreground)] truncate">
                          {elder.name}
                        </h3>
                        {elder.date_of_birth && (
                          <p className="text-sm text-[var(--muted)]">
                            Born {new Date(elder.date_of_birth).toLocaleDateString()}
                          </p>
                        )}
                      </div>
                      <svg className="w-5 h-5 text-gray-300 dark:text-gray-600 group-hover:text-indigo-400 transition-colors" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
                      </svg>
                      {elder.created_by === currentUserId && (
                        <button
                          onClick={() => {
                            setConfirmDialog({
                              open: true,
                              title: "Remove loved one",
                              message: `Are you sure you want to remove ${elder.name} from your care circle?`,
                              onConfirm: () => deleteElder(elder.id),
                            });
                          }}
                          className="text-sm text-red-500 hover:text-red-700 transition-colors"
                          aria-label={`Remove ${elder.name}`}
                          disabled={deletingElderId === elder.id}
                        >
                          {deletingElderId === elder.id ? "Removing..." : "Remove"}
                        </button>
                      )}
                    </div>
                  </Card>
                </Link>
              ))}
            </div>
          )
        )}
      </main>
    </div>
  );
}
