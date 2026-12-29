export default function Loading() {
  return (
    <div style={{ minHeight: "100svh", display: "grid", placeItems: "center" }}>
      <p
        style={{
          fontFamily: "var(--font-serif)",
          letterSpacing: "0.42em",
          textIndent: "0.42em",
          fontSize: 20,
          color: "var(--muted)",
          animation: "pulse-soft 1.4s ease-in-out infinite",
        }}
      >
        VELOUR
      </p>
      <style>{`@keyframes pulse-soft { 50% { opacity: .35 } }`}</style>
    </div>
  )
}
