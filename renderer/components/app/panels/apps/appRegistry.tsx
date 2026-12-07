import { defineRegistry } from "@json-render/react";
import { appCatalog } from "@shared/apps/catalog";
import { AppBadge, AppGrid, AppHeading, AppStack, AppTabs, AppText } from "./components/AppLayoutComponents";
import { AppAccordion, AppCollapsible, AppDialog, AppDivider, AppSplit } from "./components/AppStructureComponents";
import { AppAvatar, AppCallout, AppCode, AppEmptyState, AppKeyValue, AppTagList } from "./components/AppContentComponents";
import { AppHeatmap, AppProgress, AppSparkline, AppStatBar } from "./components/AppVisualComponents";
import { AppActionMenu, AppCopyButton, AppMultiSelect, AppRadioGroup, AppSearchInput, AppSegmentedControl, AppSlider, AppSwitch } from "./components/AppControlComponents";
import { AppCard } from "./components/AppCard";
import { AppKanban } from "./components/AppKanban";
import { AppImage, AppLink } from "./components/AppMediaComponents";
import { AppCalendar, AppTimeline } from "./components/AppTimeComponents";
import { AppChart, AppList, AppMetric, AppRecord, AppTable } from "./components/AppDataComponents";
import { AppButton, AppCheckbox, AppForm, AppInput, AppSelect, AppTextarea } from "./components/AppFormComponents";
import { AppDateRange } from "./components/AppDateRange";

/**
 * Every catalog component mapped to its Nora rendering. Actions are handled by the renderer's ActionProvider with the open app's
 * runtime, so the registry's own action handlers are no-ops that satisfy the catalog.
 */
export const { registry: appRegistry } = defineRegistry(appCatalog, {
  components: {
    Grid: AppGrid, Stack: AppStack, Split: AppSplit, Card: AppCard, Tabs: AppTabs, Accordion: AppAccordion, Collapsible: AppCollapsible, Dialog: AppDialog, Divider: AppDivider,
    Heading: AppHeading, Text: AppText, Callout: AppCallout, Badge: AppBadge, TagList: AppTagList, Avatar: AppAvatar, Image: AppImage, Link: AppLink, Code: AppCode, KeyValue: AppKeyValue, EmptyState: AppEmptyState,
    Metric: AppMetric, Progress: AppProgress, Sparkline: AppSparkline, StatBar: AppStatBar, Heatmap: AppHeatmap,
    Table: AppTable, List: AppList, Kanban: AppKanban, Calendar: AppCalendar, Timeline: AppTimeline, Chart: AppChart, Record: AppRecord,
    Form: AppForm, Input: AppInput, SearchInput: AppSearchInput, Textarea: AppTextarea, Select: AppSelect, MultiSelect: AppMultiSelect, RadioGroup: AppRadioGroup,
    SegmentedControl: AppSegmentedControl, Checkbox: AppCheckbox, Switch: AppSwitch, Slider: AppSlider, DateRange: AppDateRange, Button: AppButton, CopyButton: AppCopyButton, ActionMenu: AppActionMenu
  },
  actions: { runAction: async () => undefined, refresh: async () => undefined, openUrl: async () => undefined, copyText: async () => undefined }
});
