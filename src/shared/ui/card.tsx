import * as React from "react";
import { cn } from "@/shared/lib/cn";

/* Surface de contenu : bordure hairline, rayon court, aucune ombre lourde. */
export function Card({ className, children, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn("rounded-lg border border-lin-200 bg-white", className)}
      {...props}
    >
      {children}
    </div>
  );
}
