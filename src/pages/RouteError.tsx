/**
 * Shown instead of the router's "Unexpected Application Error!" when a page breaks while drawing,
 * or its code fails to load (after a new version went out, for example): a reload fixes most.
 */
export function RouteError() {
  return (
    <main className="grid min-h-dvh place-items-center bg-desk p-4">
      <section className="sheet w-full max-w-md px-6 py-8 sm:px-8" aria-labelledby="route-error-title">
        <h1 id="route-error-title" className="text-[2rem]">
          This page did not open
        </h1>
        <p className="mt-2 text-graphite-soft">
          Something went wrong while showing it. Reload the page; if it happens again, start from the quiz
          list.
        </p>
        <div className="mt-5 flex flex-wrap gap-2">
          <button type="button" className="btn btn-primary" onClick={() => window.location.reload()}>
            Reload the page
          </button>
          <a href="/quizzes" className="btn btn-secondary">
            All quizzes
          </a>
        </div>
      </section>
    </main>
  );
}
