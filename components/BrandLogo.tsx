interface BrandLogoProps {
  className?: string
}

export default function BrandLogo({ className }: BrandLogoProps) {
  return (
    <span
      className={className ? `brand-logo ${className}` : "brand-logo"}
      aria-hidden="true"
    />
  )
}
