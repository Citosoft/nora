import type { Fact } from "@/types/ui.types";

export function FactList({ facts }: { readonly facts: readonly Fact[] }) {
  return <dl className="facts">{facts.map((fact) => <div key={fact.label}><dt>{fact.label}</dt><dd>{fact.value}</dd></div>)}</dl>;
}
