const states = ["default", "hover", "focus", "active", "disabled", "loading", "error", "success"] as const;

export function OnboardingPreview() {
  return (
    <section aria-label="Onboarding button states">
      {states.map((state) => (
        <div key={state}>
          <span>{state}</span>
          <button className={`setup-cta is-${state}`} data-state={state} disabled={state === "disabled"}>
            <span>{state === "loading" ? "loading" : state === "success" ? "done" : "next"}</span>
          </button>
        </div>
      ))}
    </section>
  );
}
