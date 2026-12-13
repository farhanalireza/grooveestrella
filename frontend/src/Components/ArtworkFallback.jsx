// Local sleeve design for missing or slow artwork. The title seeds the ink colour.
export default function ArtworkFallback({ title, portrait = false }) {
  const hash = [...title].reduce((n, char) => (n * 31 + char.codePointAt(0)) >>> 0, 0);
  return (
    <span aria-hidden="true" className="groove-sleeve" style={{ "--ink": `${hash % 360}deg` }}>
      {portrait ? title.split(" ").slice(0, 2).map(word => word[0]).join("") : <i />}
    </span>
  );
}
