import { useState, type ComponentType } from 'react';
import { Button, ThemeProvider, ToggleGroup } from '@boundui/ui';
import { useResolvedColorScheme, useResolvedContrast, useResolvedMotion } from '@boundui/ui/theme';
import {
  COLOR_SCHEMES,
  DENSITY_MODES,
  DIRECTIONS,
  MOTION_MODES,
  THEME_META,
  type ComponentId,
  type Direction,
} from '@boundui/contracts/literals';
import type { ColorScheme, ContrastMode, DensityMode, MotionMode } from '@boundui/tokens';
import {
  DENSITY_OPTIONS,
  DIRECTION_OPTIONS,
  MOTION_OPTIONS,
  useSiteSyncedState,
} from '../lib/stage-controls';
import { Icon } from './Icon';
import {
  AlertSpecimen,
  BadgeSpecimen,
  ButtonSpecimen,
  IconButtonSpecimen,
  TableSpecimen,
  ToastSpecimen,
} from './specimens/ActionSpecimens';
import {
  CheckboxSpecimen,
  ComboboxSpecimen,
  FieldSpecimen,
  InputSpecimen,
  SelectSpecimen,
  SwitchSpecimen,
  TextareaSpecimen,
  ToggleGroupSpecimen,
} from './specimens/FormSpecimens';
import {
  AlertDialogSpecimen,
  CommandPaletteSpecimen,
  DialogSpecimen,
  DrawerSpecimen,
  MenuSpecimen,
  PopoverSpecimen,
  TabsSpecimen,
  TooltipSpecimen,
} from './specimens/OverlaySpecimens';
import {
  AccordionSpecimen,
  BreadcrumbsSpecimen,
  CollapsibleSpecimen,
  LinkButtonSpecimen,
  LinkSpecimen,
  PaginationSpecimen,
} from './specimens/NavigationSpecimens';
import {
  DatePickerSpecimen,
  DateRangePickerSpecimen,
  EmptyStateSpecimen,
  FileUploadSpecimen,
  MultiSelectSpecimen,
  TagGroupSpecimen,
} from './specimens/B2bSpecimens';
import {
  CheckboxGroupSpecimen,
  FieldsetSpecimen,
  NumberFieldSpecimen,
  RadioGroupSpecimen,
  SliderSpecimen,
} from './specimens/FormExtensionSpecimens';
import {
  AvatarSpecimen,
  CardSpecimen,
  ProgressSpecimen,
  SeparatorSpecimen,
  SkeletonSpecimen,
  SpinnerSpecimen,
} from './specimens/SurfaceSpecimens';
import { pick } from './specimens/options';
import { SpecimenContext } from './specimens/Stage';
import styles from './specimens/Specimens.module.css';

const SPECIMENS: Readonly<Record<ComponentId, ComponentType>> = {
  button: ButtonSpecimen,
  'icon-button': IconButtonSpecimen,
  link: LinkSpecimen,
  'link-button': LinkButtonSpecimen,
  badge: BadgeSpecimen,
  'tag-group': TagGroupSpecimen,
  alert: AlertSpecimen,
  'empty-state': EmptyStateSpecimen,
  field: FieldSpecimen,
  fieldset: FieldsetSpecimen,
  input: InputSpecimen,
  textarea: TextareaSpecimen,
  'number-field': NumberFieldSpecimen,
  checkbox: CheckboxSpecimen,
  'checkbox-group': CheckboxGroupSpecimen,
  'radio-group': RadioGroupSpecimen,
  switch: SwitchSpecimen,
  select: SelectSpecimen,
  combobox: ComboboxSpecimen,
  'multi-select': MultiSelectSpecimen,
  'file-upload': FileUploadSpecimen,
  'date-picker': DatePickerSpecimen,
  'date-range-picker': DateRangePickerSpecimen,
  slider: SliderSpecimen,
  'toggle-group': ToggleGroupSpecimen,
  dialog: DialogSpecimen,
  'alert-dialog': AlertDialogSpecimen,
  drawer: DrawerSpecimen,
  'command-palette': CommandPaletteSpecimen,
  menu: MenuSpecimen,
  popover: PopoverSpecimen,
  tabs: TabsSpecimen,
  accordion: AccordionSpecimen,
  collapsible: CollapsibleSpecimen,
  breadcrumbs: BreadcrumbsSpecimen,
  pagination: PaginationSpecimen,
  tooltip: TooltipSpecimen,
  toast: ToastSpecimen,
  progress: ProgressSpecimen,
  spinner: SpinnerSpecimen,
  skeleton: SkeletonSpecimen,
  avatar: AvatarSpecimen,
  card: CardSpecimen,
  table: TableSpecimen,
  separator: SeparatorSpecimen,
};

const THEME_OPTIONS = COLOR_SCHEMES.map((value) => ({
  value,
  label: THEME_META[value].label,
}));

export function ComponentWorkbench({
  id,
  supportsDensity = true,
  supportsMotion = false,
}: {
  id: ComponentId;
  supportsDensity?: boolean;
  supportsMotion?: boolean;
}) {
  const siteTheme = useResolvedColorScheme();
  const siteContrast = useResolvedContrast();
  const siteMotion = useResolvedMotion();
  const [theme, setTheme] = useSiteSyncedState<ColorScheme>(siteTheme);
  const [contrast, setContrast] = useSiteSyncedState<ContrastMode>(siteContrast);
  const [motion, setMotion] = useSiteSyncedState<MotionMode>(siteMotion);
  const [density, setDensity] = useState<DensityMode>('comfortable');
  const [dir, setDir] = useState<Direction>('ltr');
  const Specimen = SPECIMENS[id];

  return (
    <section className={styles.playground} aria-labelledby="specimen-heading">
      <div className={styles.playgroundHead}>
        <h2 id="specimen-heading" className={styles.playgroundTitle}>
          Try it live
        </h2>
        <div className={styles.environment}>
          <ToggleGroup
            label="Preview theme"
            size="sm"
            options={THEME_OPTIONS}
            value={theme}
            onValueChange={pick(COLOR_SCHEMES, setTheme)}
          />
          <Button
            variant="secondary"
            size="sm"
            ariaPressed={contrast === 'high'}
            onClick={() => setContrast(contrast === 'high' ? 'standard' : 'high')}
          >
            <Icon name="contrast" />
            High contrast
          </Button>
          {supportsDensity ? (
            <ToggleGroup
              label="Preview density"
              size="sm"
              options={DENSITY_OPTIONS}
              value={density}
              onValueChange={pick(DENSITY_MODES, setDensity)}
            />
          ) : null}
          {supportsMotion ? (
            <ToggleGroup
              label="Preview motion"
              size="sm"
              options={MOTION_OPTIONS}
              value={motion}
              onValueChange={pick(MOTION_MODES, setMotion)}
            />
          ) : null}
          <ToggleGroup
            label="Preview direction"
            size="sm"
            options={DIRECTION_OPTIONS}
            value={dir}
            onValueChange={pick(DIRECTIONS, setDir)}
          />
        </div>
      </div>
      <SpecimenContext value={{ theme, contrast, density, dir }}>
        <ThemeProvider motion={supportsMotion ? motion : undefined}>
          <Specimen />
        </ThemeProvider>
      </SpecimenContext>
    </section>
  );
}
