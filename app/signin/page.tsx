"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { api, errText } from "@/frontend/api";
import { logo } from "@/frontend/data";
import { googleConfigured, googleSignIn } from "@/frontend/enoki";
import { demoSignIn, loadMe, takeReturnTo, useMe } from "@/frontend/session";

type State = "ask" | "loading" | "failed";

export default function SignIn() {
  const router = useRouter();
  const me = useMe();
  const [state, setState] = useState<State>("ask");
  const [error, setError] = useState("");
  const [googleReady, setGoogleReady] = useState<boolean>(() => googleConfigured());
  useEffect(() => {
    api.health()
      .then((h) => setGoogleReady(h.configured.enokiPublic && h.configured.googleClient && googleConfigured()))
      .catch(() => {});
  }, []);
  useEffect(() => {
    if (me) router.replace(me.user.settings?.onboardingCompleted ? (takeReturnTo() ?? "/dashboard") : "/onboarding");
  }, [me, router]);

  const finish = async () => {
    const fresh = await loadMe(true);
    router.push(fresh && !fresh.user.settings?.onboardingCompleted ? "/onboarding" : (takeReturnTo() ?? "/dashboard"));
  };
  const goGoogle = async () => {
    setState("loading");
    setError("");
    try {
      await googleSignIn();
      await finish();
    } catch (e) {
      setError(errText(e, "The connection to Google dropped. Try again."));
      setState("failed");
    }
  };
  const goDemo = async () => {
    setState("loading");
    setError("");
    try {
      await demoSignIn();
      await finish();
    } catch (e) {
      setError(errText(e, "Demo sign-in did not finish. Try again."));
      setState("failed");
    }
  };
  return (
    <main className="signpage">
      <div className="gate">
        <img src={logo} alt="" />
        <h3>{state === "failed" ? "Sign-in didn’t finish" : state === "loading" ? "Signing you in" : "Start your first pledge"}</h3>
        {state === "loading" ? <div className="spin" /> : (
          <>
            <p>{state === "failed" ? error : "Sign in to choose a book. A Google popup may appear, and a code may be emailed to you to enter in it."}</p>
            {googleReady ? (
              <button className="go" onClick={() => void goGoogle()}>{state === "failed" ? "Retry" : "Continue with Google"} <i>→</i></button>
            ) : (
              <p>Google sign-in is not configured on this deployment. The demo entry below still works.</p>
            )}
            <button className="alt" onClick={() => void goDemo()}>Try the demo instead</button>
            <p><small>Demo uses test money only. Test money is fake, it has no real value.</small></p>
          </>
        )}
        <Link href="/">Back to the landing page</Link>
      </div>
    </main>
  );
}
