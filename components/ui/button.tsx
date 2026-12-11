import type { ButtonHTMLAttributes } from "react";

type ButtonVariant = "primary" | "secondary" | "ghost";

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
};

const variants: Record<ButtonVariant, string> = {
  primary:
    "bg-[#202124] text-white hover:bg-[#34363a] dark:bg-[#f1f2f4] dark:text-[#17181a] dark:hover:bg-white",
  secondary:
    "border border-[#dfe2e6] bg-white text-[#34373b] hover:bg-[#f7f8fa] dark:border-[#34373b] dark:bg-[#1b1d20] dark:text-[#e5e7eb] dark:hover:bg-[#24272b]",
  ghost:
    "text-[#575b62] hover:bg-[#f0f1f3] dark:text-[#c0c4ca] dark:hover:bg-[#25282c]",
};

export function Button({
  className = "",
  variant = "secondary",
  type = "button",
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={`inline-flex min-h-9 items-center justify-center gap-2 rounded-md px-3 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-45 dark:focus-visible:ring-offset-[#111315] ${variants[variant]} ${className}`}
      {...props}
    />
  );
}
