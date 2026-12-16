import type { ComponentContract } from '../../schemas/index.js';
import { key, opt, req } from './_helpers.js';

export const sliderContract: ComponentContract = {
  id: 'slider',
  displayName: 'Slider',
  group: 'form-controls',
  importPath: '@boundui/ui',
  baseUiPrimitive: '@base-ui/react/slider',
  backing: { kind: 'base-ui', entries: ['slider'] },
  replaces: { element: 'input', inputTypes: ['range'] },
  requiresLabel: true,
  summary:
    'A labeled range slider for picking a numeric value along a continuous or stepped track.',
  whenToUse:
    'Use when the relative position within a known numeric range matters more than typing an exact digit, such as volume, zoom, or opacity.',
  whenNotToUse:
    'Do not use when the user needs to enter an exact value or a number without tight bounds; use Input or NumberField.',
  compileTimeGuards: [
    'label: string is required, so every slider has an accessible name linked to the thumb.',
    'value, defaultValue, and onValueChange accept plain numbers instead of DOM change events.',
    'There is no className or style prop, so the track, range, and thumb always follow the design tokens.',
  ],
  props: [
    req(
      'label',
      'string',
      'Accessible name of the slider, rendered above the track and linked to the thumb.',
    ),
    opt(
      'labelHidden',
      'boolean',
      'Visually hides the label while keeping it for assistive technology.',
      'false',
    ),
    opt('value', 'number', 'Controlled numeric value.'),
    opt('defaultValue', 'number', 'Initial numeric value when uncontrolled. Defaults to min.'),
    opt(
      'onValueChange',
      '(value: number) => void',
      'Called with the new number as the user moves the thumb.',
    ),
    opt('min', 'number', 'Lowest selectable value.', '0'),
    opt('max', 'number', 'Highest selectable value.', '100'),
    opt('step', 'number', 'Increment between valid values.', '1'),
    opt('showValue', 'boolean', 'Displays the formatted current value beside the label.', 'true'),
    opt(
      'formatValue',
      '(value: number) => string',
      'Formats the value readout and accessible value text, such as adding units.',
    ),
    opt('name', 'string', 'Form field name submitted with the underlying range input.'),
    opt('disabled', 'boolean', 'Disables the slider.'),
  ],
  keyboardMap: [
    key('ArrowRight', 'Increases the value by one step.'),
    key('ArrowUp', 'Increases the value by one step.'),
    key('ArrowLeft', 'Decreases the value by one step.'),
    key('ArrowDown', 'Decreases the value by one step.'),
    key('PageUp', 'Increases the value by a larger step.'),
    key('PageDown', 'Decreases the value by a larger step.'),
    key('Home', 'Sets the value to min.'),
    key('End', 'Sets the value to max.'),
  ],
  guidance: [
    {
      doText:
        'Keep showValue enabled or pass formatValue with units so the chosen number stays legible.',
      dontText: 'Use a slider for wide ranges like 0 to 10000 where dragging loses precision.',
    },
  ],
  usageExample: `import { useState } from 'react';
import { Slider } from '@boundui/ui';

export function VolumeControl() {
  const [volume, setVolume] = useState(60);
  return (
    <Slider
      label="Volume"
      value={volume}
      onValueChange={setVolume}
      min={0}
      max={100}
      step={5}
      formatValue={(v) => \`\${v}%\`}
    />
  );
}`,
};
