import type { SVGProps } from "react"

interface IconProps extends SVGProps<SVGSVGElement> {
  size?: number
  label?: string
}

function base(size: number | undefined, props: IconProps) {
  return {
    width: size ?? 20,
    height: size ?? 20,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.5,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": !props.label,
    role: props.label ? "img" : undefined,
    ...props,
  }
}

export function SearchIcon({ size, label, ...props }: IconProps) {
  return (
    <svg {...base(size, props)} aria-label={label}>
      <circle cx="11" cy="11" r="7" />
      <path d="m21 21-4.35-4.35" />
    </svg>
  )
}

export function UserIcon({ size, label, ...props }: IconProps) {
  return (
    <svg {...base(size, props)} aria-label={label}>
      <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
      <circle cx="12" cy="7" r="4" />
    </svg>
  )
}

export function BagIcon({ size, label, ...props }: IconProps) {
  return (
    <svg {...base(size, props)} aria-label={label}>
      <path d="M6 8h12l1 13H5L6 8Z" />
      <path d="M9 10V6a3 3 0 0 1 6 0v4" />
    </svg>
  )
}

export function MenuIcon({ size, label, ...props }: IconProps) {
  return (
    <svg {...base(size, props)} aria-label={label}>
      <path d="M3 6h18M3 12h18M3 18h18" />
    </svg>
  )
}

export function CloseIcon({ size, label, ...props }: IconProps) {
  return (
    <svg {...base(size, props)} aria-label={label}>
      <path d="M5 5l14 14M19 5 5 19" />
    </svg>
  )
}

export function ChevronDownIcon({ size, label, ...props }: IconProps) {
  return (
    <svg {...base(size, props)} aria-label={label}>
      <path d="m6 9 6 6 6-6" />
    </svg>
  )
}

export function HeartIcon({
  size,
  filled = false,
  label,
  ...props
}: IconProps & { filled?: boolean }) {
  return (
    <svg {...base(size, props)} aria-label={label} fill={filled ? "currentColor" : "none"}>
      <path d="M12 20.5s-7.5-4.7-9.3-9.2C1.2 7.4 3.6 4 7 4c2.2 0 4 1.3 5 3 1-1.7 2.8-3 5-3 3.4 0 5.8 3.4 4.3 7.3-1.8 4.5-9.3 9.2-9.3 9.2Z" />
    </svg>
  )
}

export function ArrowRightIcon({ size, label, ...props }: IconProps) {
  return (
    <svg {...base(size, props)} aria-label={label} className={`arrow ${props.className ?? ""}`}>
      <path d="M4 12h16m-6-6 6 6-6 6" />
    </svg>
  )
}

export function PlusIcon({ size, label, ...props }: IconProps) {
  return (
    <svg {...base(size, props)} aria-label={label}>
      <path d="M12 5v14M5 12h14" />
    </svg>
  )
}

export function MinusIcon({ size, label, ...props }: IconProps) {
  return (
    <svg {...base(size, props)} aria-label={label}>
      <path d="M5 12h14" />
    </svg>
  )
}

export function TrashIcon({ size, label, ...props }: IconProps) {
  return (
    <svg {...base(size, props)} aria-label={label}>
      <path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" />
    </svg>
  )
}

export function CheckIcon({ size, label, ...props }: IconProps) {
  return (
    <svg {...base(size, props)} aria-label={label}>
      <path d="m4 12.5 5.5 5.5L20 7" />
    </svg>
  )
}

export function TruckIcon({ size, label, ...props }: IconProps) {
  return (
    <svg {...base(size, props)} aria-label={label}>
      <path d="M1 5h13v11H1zM14 9h4l4 4v3h-8z" />
      <circle cx="5.5" cy="18.5" r="1.8" />
      <circle cx="17.5" cy="18.5" r="1.8" />
    </svg>
  )
}

export function ReturnIcon({ size, label, ...props }: IconProps) {
  return (
    <svg {...base(size, props)} aria-label={label}>
      <path d="M9 14 4 9l5-5" />
      <path d="M4 9h11a5 5 0 0 1 0 10h-3" />
    </svg>
  )
}

export function EyeIcon({ size, label, ...props }: IconProps) {
  return (
    <svg {...base(size, props)} aria-label={label}>
      <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  )
}

export function EyeOffIcon({ size, label, ...props }: IconProps) {
  return (
    <svg {...base(size, props)} aria-label={label}>
      <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94" />
      <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19" />
      <path d="M14.12 14.12a3 3 0 1 1-4.24-4.24" />
      <line x1="1" y1="1" x2="23" y2="23" />
    </svg>
  )
}

/* ---- Social ---- */

export function InstagramIcon({ size, label, ...props }: IconProps) {
  return (
    <svg {...base(size, props)} aria-label={label}>
      <rect x="2.5" y="2.5" width="19" height="19" rx="5" />
      <circle cx="12" cy="12" r="4.2" />
      <circle cx="17.4" cy="6.6" r="0.6" fill="currentColor" stroke="none" />
    </svg>
  )
}

export function FacebookIcon({ size, label, ...props }: IconProps) {
  return (
    <svg {...base(size, props)} aria-label={label}>
      <path d="M15 3h-2.5A3.5 3.5 0 0 0 9 6.5V9H6v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h2Z" />
    </svg>
  )
}

export function PinterestIcon({ size, label, ...props }: IconProps) {
  return (
    <svg {...base(size, props)} aria-label={label}>
      <circle cx="12" cy="12" r="9.5" />
      <path d="M9.5 20.5c.7-2.4 1.6-6 1.6-6M11.1 14.5A3.1 3.1 0 1 1 15 11a3.3 3.3 0 0 1-3.4 3.5 2.4 2.4 0 0 1-2-1" />
    </svg>
  )
}

export function GoogleIcon({ size = 18 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      aria-hidden="true"
      focusable="false"
    >
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47a5.57 5.57 0 0 1-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09A11.99 11.99 0 0 0 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.27 14.29A7.2 7.2 0 0 1 4.89 12c0-.8.14-1.57.38-2.29V6.62H1.29a12 12 0 0 0 0 10.76l3.98-3.09Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.69 1.29 6.62l3.98 3.09C6.22 6.86 8.87 4.75 12 4.75Z"
      />
    </svg>
  )
}
