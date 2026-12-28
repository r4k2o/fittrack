import { Button, Sheet } from '../../ui/kit'
import { ReorderList, type ReorderItem } from '../../ui/Reorder'

/** The exercises of a workout as a short list to drag into order. Every move counts right away. */
export function ReorderSheet({ open, items, onOrder, onClose }: { open: boolean; items: readonly ReorderItem[]; onOrder: (ids: string[]) => void; onClose: () => void }) {
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Neu anordnen"
      footer={
        <Button block size="lg" onClick={onClose}>
          Fertig
        </Button>
      }
    >
      <ReorderList items={items} onOrder={onOrder} />
    </Sheet>
  )
}
