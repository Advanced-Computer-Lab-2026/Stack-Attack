// liquid-glass-button-demo.tsx — example of the liquid glass button (not used by any page)
// Owner: Whole team (shared)

import { LiquidButton } from "@/components/ui/liquid-glass-button";

export default function DemoOne() {
  return (
    <>
      <div className="relative h-[200px] w-[800px]">
        <LiquidButton className="absolute top-1/2 left-1/2 z-10 -translate-x-1/2 -translate-y-1/2">
          Liquid Glass
        </LiquidButton>
      </div>
    </>
  );
}
