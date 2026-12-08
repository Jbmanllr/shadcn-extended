import { FamilySection } from "../../family-section"
import { AiElementsAgentSection } from "./ai-elements-agent"
import { AiElementsChatSection } from "./ai-elements-chat"
import { AiElementsDevSection } from "./ai-elements-dev"
import { AiPrimitivesSection } from "./primitives-section"

export default function AiFamilyPage() {
  return (
    <div className="flex min-w-0 flex-col gap-10">
      <AiPrimitivesSection />

      <FamilySection
        id="ai-elements"
        title="Composed AI Elements (Base UI)"
        count={21}
        layout="stack"
        description="Official shadcn/ui Base UI AI Elements composition patterns built strictly from installed stock primitives with zero Radix, motion, or third-party AI SDK runtime dependencies."
      >
        <AiElementsChatSection />
        <AiElementsAgentSection />
        <AiElementsDevSection />
      </FamilySection>
    </div>
  )
}
