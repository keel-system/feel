import type { VariantProps } from 'class-variance-authority';
import { useMemo, useState, type ReactNode } from 'react';
import { Pressable, Text, TextInput, View, type TextInputProps } from 'react-native';
import { useThemeColor } from '../../../theme/use-theme-color';
import { cn } from '../../lib/cn';
import { messages } from '../../messages';
import type { Option } from '../../sections/section-types';
import { Button } from '../button/button';
import { Modal } from '../modal/modal';
import { checkboxVariants, inputVariants, radioVariants, selectVariants, textareaVariants, toggleVariants } from './form-controls.variants';

/** What every control takes besides its value: its size, whether it shows an error and whether it is off. */
export interface ControlState {
  size?: VariantProps<typeof inputVariants>['size'];
  invalid?: boolean;
  disabled?: boolean;
  /** Accessible name: the label of its field. */
  'aria-label'?: string;
}

export interface InputProps extends Omit<TextInputProps, 'style'>, Omit<ControlState, 'disabled' | 'aria-label'> {
  className?: string;
}

/** A text box. Pick the keyboard with keyboardType / inputMode, and autoComplete for the OS autofill. */
export function Input({ size, invalid, className, ...props }: InputProps) {
  const placeholder = useThemeColor('base-content', 0.4);
  const off = props.editable === false || props.readOnly;
  return (
    <TextInput
      placeholderTextColor={placeholder}
      aria-invalid={invalid || undefined}
      className={cn(inputVariants({ size, invalid }), off && 'opacity-70', className)}
      {...props}
    />
  );
}

export function Textarea({ size, invalid, className, ...props }: InputProps) {
  const placeholder = useThemeColor('base-content', 0.4);
  return (
    <TextInput
      multiline
      textAlignVertical="top"
      placeholderTextColor={placeholder}
      aria-invalid={invalid || undefined}
      className={cn(textareaVariants({ size, invalid }), className)}
      {...props}
    />
  );
}

// ---------------------------------------------------------------------------------------------
// Choices: a box that opens a bottom sheet with the options.
// ---------------------------------------------------------------------------------------------

interface ChoiceProps<Value> extends ControlState {
  value: Value;
  onChange: (value: Value) => void;
  onBlur?: () => void;
  options: readonly Option[];
  placeholder?: string;
}

/** The box that shows the choice and opens the sheet. */
function ChoiceBox({ text, empty, open, onOpen, size, invalid, disabled, 'aria-label': label }: ControlState & { text: string; empty: boolean; open: boolean; onOpen: () => void }) {
  return (
    <Pressable
      role="combobox"
      aria-label={label}
      aria-expanded={open}
      aria-valuetext={empty ? '' : text}
      aria-disabled={disabled}
      aria-invalid={invalid || undefined}
      disabled={disabled}
      onPress={onOpen}
      className={cn(selectVariants({ size, invalid }), disabled && 'opacity-50')}
    >
      <Text numberOfLines={1} className={cn('flex-1 text-base', empty ? 'text-base-content/50' : 'text-base-content')}>
        {text}
      </Text>
      <Text aria-hidden className="text-base-content/50">
        ▾
      </Text>
    </Pressable>
  );
}

/** One option of a sheet: a radio (one choice) or a checkbox (several). */
function OptionRow({ label, checked, multiple, onPress }: { label: string; checked: boolean; multiple: boolean; onPress: () => void }) {
  return (
    <Pressable role={multiple ? 'checkbox' : 'radio'} aria-checked={checked} aria-label={label} onPress={onPress} className="flex-row items-center gap-3 py-3">
      {multiple ? <CheckMark checked={checked} /> : <RadioMark checked={checked} />}
      <Text className="flex-1 text-base text-base-content">{label}</Text>
    </Pressable>
  );
}

const textOfChoice = (options: readonly Option[], value: string) => options.find((option) => option.value === value)?.label;

