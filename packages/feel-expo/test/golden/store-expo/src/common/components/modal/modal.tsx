import type { ReactNode } from 'react';
import { Modal as NativeModal, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { ThemeScope } from '../../../theme/theme-provider';
import { modalOverlayVariants, modalVariants, type ModalVariants } from './modal.variants';

export interface ModalProps extends ModalVariants {
  open: boolean;
  onClose: () => void;
  title?: ReactNode;
  children?: ReactNode;
  /** Buttons at its end (confirm, cancel…). */
  actions?: ReactNode;
}

/**
 * A dialog over the screen: centered, a bottom sheet (position bottom) or a side panel (end). The back button
 * (Android) and a tap outside close it. A whole screen shown as a modal is a route instead
 * (presentation: modal | formSheet in its Stack.Screen).
 *
 * On the web, React Native Web already makes the topmost open modal a dialog (named by the aria-label given to it):
 * the panel is the dialog only on a phone, so there is never more than one.
 */
export function Modal({ open, onClose, title, children, actions, position }: ModalProps) {
  const name = typeof title === 'string' ? title : undefined;
  return (
    <NativeModal visible={open} transparent animationType={position === 'center' ? 'fade' : 'slide'} onRequestClose={onClose} aria-label={name}>
      <ThemeScope>
        <View className={modalOverlayVariants({ position })}>
          <Pressable accessible={false} aria-hidden className="absolute inset-0" onPress={onClose} />
          <View role={Platform.OS === 'web' ? undefined : 'dialog'} aria-modal aria-label={name} className={modalVariants({ position })}>
            {title ? (
              <Text role="heading" className="text-lg font-semibold text-base-content">
                {title}
              </Text>
            ) : null}
            <ScrollView className="grow-0" contentContainerClassName="gap-3">
              {typeof children === 'string' ? <Text className="text-base text-base-content">{children}</Text> : children}
            </ScrollView>
            {actions ? <View className="flex-row flex-wrap justify-end gap-2">{actions}</View> : null}
          </View>
        </View>
      </ThemeScope>
    </NativeModal>
  );
}
