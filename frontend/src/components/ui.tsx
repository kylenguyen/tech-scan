import type { ButtonHTMLAttributes, JSX, ReactNode } from "react";

export type ButtonVariant = "primary" | "outline" | "ghost";

/** Class string for a native <button> or a <Link> styled as a button. */
export function buttonClass(variant: ButtonVariant = "outline"): string {
  return `ts-btn ts-btn--${variant}`;
}

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: ButtonVariant };

/** The only button in the app. Native <button>, default type "button", default variant "outline". */
export function Button(props: ButtonProps): JSX.Element {
  const { variant = "outline", type = "button", className, ...rest } = props;
  return (
    <button
      type={type}
      className={[buttonClass(variant), className].filter(Boolean).join(" ")}
      {...rest}
    />
  );
}

/** A message on a tile with a rule beside it. "error" is announced at once (role="alert"). */
export function Notice(props: { variant?: "info" | "error"; children: ReactNode }): JSX.Element {
  const { variant = "info", children } = props;
  return (
    <div
      className={variant === "error" ? "ts-notice ts-notice--error" : "ts-notice"}
      role={variant === "error" ? "alert" : undefined}
    >
      {children}
    </div>
  );
}

/** Page title row: optional `before` (breadcrumb), h1, optional subtitle, optional actions on the right. */
export function PageHeader(props: {
  title: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
  before?: ReactNode;
}): JSX.Element {
  return (
    <header className="ts-page-header">
      <div className="ts-page-header-text">
        {props.before}
        <h1 className="ts-page-title">{props.title}</h1>
        {props.subtitle !== undefined ? (
          <p className="ts-page-subtitle">{props.subtitle}</p>
        ) : null}
      </div>
      {props.actions !== undefined ? (
        <div className="ts-page-actions">{props.actions}</div>
      ) : null}
    </header>
  );
}
