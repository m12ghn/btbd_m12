export default function Placeholder({ title, desc }: { title: string; desc: string }) {
  return (
    <div className="card">
      <h2>{title}</h2>
      <p className="muted">{desc}</p>
      <p className="small muted">Đang xây dựng.</p>
    </div>
  );
}
