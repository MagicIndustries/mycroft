// MACHINE-OWNED (hodor) — rewritten by regen/update; do not edit.
// Customize in the paired extension file (substitution law).
import { RotateCcw } from 'lucide-react';
import type { ReactNode } from 'react';
import { Button } from '../components/ui/button.js';
import { SectionTitle } from './RecordView.js';

// Owned forever. Where Restore lives: at the bottom of a soft-deleted
// record's view, away from the everyday controls. Restoring a record puts it
// back for the user who owns it, so it is rare and deliberate — and the panel
// says what it will do before offering the button.

export interface DeletedRecordPanelProps {
  description: ReactNode;
  actionLabel: string;
  onRestore: () => void;
  pending?: boolean | undefined;
}

export function DeletedRecordPanelBase({
  description,
  actionLabel,
  onRestore,
  pending = false,
}: DeletedRecordPanelProps) {
  return (
    <div className="mt-4 flex items-center justify-between gap-6 rounded-lg border border-dashed border-border px-6 py-[18px]">
      <div className="flex flex-col gap-1">
        <SectionTitle>Deleted record</SectionTitle>
        <p className="text-[13.5px] leading-relaxed text-muted-foreground">{description}</p>
      </div>
      <Button
        variant="outline"
        className="shrink-0 border-warning text-warning hover:bg-warning/10"
        disabled={pending}
        onClick={onRestore}
      >
        <RotateCcw className="size-4" />
        {actionLabel}
      </Button>
    </div>
  );
}
