import { Shield } from "lucide-react";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";

type AnonymousModeToggleProps = {
  id: string;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  disabled?: boolean;
  className?: string;
};

export function AnonymousModeToggle({
  id,
  checked,
  onCheckedChange,
  disabled = false,
  className,
}: AnonymousModeToggleProps) {
  return (
    <div
      className={cn(
        "inline-flex max-w-full items-center gap-1.5 rounded-full border border-destructive-outline bg-destructive/70 px-2.5 py-1",
        className
      )}
    >
      <Shield className="h-3.5 w-3.5 text-destructive" aria-hidden />
      <Label
        htmlFor={id}
        className="min-w-0 cursor-pointer truncate text-[10px] font-bold uppercase tracking-widest text-destructive"
      >
        <span className="hidden sm:inline">Anonymous mode</span>
        <span className="sm:hidden">Anon</span>
      </Label>
      <Switch
        id={id}
        checked={checked}
        onCheckedChange={onCheckedChange}
        disabled={disabled}
        aria-label="Anonymous mode"
      />
    </div>
  );
}
