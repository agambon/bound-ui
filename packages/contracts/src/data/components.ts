import { COMPONENT_IDS, type ComponentId } from '../literals/index.js';
import type { ComponentContract } from '../schemas/index.js';
import { accordionContract } from './components/accordion.js';
import { alertDialogContract } from './components/alert-dialog.js';
import { alertContract } from './components/alert.js';
import { avatarContract } from './components/avatar.js';
import { badgeContract } from './components/badge.js';
import { breadcrumbsContract } from './components/breadcrumbs.js';
import { buttonContract } from './components/button.js';
import { cardContract } from './components/card.js';
import { checkboxGroupContract } from './components/checkbox-group.js';
import { checkboxContract } from './components/checkbox.js';
import { collapsibleContract } from './components/collapsible.js';
import { comboboxContract } from './components/combobox.js';
import { commandPaletteContract } from './components/command-palette.js';
import { datePickerContract } from './components/date-picker.js';
import { dateRangePickerContract } from './components/date-range-picker.js';
import { dialogContract } from './components/dialog.js';
import { drawerContract } from './components/drawer.js';
import { emptyStateContract } from './components/empty-state.js';
import { fieldContract } from './components/field.js';
import { fieldsetContract } from './components/fieldset.js';
import { fileUploadContract } from './components/file-upload.js';
import { iconButtonContract } from './components/icon-button.js';
import { inputContract } from './components/input.js';
import { linkButtonContract } from './components/link-button.js';
import { linkContract } from './components/link.js';
import { menuContract } from './components/menu.js';
import { multiSelectContract } from './components/multi-select.js';
import { numberFieldContract } from './components/number-field.js';
import { paginationContract } from './components/pagination.js';
import { popoverContract } from './components/popover.js';
import { progressContract } from './components/progress.js';
import { radioGroupContract } from './components/radio-group.js';
import { selectContract } from './components/select.js';
import { separatorContract } from './components/separator.js';
import { skeletonContract } from './components/skeleton.js';
import { sliderContract } from './components/slider.js';
import { spinnerContract } from './components/spinner.js';
import { switchContract } from './components/switch.js';
import { tableContract } from './components/table.js';
import { tabsContract } from './components/tabs.js';
import { tagGroupContract } from './components/tag-group.js';
import { textareaContract } from './components/textarea.js';
import { toastContract } from './components/toast.js';
import { toggleGroupContract } from './components/toggle-group.js';
import { tooltipContract } from './components/tooltip.js';

const CONTRACTS_BY_ID: Readonly<Record<ComponentId, ComponentContract>> = {
  button: buttonContract,
  'icon-button': iconButtonContract,
  badge: badgeContract,
  'tag-group': tagGroupContract,
  alert: alertContract,
  'empty-state': emptyStateContract,
  field: fieldContract,
  input: inputContract,
  textarea: textareaContract,
  checkbox: checkboxContract,
  switch: switchContract,
  select: selectContract,
  combobox: comboboxContract,
  'multi-select': multiSelectContract,
  'file-upload': fileUploadContract,
  'date-picker': datePickerContract,
  'date-range-picker': dateRangePickerContract,
  'toggle-group': toggleGroupContract,
  dialog: dialogContract,
  'alert-dialog': alertDialogContract,
  drawer: drawerContract,
  'command-palette': commandPaletteContract,
  menu: menuContract,
  popover: popoverContract,
  tabs: tabsContract,
  tooltip: tooltipContract,
  toast: toastContract,
  table: tableContract,
  link: linkContract,
  'link-button': linkButtonContract,
  breadcrumbs: breadcrumbsContract,
  pagination: paginationContract,
  'radio-group': radioGroupContract,
  'checkbox-group': checkboxGroupContract,
  fieldset: fieldsetContract,
  'number-field': numberFieldContract,
  slider: sliderContract,
  accordion: accordionContract,
  collapsible: collapsibleContract,
  progress: progressContract,
  spinner: spinnerContract,
  skeleton: skeletonContract,
  avatar: avatarContract,
  card: cardContract,
  separator: separatorContract,
};

// Assembled in canonical COMPONENT_IDS order with an explicit id check on every module.
export const COMPONENT_CONTRACTS: readonly ComponentContract[] = COMPONENT_IDS.map((id) => {
  const contract = CONTRACTS_BY_ID[id];
  if (contract.id !== id) {
    throw new Error(`Contract module for "${id}" declared mismatched id "${contract.id}".`);
  }
  return contract;
});
