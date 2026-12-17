export default function AuthLayout({ title, subtitle, footer, children }) {
  return (
    <main className="relative isolate flex min-h-[72vh] items-center justify-center overflow-hidden px-4 py-12">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
        <div className="absolute left-1/2 top-1/2 size-[28rem] -translate-x-1/2 -translate-y-1/2 rounded-full bg-red-200/35 blur-3xl dark:bg-red-950/25" />
      </div>
      <section className="w-full max-w-md rounded-3xl border border-white/80 bg-white/85 p-6 shadow-[0_28px_90px_-42px_rgba(24,24,27,0.28)] ring-1 ring-zinc-900/5 backdrop-blur-xl dark:border-zinc-800/90 dark:bg-zinc-900/85 dark:ring-white/5 sm:p-9">
        <div className="mb-6 text-center">
          <p className="mb-4 text-sm font-bold tracking-tight text-red-600 dark:text-red-400">PinSpace</p>
          <h1 className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-100">{title}</h1>
          <p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-zinc-600 dark:text-zinc-400">{subtitle}</p>
        </div>
        {children}
        {footer && (
          <p className="mt-6 text-center text-sm text-zinc-600 dark:text-zinc-400">{footer}</p>
        )}
      </section>
    </main>
  );
}
