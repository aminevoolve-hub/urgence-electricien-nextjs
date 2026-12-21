import Link from "next/link";

export default function Forbidden() {
  return (
    <main className="grid min-h-dvh place-items-center p-6 text-center">
      <div>
        <h1 className="text-3xl font-semibold">Accès refusé</h1>
        <p className="mt-2 text-muted">Votre rôle ne permet pas d&apos;ouvrir cette page.</p>
        <Link href="/" className="mt-6 inline-block text-sm font-medium underline">Retour</Link>
      </div>
    </main>
  );
}
