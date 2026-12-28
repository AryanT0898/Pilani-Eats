"use client";

import type { Session } from "@supabase/supabase-js";
import { createContext, useContext, useEffect, useState } from "react";
import { useLoad } from "./hooks";
import { isConfigured, must, supabase } from "./supabase";
import type { Profile, Role } from "./types";

type Value = {
  ready: boolean;
  userId: string | null;
  profile: Profile | null;
  canOrder: boolean;
  error?: string;
  reload: () => void;
};
const Ctx = createContext<Value>({ ready: false, userId: null, profile: null, canOrder: false, reload: () => {} });
export const useSession = () => useContext(Ctx);

export const homeFor = (role: Role) => ({ OWNER: "/owner", RIDER: "/rider", ADMIN: "/admin", USER: "/food", GUEST: "/" })[role];

export function SessionProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null | undefined>(isConfigured ? undefined : null);
  useEffect(() => {
    if (!isConfigured) return;
    const { data } = supabase.auth.onAuthStateChange((_event, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  const userId = session?.user.id ?? null;
  const { data, error, reload } = useLoad(userId, async () => {
    const [profile, settings] = await Promise.all([
      supabase.from("profiles").select("*").eq("id", userId!).maybeSingle(),
      supabase.from("app_settings").select("student_domain").single(),
    ]);
    if (profile.error) throw new Error(profile.error.message);
    return { profile: profile.data as Profile | null, domain: must(settings).student_domain as string };
  });

  const profile = data?.profile ?? null;
  return (
    <Ctx
      value={{
        ready: session === null || Boolean(data) || Boolean(error),
        userId,
        profile,
        canOrder: Boolean(profile && profile.email.split("@")[1] === data?.domain),
        error,
        reload,
      }}
    >
      {children}
    </Ctx>
  );
}

/** Sends the person to Google and brings them back to where they were. */
export async function signIn(next?: string) {
  if (next) sessionStorage.setItem("next", next);
  const { error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: `${location.origin}/login`, queryParams: { prompt: "select_account" } },
  });
  if (error) throw error;
}
