/** One selectable entry of a multi-select dropdown. */
export interface MultiSelectOption {
  value: string;
  label: string;
}

/** Optional heading a group of options; a flat list uses a single group without a name. */
export interface MultiSelectGroup {
  name: string;
  options: MultiSelectOption[];
  /** Identity of the group when two can share a name; the name otherwise. */
  key?: string;
}
