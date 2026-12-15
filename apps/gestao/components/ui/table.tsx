import { cn } from "@/lib/utils";

export function Table({
  className,
  ref,
  ...props
}: React.ComponentProps<"table"> & { ref?: React.Ref<HTMLTableElement> }) {
  return <table ref={ref} className={cn("w-full caption-bottom text-sm", className)} {...props} />;
}

export function TableHeader({
  className,
  ref,
  ...props
}: React.ComponentProps<"thead"> & { ref?: React.Ref<HTMLTableSectionElement> }) {
  return <thead ref={ref} className={cn("sticky top-0 bg-card [&_tr]:border-b [&_tr]:border-border", className)} {...props} />;
}

export function TableBody({
  className,
  ref,
  ...props
}: React.ComponentProps<"tbody"> & { ref?: React.Ref<HTMLTableSectionElement> }) {
  return (
    <tbody
      ref={ref}
      className={cn("[&_tr]:border-b [&_tr]:border-border [&_tr:hover]:bg-muted/60 [&_tr:last-child]:border-0", className)}
      {...props}
    />
  );
}

export function TableRow({
  className,
  ref,
  ...props
}: React.ComponentProps<"tr"> & { ref?: React.Ref<HTMLTableRowElement> }) {
  return <tr ref={ref} className={cn("transition-colors", className)} {...props} />;
}

export function TableHead({
  className,
  ref,
  ...props
}: React.ComponentProps<"th"> & { ref?: React.Ref<HTMLTableCellElement> }) {
  return (
    <th
      ref={ref}
      className={cn("h-11 whitespace-nowrap px-4 text-left align-middle text-sm font-semibold text-muted-foreground", className)}
      {...props}
    />
  );
}

export function TableCell({
  className,
  ref,
  ...props
}: React.ComponentProps<"td"> & { ref?: React.Ref<HTMLTableCellElement> }) {
  return <td ref={ref} className={cn("whitespace-nowrap px-4 py-3 align-middle", className)} {...props} />;
}

export function TableCaption({
  className,
  ref,
  ...props
}: React.ComponentProps<"caption"> & { ref?: React.Ref<HTMLTableCaptionElement> }) {
  return <caption ref={ref} className={cn("sr-only", className)} {...props} />;
}
