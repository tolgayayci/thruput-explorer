// Types for the vendored Kontur bundle. Props are loose on purpose: the bundle is plain JS and
// its documentation lives in the Thruput Design System artifact.
import type { ComponentType } from "react";

type C = ComponentType<any>;
export type IconName = "check" | "x" | "clock" | "info" | "alert" | "slash" | "copy" | "search" | "arrow" | "play" | "plus" | "block" | "terminal" | "minus" | "chevron-down" | "chevron-left" | "chevron-right" | "more" | "file" | "folder" | "wallet" | "coin" | "contract" | "external" | "refresh" | "trash" | "filter" | "settings" | "home";
export type MenuItem = { label?: unknown; icon?: IconName; disabled?: boolean; separator?: boolean; danger?: boolean; kbd?: string; onSelect?: () => void };
export interface KonturNS {
  AppHeader: C; Button: C; Icon: C & { names?: string[] }; Kbd: C; Input: C; Textarea: C; Select: C; Switch: C; Checkbox: C;
  RadioGroup: C; Tabs: C; Badge: C; Status: C; Callout: C; Meter: C; Card: C; Table: C; Stat: C; Hash: C; Code: C;
  Tooltip: C; Menu: C; Dialog: C; Toast: C; Banner: C; Spinner: C; Skeleton: C; EmptyState: C; Steps: C; Breadcrumbs: C;
  Pagination: C; Sidebar: C; Accordion: C; KeyValue: C; Identicon: C; Timeline: C; Tree: C; BarChart: C;
}
export declare const Kontur: KonturNS;
export default Kontur;
