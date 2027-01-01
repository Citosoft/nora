import { Button, Section, Toggle } from "@expo/ui/swift-ui";
import type { ActionSheetOption, OptionsMenuProps } from "@/types/listUi.types";
import { menuSymbols } from "@/config/menuSymbols";
import { NativeMenu } from "./NativeMenu";

const openedBySystem = (): void => undefined;

export function OptionsMenu({ label, title, message, options, disabled = false, style, children }: OptionsMenuProps) {
  const trigger = children(openedBySystem);
  if (disabled) return trigger;
  return (
    <NativeMenu label={label} style={style} trigger={trigger}>
      <Section title={message ?? title}>{options.map((option, index) => <Item key={`${index}:${option.label}`} option={option} />)}</Section>
    </NativeMenu>
  );
}

function Item({ option: { label, icon, selected, destructive, onPress } }: { option: ActionSheetOption }) {
  const symbol = icon && menuSymbols[icon];
  return selected === undefined ? <Button label={label} systemImage={symbol} role={destructive ? "destructive" : undefined} onPress={onPress} />
    : <Toggle label={label} systemImage={symbol} isOn={selected} onIsOnChange={onPress} />;
}
