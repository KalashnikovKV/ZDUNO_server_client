/**
 * Shown instead of the router's "Unexpected Application Error!" when a page breaks while drawing,
 * or its code fails to load (after a new version went out, for example): a reload fixes most.
 */
export function RouteError() {
  return (
    <main className="entry stage">
      <section className="entry-column" aria-labelledby="route-error-title">
        <h1 id="route-error-title">This page did not open</h1>
        <p className="mt-3 text-lg">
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
