// Pure re-export barrel for @boundui/ui. Prop and helper types are co-located with each component
// and theme module, with every optional member carrying `| undefined` for exactOptionalPropertyTypes.

// Theme, portal, and link integration
export { ThemeProvider, type ThemeProviderProps } from './theme/ThemeProvider';
export { usePortalContainer } from './theme/portal-container';
export {
  useLinkComponent,
  type BoundLinkComponent,
  type BoundLinkRenderProps,
} from './theme/link-context';
export {
  CONTRAST_STORAGE_KEY,
  DENSITY_STORAGE_KEY,
  MOTION_STORAGE_KEY,
  THEME_STORAGE_KEY,
  isColorScheme,
  isContrastMode,
  isContrastPreference,
  isDensityMode,
  isMotionMode,
  isMotionPreference,
  isThemePreference,
  resetContrastPreference,
  resetMotionPreference,
  resetThemePreference,
  setContrastPreference,
  setDensity,
  setMotionPreference,
  setThemePreference,
  useContrastPreference,
  useDensity,
  useMotionPreference,
  useResolvedColorScheme,
  useResolvedContrast,
  useResolvedMotion,
  useResolvedTheme,
  useThemePreference,
} from './theme/theme-store';

// Actions and links
export {
  Button,
  IconButton,
  type ButtonProps,
  type IconButtonProps,
} from './components/button/Button';
export { Link, type LinkProps } from './components/link/Link';
export { LinkButton, type LinkButtonProps } from './components/link-button/LinkButton';

// Feedback and status
export { Badge, type BadgeProps } from './components/badge/Badge';
export { TagGroup, type TagGroupProps, type TagItem } from './components/tag-group/TagGroup';
export { Alert, type AlertProps } from './components/alert/Alert';
export { Progress, type ProgressProps } from './components/progress/Progress';
export { Spinner, type SpinnerProps } from './components/spinner/Spinner';
export { Skeleton, type SkeletonProps } from './components/skeleton/Skeleton';
export { EmptyState, type EmptyStateProps } from './components/empty-state/EmptyState';
export type {
  AlertDialogConfirmVariant,
  DialogSize,
  FieldsetVariant,
  InputType,
  PopoverAlign,
  PopoverSide,
  SkeletonLines,
  SkeletonShape,
  SkeletonWidth,
  ToggleControlLayout,
} from '@boundui/contracts/literals';
export {
  ToastProvider,
  useToast,
  type ToastAction,
  type ToastMessage,
  type ToastProviderProps,
} from './components/toast/Toast';

// Forms and controls
export { Field, type FieldProps } from './components/field/Field';
export { Fieldset, type FieldsetProps } from './components/fieldset/Fieldset';
export { Input, type InputProps } from './components/input/Input';
export { Textarea, type TextareaProps } from './components/textarea/Textarea';
export { NumberField, type NumberFieldProps } from './components/number-field/NumberField';
export { Checkbox, type CheckboxProps } from './components/checkbox/Checkbox';
export {
  CheckboxGroup,
  type CheckboxGroupOption,
  type CheckboxGroupProps,
} from './components/checkbox-group/CheckboxGroup';
export {
  RadioGroup,
  type RadioGroupProps,
  type RadioOption,
} from './components/radio-group/RadioGroup';
export { Switch, type SwitchProps } from './components/switch/Switch';
export { Select, type SelectOption, type SelectProps } from './components/select/Select';
export { Combobox, type ComboboxProps } from './components/combobox/Combobox';
export { MultiSelect, type MultiSelectProps } from './components/multi-select/MultiSelect';
export {
  FileUpload,
  type FileUploadItem,
  type FileUploadProps,
  type FileUploadRejection,
  type FileUploadStatus,
} from './components/file-upload/FileUpload';
export { Slider, type SliderProps } from './components/slider/Slider';
export {
  ToggleGroup,
  type ToggleGroupOption,
  type ToggleGroupProps,
} from './components/toggle-group/ToggleGroup';

// Overlays and popups
export {
  Dialog,
  type ActionDescriptor,
  type DialogFooterProps,
  type DialogProps,
  type DialogTitleProps,
} from './components/dialog/Dialog';
export { AlertDialog, type AlertDialogProps } from './components/alert-dialog/AlertDialog';
export { Drawer, type DrawerProps } from './components/drawer/Drawer';
export {
  CommandPalette,
  type CommandItem,
  type CommandPaletteProps,
} from './components/command-palette/CommandPalette';
export {
  Menu,
  type MenuItem,
  type MenuProps,
  type MenuTriggerModeProps,
} from './components/menu/Menu';
export {
  Popover,
  type PopoverProps,
  type PopoverTriggerModeProps,
} from './components/popover/Popover';
export { Tooltip, type TooltipProps } from './components/tooltip/Tooltip';

// Navigation and disclosure
export { Tabs, type TabItem, type TabsProps } from './components/tabs/Tabs';
export {
  Accordion,
  type AccordionBadge,
  type AccordionItem,
  type AccordionProps,
} from './components/accordion/Accordion';
export { Collapsible, type CollapsibleProps } from './components/collapsible/Collapsible';
export {
  Breadcrumbs,
  type BreadcrumbItem,
  type BreadcrumbsProps,
} from './components/breadcrumbs/Breadcrumbs';
export { Pagination, type PaginationProps } from './components/pagination/Pagination';

// Data display and surfaces
export { Avatar, type AvatarProps } from './components/avatar/Avatar';
export { Card, type CardProps } from './components/card/Card';
export { Table, type TableProps } from './components/table/Table';
export { Separator, type SeparatorProps } from './components/separator/Separator';
