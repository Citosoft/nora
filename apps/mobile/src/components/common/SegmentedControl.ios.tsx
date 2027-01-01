import { Host, Picker, Text } from "@expo/ui/swift-ui";
import { accessibilityLabel, disabled as disabledModifier, fixedSize, pickerStyle, tag } from "@expo/ui/swift-ui/modifiers";
import type { SegmentedControlProps } from "@/types/listUi.types";

/** Apple's own segmented control. */
export function SegmentedControl<Id extends string>({ label, options, selectedId, onSelect, disabled = false }: SegmentedControlProps<Id>) {
  return (
    <Host matchContents ignoreSafeArea="all">
      <Picker selection={selectedId} onSelectionChange={onSelect} modifiers={[pickerStyle("segmented"), fixedSize(), accessibilityLabel(label), disabledModifier(disabled)]}>
        {options.map(({ id, text }) => <Text key={id} modifiers={[tag(id)]}>{text}</Text>)}
      </Picker>
    </Host>
  );
}
