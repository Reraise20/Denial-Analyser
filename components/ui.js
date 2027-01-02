// Shared building blocks and the color meaning used across the app:
// good = in the biller's favor, bad = against, warn = check something first, info = neutral highlight.
export const TEXT = { good: "text-success", bad: "text-danger", warn: "text-warning", info: "text-primary", neutral: "text-on-surface-variant" };
export const BOX = {
  good: "border-success/40 bg-success/10", bad: "border-danger/50 bg-danger/10", warn: "border-warning/40 bg-warning/10",
  info: "border-primary/40 bg-primary/10", neutral: "border-white/20 bg-white/[0.03]",
};

// The size is inline because the Google icon stylesheet sets its own font size.
export function Icon({ name, size = 18, className = "" }) {
  return <span className={`material-symbols-outlined ${className}`} style={{ fontSize: size }} aria-hidden="true">{name}</span>;
}

export function Pill({ tone = "neutral", icon, children }) {
  return <span className={`pill ${BOX[tone]} ${TEXT[tone]}`}>{icon && <Icon name={icon} size={15} />}{children}</span>;
}

export function Card({ title, sub, aside, icon, children }) {
  return (
    <article className="glass-panel flex flex-col gap-gutter-md p-gutter-lg sm:p-gutter-xl">
      {title && (
        <header className="flex flex-wrap items-start justify-between gap-gutter-md">
          <div className="flex min-w-0 flex-[1_1_16rem] flex-col gap-gutter-xs">
            <h3 className="flex items-center gap-gutter-sm font-headline text-headline-md text-cream">{icon && <Icon name={icon} size={20} className="text-primary" />}{title}</h3>
            {sub && <p className="text-body-sm text-on-surface-variant">{sub}</p>}
          </div>
          {aside}
        </header>
      )}
      {children}
    </article>
  );
}

// A highlighted box: the next step, a warning, and so on.
export function Callout({ tone = "info", title, icon, children, ...rest }) {
  return (
    <div className={`flex items-start gap-gutter-md rounded border p-gutter-md ${BOX[tone]}`} {...rest}>
      {icon && <Icon name={icon} size={20} className={TEXT[tone]} />}
      <div className="flex min-w-0 flex-col gap-gutter-xs text-body-sm text-on-surface">
        {title && <span className={`font-label text-label-lg ${TEXT[tone]}`}>{title}</span>}
        {children}
      </div>
    </div>
  );
}

export function Row({ label, children }) {
  return <div className="text-body-md text-on-surface">{label && <span className="font-semibold text-primary">{label}: </span>}{children}</div>;
}

export function Bullets({ items }) {
  return <ul className="flex list-disc flex-col gap-gutter-xs pl-gutter-lg text-body-md text-on-surface marker:text-on-surface-variant">{items.map((x, i) => <li key={i}>{x}</li>)}</ul>;
}

export function ExternalLink({ href, children, className = "text-primary hover:underline" }) {
  return <a href={href} target="_blank" rel="noopener noreferrer" className={className}>{children}</a>;
}

export function Disclosure({ title, note, children, className = "" }) {
  return (
    <details className={`group ${className}`}>
      <summary className="flex cursor-pointer items-center justify-between gap-gutter-sm rounded font-label text-label-lg text-on-surface hover:text-cream">
        <span>{title}{note && <span className="font-normal text-on-surface-variant"> ({note})</span>}</span>
        <Icon name="expand_more" size={20} className="transition-transform group-open:rotate-180" />
      </summary>
      <div className="mt-gutter-md flex flex-col gap-gutter-md">{children}</div>
    </details>
  );
}
