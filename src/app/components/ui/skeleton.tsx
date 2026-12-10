import { cn } from "./utils";

function Skeleton({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="skeleton"
      className={cn("bg-accent rounded-md animate-shimmer", className)}
      style={{
        backgroundImage:
          'linear-gradient(90deg, transparent 0%, rgba(47,93,80,0.04) 50%, transparent 100%)',
        backgroundSize: '200% 100%',
      }}
      {...props}
    />
  );
}

export { Skeleton };
