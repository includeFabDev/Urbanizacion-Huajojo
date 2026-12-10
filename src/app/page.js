import Link from "next/link";

export default function Home() {
  return (
    <main className="min-h-screen overflow-hidden bg-[#FAFAF7]">
      <header className="relative z-10 mx-auto flex max-w-7xl items-center justify-between gap-4 px-5 py-5 sm:px-8">
        <Link className="flex items-center gap-3 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand" href="/">
          <span aria-hidden="true" className="grid size-10 place-items-center rounded-xl bg-emerald-900 text-white shadow-sm">
            <svg className="size-6" fill="none" viewBox="0 0 24 24">
              <path d="M3 10.5 12 4l9 6.5v9a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 19.5v-9Z" stroke="currentColor" strokeLinejoin="round" strokeWidth="1.7" />
              <path d="M9 21v-7h6v7" stroke="currentColor" strokeLinecap="round" strokeWidth="1.7" />
            </svg>
          </span>
          <span className="text-sm font-bold tracking-tight text-slate-900 sm:text-base">Urbanización Huajojó</span>
        </Link>
        <Link className="rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 shadow-sm transition hover:border-emerald-700 hover:text-emerald-800" href="/login">
          Acceso administrativo
        </Link>
      </header>

      <section className="relative isolate mx-auto grid min-h-[min(74vh,760px)] max-w-7xl items-center gap-10 px-5 py-12 sm:px-8 lg:grid-cols-[1.05fr_0.95fr] lg:py-20">
        <div aria-hidden="true" className="pointer-events-none absolute -right-36 -top-20 -z-10 size-[34rem] rounded-full bg-emerald-100/70 blur-3xl" />
        <div className="max-w-2xl">
          <p className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-white/80 px-3 py-1.5 text-xs font-bold uppercase tracking-[0.14em] text-emerald-900">
            <span aria-hidden="true" className="size-2 rounded-full bg-emerald-600" />
            Trinidad · Beni · Bolivia
          </p>
          <h1 className="mt-6 text-4xl font-bold leading-[1.08] tracking-tight text-slate-950 sm:text-6xl">
            Un lugar para empezar tu próximo capítulo.
          </h1>
          <p className="mt-6 max-w-xl text-base leading-7 text-slate-600 sm:text-lg sm:leading-8">
            Explora los lotes con habilitación comercial confirmada, consulta sus medidas y revisa los planos oficiales de la urbanización.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-emerald-800 px-5 py-3 text-sm font-bold text-white shadow-lg shadow-emerald-900/15 transition hover:-translate-y-0.5 hover:bg-emerald-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-800" href="/lotes">
              Explorar lotes disponibles
              <span aria-hidden="true">→</span>
            </Link>
            <Link className="inline-flex min-h-12 items-center justify-center rounded-xl border border-slate-200 bg-white/85 px-5 py-3 text-sm font-bold text-slate-800 transition hover:border-emerald-700 hover:text-emerald-800" href="/lotes#planos">
              Consultar planos oficiales
            </Link>
          </div>
          <p className="mt-5 text-xs text-slate-500">La disponibilidad publicada depende de la habilitación comercial registrada.</p>
        </div>

        <div className="relative mx-auto w-full max-w-xl">
          <div aria-hidden="true" className="absolute -inset-4 rotate-2 rounded-[2rem] bg-emerald-200/60" />
          <div className="relative overflow-hidden rounded-[1.75rem] bg-gradient-to-br from-emerald-950 via-emerald-800 to-emerald-700 p-6 text-white shadow-2xl shadow-emerald-950/20 sm:p-8">
            <div aria-hidden="true" className="absolute -right-16 -top-16 size-64 rounded-full border border-white/10" />
            <div aria-hidden="true" className="absolute -right-6 -top-6 size-44 rounded-full border border-white/10" />
            <div className="relative flex min-h-72 flex-col justify-between sm:min-h-80">
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.18em] text-emerald-100">Urbanización Huajojó</p>
                <h2 className="mt-3 max-w-sm text-2xl font-bold leading-tight sm:text-3xl">Consulta los manzanos y sus planos oficiales.</h2>
              </div>
              <div className="flex flex-wrap justify-end gap-2 self-end">
                {["M-A", "M-B", "M-C", "M-D"].map((block) => (
                  <div
                    className="grid h-12 min-w-20 place-items-center rounded-lg border border-white/30 bg-white/10 px-4 text-sm font-bold shadow-sm"
                    key={block}
                  >
                    {block}
                  </div>
                ))}
              </div>
              <p className="text-right text-xs text-emerald-100/80">Consulta la distribución exacta en las láminas oficiales.</p>
              <div className="relative flex items-center justify-between border-t border-white/20 pt-4 text-xs text-emerald-50">
                <span>Planos oficiales · láminas 1–3</span>
                <span className="rounded-full bg-white/15 px-3 py-1">Ver catálogo ↗</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto grid max-w-7xl gap-4 px-5 pb-12 sm:grid-cols-3 sm:px-8">
        <Feature title="Disponibilidad clara" text="Consulta lotes habilitados para la venta en el catálogo público." icon="check" />
        <Feature title="Medidas y características" text="Revisa superficies y colindancias registradas para cada lote." icon="measure" />
        <Feature title="Planos oficiales" text="Explora la distribución de manzanos y las láminas de referencia." icon="map" />
      </section>
    </main>
  );
}

function Feature({ title, text, icon }) {
  const paths = {
    check: <path d="m5 12 4 4L19 6" />,
    measure: <path d="M4 17 17 4l3 3L7 20H4v-3ZM9 12l3 3m0-7 3 3" />,
    map: <path d="m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3V6Zm6-3v15m6-12v15" />,
  };
  return (
    <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md sm:p-6">
      <span aria-hidden="true" className="grid size-10 place-items-center rounded-xl bg-emerald-50 text-emerald-800">
        <svg className="size-5" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" viewBox="0 0 24 24">
          {paths[icon]}
        </svg>
      </span>
      <h2 className="mt-4 font-bold text-slate-900">{title}</h2>
      <p className="mt-2 text-sm leading-6 text-slate-600">{text}</p>
    </article>
  );
}
