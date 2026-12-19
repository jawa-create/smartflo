import Image from "next/image";
import { GoogleSignIn } from "./google-sign-in";
import { LoginForm } from "./login-form";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const { next } = await searchParams;
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center px-6 py-10">
      <header className="mb-7 text-center">
        <Image src="/icon.svg" alt="" width={80} height={80} className="mx-auto" priority />
        <h1 className="mt-5 text-3xl font-bold tracking-tight text-[var(--foreground)]">SmartFlo</h1>
        <p className="mt-2 text-sm text-[var(--muted)]">Sign in to your workspace</p>
      </header>
      <LoginForm next={next ?? "/"} />
      {process.env.GOOGLE_CLIENT_ID && (
        <GoogleSignIn clientId={process.env.GOOGLE_CLIENT_ID} next={next ?? "/"} />
      )}
    </main>
  );
}
