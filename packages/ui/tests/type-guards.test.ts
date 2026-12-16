import { createElement, type ComponentProps } from 'react';
import { describe, expectTypeOf, it } from 'vitest';
import {
  AlertDialog,
  Button,
  Dialog,
  Drawer,
  Field,
  Fieldset,
  IconButton,
  Input,
  LinkButton,
  Menu,
  Pagination,
  Popover,
  Skeleton,
  Switch,
  Textarea,
  ThemeProvider,
  ToggleGroup,
  Tooltip,
  type AlertDialogProps,
  type ButtonProps,
  type DialogProps,
  type DrawerProps,
  type FieldProps,
  type FieldsetProps,
  type IconButtonProps,
  type InputProps,
  type LinkButtonProps,
  type MenuProps,
  type PaginationProps,
  type PopoverProps,
  type SkeletonLines,
  type SkeletonProps,
  type SkeletonShape,
  type SkeletonWidth,
  type SwitchProps,
  type TextareaProps,
  type ThemeProviderProps,
  type ToggleGroupProps,
  type TooltipProps,
} from '../src/index';

// `npm run typecheck` enforces these: an expect-error directive that stops matching a real
// error fails the build, so each case proves the invalid UI cannot compile.
describe('governed prop types', () => {
  it('rejects an IconButton without an accessible label', () => {
    // @ts-expect-error label is required so icon-only buttons always have a name.
    const props: IconButtonProps = { icon: null };
    expectTypeOf(props).toEqualTypeOf<IconButtonProps>();
  });

  it('rejects a primary IconButton', () => {
    // @ts-expect-error icon buttons never carry the primary emphasis.
    const props: IconButtonProps = { label: 'Edit', icon: null, variant: 'primary' };
    expectTypeOf(props).toEqualTypeOf<IconButtonProps>();
  });

  it('rejects a Dialog with neither title nor ariaLabelledBy', () => {
    // @ts-expect-error every dialog needs an accessible name.
    const props: DialogProps = { children: null };
    expectTypeOf(props).toEqualTypeOf<DialogProps>();
  });

  it('rejects a Dialog with both title and ariaLabelledBy', () => {
    // @ts-expect-error the two labelling strategies are mutually exclusive.
    const props: DialogProps = { title: 'A', ariaLabelledBy: 'b', children: null };
    expectTypeOf(props).toEqualTypeOf<DialogProps>();
  });

  it('rejects JSX Tooltip content', () => {
    // @ts-expect-error tooltip content is plain text only.
    const props: TooltipProps = { content: createElement('strong'), children: null };
    expectTypeOf(props).toEqualTypeOf<TooltipProps>();
  });

  it('rejects an Input without a label', () => {
    // @ts-expect-error every text control needs its own accessible name.
    const props: InputProps = { type: 'email' };
    expectTypeOf(props).toEqualTypeOf<InputProps>();
  });

  it('rejects a Textarea without a label', () => {
    // @ts-expect-error every text control needs its own accessible name.
    const props: TextareaProps = { rows: 4 };
    expectTypeOf(props).toEqualTypeOf<TextareaProps>();
  });

  it('rejects the removed ariaLabel escape hatch on Input', () => {
    // @ts-expect-error label replaces ariaLabel, so the name is always a real label element.
    const props: InputProps = { label: 'Search', ariaLabel: 'Search' };
    expectTypeOf(props).toEqualTypeOf<InputProps>();
  });

  it('rejects a misspelled autoComplete token', () => {
    // @ts-expect-error "e-mail" is not an autofill token, so browsers would ignore it.
    const props: InputProps = { label: 'Email', autoComplete: 'e-mail' };
    expectTypeOf(props).toEqualTypeOf<InputProps>();
  });

  it('rejects an unknown inputMode', () => {
    // @ts-expect-error inputMode accepts only the HTML virtual keyboard hints.
    const props: InputProps = { label: 'Amount', inputMode: 'number' };
    expectTypeOf(props).toEqualTypeOf<InputProps>();
  });

  it('rejects a label on Field, which would double-label its control', () => {
    // @ts-expect-error the wrapped control owns the only label.
    const props: FieldProps = { label: 'Email', children: null };
    expectTypeOf(props).toEqualTypeOf<FieldProps>();
  });

  it('rejects a string ariaExpanded on Button', () => {
    // @ts-expect-error ARIA state is a boolean, never the string "true".
    const props: ButtonProps = { ariaExpanded: 'true', children: 'Filters' };
    expectTypeOf(props).toEqualTypeOf<ButtonProps>();
  });

  it('rejects an off-palette overlay trigger variant', () => {
    // @ts-expect-error triggerVariant follows the Button variants.
    const props: DrawerProps = { title: 'Details', triggerVariant: 'link', children: null };
    expectTypeOf(props).toEqualTypeOf<DrawerProps>();
  });

  it('rejects a ToggleGroup without a value, while accepting null', () => {
    const empty: ToggleGroupProps = {
      label: 'Theme',
      options: [],
      value: null,
      onValueChange: () => undefined,
    };
    expectTypeOf(empty).toEqualTypeOf<ToggleGroupProps>();
    // @ts-expect-error value is required; null states "nothing selected yet" explicitly.
    const missing: ToggleGroupProps = {
      label: 'Theme',
      options: [],
      onValueChange: () => undefined,
    };
    expectTypeOf(missing).toEqualTypeOf<ToggleGroupProps>();
  });

  it('requires exactly one of onPageChange or hrefForPage on Pagination', () => {
    // @ts-expect-error Pagination must specify either onPageChange or hrefForPage.
    const missing: PaginationProps = { page: 1, totalPages: 5 };
    expectTypeOf(missing).toEqualTypeOf<PaginationProps>();

    // @ts-expect-error button mode and link mode are mutually exclusive.
    const both: PaginationProps = {
      page: 1,
      totalPages: 5,
      onPageChange: () => undefined,
      hrefForPage: (p) => `?page=${p}`,
    };
    expectTypeOf(both).toEqualTypeOf<PaginationProps>();
  });

  it('keeps Skeleton preset-only by rejecting arbitrary dimensions, invalid line counts, and escape hatches', () => {
    const shape: SkeletonShape = 'text';
    const width: SkeletonWidth = 'three-quarters';
    const lines: SkeletonLines = 3;
    const valid: SkeletonProps = { shape, width, lines, size: 'md', animated: false };
    expectTypeOf(valid).toEqualTypeOf<SkeletonProps>();

    // @ts-expect-error width accepts only governed presets, never raw pixel strings.
    const rawWidth: SkeletonProps = { width: '120px' };
    expectTypeOf(rawWidth).toEqualTypeOf<SkeletonProps>();

    // @ts-expect-error lines is bounded to 1 through 6.
    const tooManyLines: SkeletonProps = { lines: 8 };
    expectTypeOf(tooManyLines).toEqualTypeOf<SkeletonProps>();

    // @ts-expect-error className is omitted so placeholder styling stays governed.
    const escapeHatch: SkeletonProps = { className: 'custom' };
    expectTypeOf(escapeHatch).toEqualTypeOf<SkeletonProps>();
  });

  it('restricts ThemeProvider motion to governed MotionMode literals', () => {
    const valid: ThemeProviderProps = { motion: 'reduced', children: null };
    expectTypeOf(valid).toEqualTypeOf<ThemeProviderProps>();

    // @ts-expect-error motion accepts only full, reduced, or none (never system or arbitrary strings).
    const invalid: ThemeProviderProps = { motion: 'system', children: null };
    expectTypeOf(invalid).toEqualTypeOf<ThemeProviderProps>();
  });

  it('requires triggerLabel when triggerIconOnly is true on Menu and Popover', () => {
    const validMenu: MenuProps = {
      trigger: null,
      triggerIconOnly: true,
      triggerLabel: 'Row actions',
      items: [],
    };
    expectTypeOf(validMenu).toExtend<MenuProps>();

    // @ts-expect-error icon-only menu triggers require triggerLabel for accessibility.
    const invalidMenu: MenuProps = {
      trigger: null,
      triggerIconOnly: true,
      items: [],
    };
    void invalidMenu;

    const validPopover: PopoverProps = {
      trigger: null,
      triggerIconOnly: true,
      triggerLabel: 'More details',
      children: null,
    };
    expectTypeOf(validPopover).toExtend<PopoverProps>();

    // @ts-expect-error icon-only popover triggers require triggerLabel for accessibility.
    const invalidPopover: PopoverProps = {
      trigger: null,
      triggerIconOnly: true,
      children: null,
    };
    void invalidPopover;
  });

  it('keeps component signatures identical to the public interfaces', () => {
    expectTypeOf<ComponentProps<typeof ThemeProvider>>().toEqualTypeOf<ThemeProviderProps>();
    expectTypeOf<Omit<ComponentProps<typeof IconButton>, 'key'>>().toEqualTypeOf<IconButtonProps>();
    expectTypeOf<Omit<ComponentProps<typeof Button>, 'key'>>().toEqualTypeOf<ButtonProps>();
    expectTypeOf<ComponentProps<typeof Dialog>>().toEqualTypeOf<DialogProps>();
    expectTypeOf<ComponentProps<typeof Menu>>().toEqualTypeOf<MenuProps>();
    expectTypeOf<ComponentProps<typeof Popover>>().toEqualTypeOf<PopoverProps>();
    expectTypeOf<ComponentProps<typeof AlertDialog>>().toEqualTypeOf<AlertDialogProps>();
    expectTypeOf<ComponentProps<typeof Drawer>>().toEqualTypeOf<DrawerProps>();
    expectTypeOf<ComponentProps<typeof Tooltip>>().toEqualTypeOf<TooltipProps>();
    expectTypeOf<ComponentProps<typeof Field>>().toEqualTypeOf<FieldProps>();
    expectTypeOf<Omit<ComponentProps<typeof Input>, 'key'>>().toEqualTypeOf<InputProps>();
    expectTypeOf<Omit<ComponentProps<typeof Textarea>, 'key'>>().toEqualTypeOf<TextareaProps>();
    expectTypeOf<ComponentProps<typeof ToggleGroup>>().toEqualTypeOf<ToggleGroupProps>();
    expectTypeOf<ComponentProps<typeof Pagination>>().toEqualTypeOf<PaginationProps>();
    expectTypeOf<ComponentProps<typeof Skeleton>>().toEqualTypeOf<SkeletonProps>();
    expectTypeOf<ComponentProps<typeof Fieldset>>().toEqualTypeOf<FieldsetProps>();
    expectTypeOf<Omit<ComponentProps<typeof Switch>, 'key'>>().toEqualTypeOf<SwitchProps>();
    expectTypeOf<ComponentProps<typeof LinkButton>>().toEqualTypeOf<LinkButtonProps>();
  });

  it('rejects off-enum values for newly added ergonomics props', () => {
    // @ts-expect-error Fieldset variant accepts only boxed, plain, or inset.
    const badFieldset: FieldsetProps = { legend: 'Group', variant: 'card', children: null };
    void badFieldset;

    // @ts-expect-error Switch layout accepts only inline or row.
    const badSwitch: SwitchProps = { label: 'Flag', layout: 'stacked' };
    void badSwitch;

    // @ts-expect-error Dialog size accepts only sm, md, or lg.
    const badDialog: DialogProps = { title: 'Edit', size: 'xl', children: null };
    void badDialog;

    const badAlertDialog: AlertDialogProps = {
      title: 'Confirm',
      description: 'Desc',
      confirmLabel: 'OK',
      // @ts-expect-error AlertDialog confirmVariant accepts only destructive or primary.
      confirmVariant: 'ghost',
      onConfirm: () => undefined,
    };
    void badAlertDialog;

    // @ts-expect-error Popover side accepts only top, bottom, left, or right.
    const badPopover: PopoverProps = { trigger: 'Open', side: 'inline', children: null };
    void badPopover;
  });
});
