// aether-flow-hero-demo.tsx — example of the Aether Flow background (not used by any page)
// Owner: Whole team (shared)

import AetherFlowBackground from '@/components/ui/aether-flow-hero';

export default function DemoOne() {
  return (
    <main className="relative h-screen w-full overflow-hidden">
      <AetherFlowBackground theme="dark" className="absolute inset-0" />
    </main>
  );
}
