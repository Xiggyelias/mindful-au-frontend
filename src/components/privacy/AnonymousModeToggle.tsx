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
        "inline-flex items-center gap-2 rounded-full border px-2.5 py-1 transition-colors shrink-0",
        checked
          ? "border-destructive-outline bg-destructive-surface text-destructive-on-surface"
          : "border-border bg-card text-foreground",
        className
      )}
    >
      <Shield
        className={cn("h-3.5 w-3.5 shrink-0", checked ? "text-destructive" : "text-muted-foreground")}
        aria-hidden
      />
      <Label
        htmlFor={id}
        className="cursor-pointer whitespace-nowrap text-[11px] font-semibold leading-normal"
      >
        <span className="hidden sm:inline">Anonymous</span>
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