export function Select({ value, onChange, onBlur, options, placeholder, ...state }: ChoiceProps<string>) {
  const [open, setOpen] = useState(false);
  const close = () => {
    setOpen(false);
    onBlur?.();
  };
  const current = textOfChoice(options, value);
  return (
    <>
      <ChoiceBox {...state} text={current ?? placeholder ?? messages.choose} empty={!current} open={open} onOpen={() => setOpen(true)} />
      <Modal open={open} onClose={close} title={state['aria-label']} position="bottom">
        <View role="radiogroup" aria-label={state['aria-label']}>
          {options.map((option) => (
            <OptionRow
              key={option.value}
              label={option.label}
              checked={option.value === value}
              multiple={false}
              onPress={() => {
                onChange(option.value);
                close();
              }}
            />
          ))}
        </View>
      </Modal>
    </>
  );
}

export function MultiSelect({ value, onChange, onBlur, options, placeholder, ...state }: ChoiceProps<readonly string[]>) {
  const [open, setOpen] = useState(false);
  const close = () => {
    setOpen(false);
    onBlur?.();
  };
  const labels = options.filter((option) => value.includes(option.value)).map((option) => option.label);
  const toggle = (picked: string) => onChange(value.includes(picked) ? value.filter((v) => v !== picked) : [...value, picked]);
  return (
    <>
      <ChoiceBox {...state} text={labels.length ? labels.join(', ') : (placeholder ?? messages.choose)} empty={!labels.length} open={open} onOpen={() => setOpen(true)} />
      <Modal open={open} onClose={close} title={state['aria-label']} position="bottom" actions={<Button onPress={close}>{messages.done}</Button>}>
        {options.map((option) => (
          <OptionRow key={option.value} label={option.label} checked={value.includes(option.value)} multiple onPress={() => toggle(option.value)} />
        ))}
      </Modal>
    </>
  );
}

export interface ComboboxProps extends ChoiceProps<string> {
  /** Options that come from a search: what is typed. Without it, the options are filtered here. */
  onSearch?: (term: string) => void;
}

/** A select with a search box on top of its options. It holds the value of the option picked, not what is typed. */
export function Combobox({ value, onChange, onBlur, options, placeholder, onSearch, ...state }: ComboboxProps) {
  const [open, setOpen] = useState(false);
  const [term, setTerm] = useState('');
  const close = () => {
    setOpen(false);
    onBlur?.();
  };
  const shown = useMemo(
    () => (onSearch ? options : options.filter((option) => option.label.toLowerCase().includes(term.trim().toLowerCase()))),
    [onSearch, options, term],
  );
  const current = textOfChoice(options, value);
  return (
    <>
      <ChoiceBox {...state} text={current ?? placeholder ?? messages.choose} empty={!current} open={open} onOpen={() => setOpen(true)} />
      <Modal open={open} onClose={close} title={state['aria-label']} position="bottom">
        <Input
          role="searchbox"
          aria-label={messages.search}
          placeholder={messages.search}
          value={term}
          autoFocus
          onChangeText={(text) => {
            setTerm(text);
            onSearch?.(text);
          }}
        />
        {shown.length === 0 ? <Text className="py-3 text-base-content/60">{messages.noOptions}</Text> : null}
        <View role="radiogroup" aria-label={state['aria-label']}>
          {shown.map((option) => (
            <OptionRow
              key={option.value}
              label={option.label}
              checked={option.value === value}
              multiple={false}
              onPress={() => {
                onChange(option.value);
                close();
              }}
            />
          ))}
        </View>
      </Modal>
    </>
  );
}

// ---------------------------------------------------------------------------------------------
// Marks: checkbox, toggle, radio, rating, range.
// ---------------------------------------------------------------------------------------------

function CheckMark({ checked, size, invalid }: { checked: boolean; size?: ControlState['size']; invalid?: boolean }) {
  return (
    <View className={checkboxVariants({ checked, size, invalid })}>
      {checked ? <Text className="text-sm font-bold text-primary-content">✓</Text> : null}
    </View>
  );
}

function RadioMark({ checked, size, invalid }: { checked: boolean; size?: ControlState['size']; invalid?: boolean }) {
  return <View className={radioVariants({ checked, size, invalid })}>{checked ? <View className="size-2.5 rounded-full bg-primary" /> : null}</View>;
}

export interface CheckProps extends ControlState {
  value: boolean;
  onChange: (value: boolean) => void;
  onBlur?: () => void;
  /** Text beside the mark (pressing it toggles too). */
  children?: ReactNode;
}

