import { Suspense } from "react";
import { AuthForm } from "@/components/auth/auth-form";
import { googleEnabled } from "@/server/auth-config";

export const metadata = { title: "Inscription" };

export default function Page() {
  return (
    <Suspense>
      <AuthForm mode="signup" googleEnabled={googleEnabled} />
    </Suspense>
  );
}
