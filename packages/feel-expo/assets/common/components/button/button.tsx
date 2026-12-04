import { Children, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, Text, type PressableProps } from 'react-native';
import { useThemeColor } from '../../../theme/use-theme-color';
import { cn } from '../../lib/cn';
import { buttonTextVariants, buttonVariants, type ButtonVariants } from './button.variants';

export interface ButtonProps extends Omit<PressableProps, 'children' | 'style'>, ButtonVariants {
  children?: ReactNode;
  loading?: boolean;
  className?: string;
  /** Classes of the label, when the children are text. */
  textClassName?: string;
}

/**
 * Every pressable action. To navigate, wrap it: <Link href="/catalog" asChild><Button>…</Button></Link>
 * (it is then announced as a link). Text children are styled by the variants (a label with a Badge after it too); any
 * other child is drawn as is.
 */
export function Button({ variant, appearance, size, shape, loading = false, disabled, className, textClassName, children, ...props }: ButtonProps) {
  const off = Boolean(disabled) || loading;
  const spinner = useThemeColor('base-content');
  return (
    <Pressable
      role="button"
      aria-disabled={off}
      aria-busy={loading}
      disabled={off}
      className={cn(buttonVariants({ variant, appearance, size, shape }), off && 'opacity-50', className)}
      {...props}
    >
      {loading ? <ActivityIndicator size="small" color={spinner} /> : null}
      {Children.map(children, (child) =>
        typeof child === 'string' || typeof child === 'number' ? (
          <Text className={cn(buttonTextVariants({ variant, appearance, size }), textClassName)}>{child}</Text>
        ) : (
          child
        ),
      )}
    </Pressable>
  );
}