export function Checkbox({ value, onChange, onBlur, children, size, invalid, disabled, 'aria-label': label }: CheckProps) {
  return (
    <Pressable
      role="checkbox"
      aria-checked={value}
      aria-label={label}
      aria-disabled={disabled}
      aria-invalid={invalid || undefined}
      disabled={disabled}
      onPress={() => {
        onChange(!value);
        onBlur?.();
      }}
      className={cn('flex-row items-center gap-3 self-start py-1', disabled && 'opacity-50')}
    >
      <CheckMark checked={value} size={size} invalid={invalid} />
      {typeof children === 'string' ? <Text className="text-base text-base-content">{children}</Text> : children}
    </Pressable>
  );
}

export function Toggle({ value, onChange, onBlur, children, size, invalid, disabled, 'aria-label': label }: CheckProps) {
  return (
    <Pressable
      role="switch"
      aria-checked={value}
      aria-label={label}
      aria-disabled={disabled}
      aria-invalid={invalid || undefined}
      disabled={disabled}
      onPress={() => {
        onChange(!value);
        onBlur?.();
      }}
      className={cn('flex-row items-center gap-3 self-start py-1', disabled && 'opacity-50')}
    >
      <View className={toggleVariants({ checked: value, size, invalid })}>
        <View className="aspect-square h-full rounded-full bg-base-100" />
      </View>
      {typeof children === 'string' ? <Text className="text-base text-base-content">{children}</Text> : children}
    </Pressable>
  );
}

export function RadioGroup({ value, onChange, onBlur, options, size, invalid, disabled, 'aria-label': label }: ChoiceProps<string>) {
  return (
    <View role="radiogroup" aria-label={label} aria-invalid={invalid || undefined} className={cn('gap-1', disabled && 'opacity-50')}>
      {options.map((option) => (
        <Pressable
          key={option.value}
          role="radio"
          aria-checked={option.value === value}
          aria-label={option.label}
          disabled={disabled}
          onPress={() => {
            onChange(option.value);
            onBlur?.();
          }}
          className="flex-row items-center gap-3 py-1.5"
        >
          <RadioMark checked={option.value === value} size={size} invalid={invalid} />
          <Text className="text-base text-base-content">{option.label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

export interface RatingProps extends ControlState {
  value: number;
  onChange: (value: number) => void;
  onBlur?: () => void;
  stars?: number;
}

export function Rating({ value, onChange, onBlur, stars = 5, disabled, 'aria-label': label }: RatingProps) {
  return (
    <View role="radiogroup" aria-label={label} className={cn('flex-row gap-1', disabled && 'opacity-50')}>
      {Array.from({ length: stars }, (_, index) => index + 1).map((star) => (
        <Pressable
          key={star}
          role="radio"
          aria-checked={star === value}
          aria-label={`${star} / ${stars}`}
          disabled={disabled}
          onPress={() => {
            onChange(star);
            onBlur?.();
          }}
          className="p-1"
        >
          <Text className={cn('text-3xl', star <= value ? 'text-warning' : 'text-base-300')}>★</Text>
        </Pressable>
      ))}
    </View>
  );
}

export interface RangeProps extends ControlState {
  value: number;
  onChange: (value: number) => void;
  onBlur?: () => void;
  min?: number;
  max?: number;
  step?: number;
}

/** A number between min and max: minus / plus buttons, and swipe up / down with a screen reader (adjustable). */
export function Range({ value, onChange, onBlur, min = 0, max = 100, step = 1, disabled, 'aria-label': label }: RangeProps) {
  const set = (next: number) => {
    onChange(Math.min(max, Math.max(min, next)));
    onBlur?.();
  };
  return (
    <View
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={label}
      accessibilityValue={{ min, max, now: value }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(event) => set(value + (event.nativeEvent.actionName === 'increment' ? step : -step))}
      className={cn('flex-row items-center gap-3', disabled && 'opacity-50')}
    >
      <Button size="sm" shape="square" appearance="outline" aria-label={messages.decrease} disabled={disabled || value <= min} onPress={() => set(value - step)}>
        −
      </Button>
      <Text className="min-w-12 text-center text-base font-semibold text-base-content">{value}</Text>
      <Button size="sm" shape="square" appearance="outline" aria-label={messages.increase} disabled={disabled || value >= max} onPress={() => set(value + step)}>
        +
      </Button>
    </View>
  );
}
