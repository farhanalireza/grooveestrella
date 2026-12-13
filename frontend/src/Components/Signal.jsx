export default function Signal({ active = false }) {
  return (
    <span aria-hidden="true" className={`groove-signal ${active ? "is-playing" : ""}`}>
      {[6, 14, 9, 24, 16, 8, 13, 5].map((height, i) => (
        <i key={i} style={{ height, animationDelay: `${i * -0.13}s` }} />
      ))}
    </span>
  );
}
