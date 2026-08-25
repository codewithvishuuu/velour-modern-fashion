import Image from "next/image"
import { existsSync } from "node:fs"
import path from "node:path"

interface EditorialImageProps {
  /** Public path under /public, e.g. "/images/editorial/new-season.jpg" */
  src: string
  alt: string
  sizes?: string
  priority?: boolean
  className?: string
}

/**
 * Editorial image slot. Renders the local image when present, otherwise a
 * quiet neutral placeholder on the approved surface tone so the layout holds
 * until real campaign photography is dropped into /public/images/editorial/.
 */
export default function EditorialImage({
  src,
  alt,
  sizes = "100vw",
  priority = false,
  className = "",
}: EditorialImageProps) {
  const exists = existsSync(path.join(process.cwd(), "public", src))

  if (!exists) {
    return (
      <div className={`editorial-media__placeholder ${className}`} role="img" aria-label={alt}>
        <span className="editorial-media__mark">VELOUR</span>
      </div>
    )
  }

  return (
    <div className={`editorial-media ${className}`}>
      <Image src={src} alt={alt} fill sizes={sizes} priority={priority} style={{ objectFit: "cover" }} />
    </div>
  )
}
