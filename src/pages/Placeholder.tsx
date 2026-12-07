import PageHead from '../components/PageHead';
import EmptyState from '../components/EmptyState';

export default function Placeholder({ title, desc }: { title: string; desc: string }) {
  return (
    <div>
      <PageHead eyebrow={`BTBD Kho · ${title}`} title={title} sub={desc} />
      <EmptyState title="Đang xây dựng">Tab này sẽ được làm ở các bước tiếp theo.</EmptyState>
    </div>
  );
}
