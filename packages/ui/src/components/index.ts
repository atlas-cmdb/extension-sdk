/**
 * Svelte 5 components for Atlas extension UIs, shipped as source (`svelte` export condition).
 *
 * import { Button, Icon, Modal, toasts } from '@atlas-cmdb/ui/components';
 * import Button from '@atlas-cmdb/ui/components/Button.svelte';
 *
 * They work in light DOM (`shadow: 'none'`) and in a shadow root, in light and dark mode: colours
 * come from the `--atlas-*` tokens, falling back to Atlas' own theme variables.
 */

// actions
export { default as Button } from './Button.svelte';
export type { ButtonProps, ButtonSize, ButtonVariant } from './Button.svelte';
export { default as FloatingActionButton } from './FloatingActionButton.svelte';
export type { FloatingActionButtonProps } from './FloatingActionButton.svelte';

// display
export { default as Icon } from './Icon.svelte';
export type { IconName, IconProps, Icons } from './Icon.svelte';
export { default as Card } from './Card.svelte';
export type { CardProps, CardSize, CardVariant } from './Card.svelte';
export { default as Markdown } from './Markdown.svelte';
export { default as Progress } from './Progress.svelte';
export type { ProgressProps } from './Progress.svelte';
export { default as ProfileButton } from './ProfileButton.svelte';
export type { Profile, ProfileButtonProps } from './ProfileButton.svelte';
export { default as StatusBadge } from './StatusBadge.svelte';
export type { StatusBadgeProps, StatusVariant } from './StatusBadge.svelte';
export { default as EmptyState } from './EmptyState.svelte';
export type { EmptyStateProps } from './EmptyState.svelte';
export { default as DataGrid } from './DataGrid.svelte';
export type { DataGridColumn, DataGridLabels, DataGridProps, GridSort, GridValue, SortDirection } from './DataGrid.svelte';
export { default as Table } from './Table.svelte';
export type { TableColumn, TableProps, TableRow } from './Table.svelte';
export { default as Item } from './Item.svelte';
export type { ItemProps, ItemType } from './Item.svelte';

// layout
export { default as Flexbox } from './Flexbox.svelte';
export type { FlexboxProps } from './Flexbox.svelte';
export { default as Section } from './Section.svelte';
export type { SectionProps } from './Section.svelte';
export { default as Page } from './Page.svelte';
export type { PageProps } from './Page.svelte';
export { default as Row } from './Row.svelte';
export type { RowProps } from './Row.svelte';
export { default as Col } from './Col.svelte';
export type { ColProps, ColSpan } from './Col.svelte';
export { default as Tabs } from './Tabs.svelte';
export type { NavTabOption, StateTabOption, TabOption, TabsProps } from './Tabs.svelte';

// forms
export { default as Input } from './Input.svelte';
export type { InputProps, StandardInputType, SupportedInputType } from './Input.svelte';
export { default as FieldShell } from './FieldShell.svelte';
export type { FieldShellProps } from './FieldShell.svelte';
export { default as CheckboxInput } from './CheckboxInput.svelte';
export type { CheckboxInputProps } from './CheckboxInput.svelte';
export { default as SelectInput } from './SelectInput.svelte';
export type { SelectInputProps, SelectOption } from './SelectInput.svelte';
export { default as TextareaInput } from './TextareaInput.svelte';
export type { TextareaInputProps } from './TextareaInput.svelte';
export { default as FileInput } from './FileInput.svelte';
export type { FileInputProps } from './FileInput.svelte';
export { default as SearchBox } from './SearchBox.svelte';
export type { SearchBoxProps } from './SearchBox.svelte';

// overlays
export { default as Modal } from './Modal.svelte';
export type { ModalProps, ModalState } from './Modal.svelte';
export { default as Dropdown } from './Dropdown.svelte';
export type { DropdownProps } from './Dropdown.svelte';
export { default as Tooltip } from './Tooltip.svelte';
export type { TooltipPosition, TooltipProps } from './Tooltip.svelte';
export { default as PopupMenu } from './PopupMenu.svelte';
export type { PopupMenuItem } from './PopupMenu.svelte';
export { default as FloatingPanel, floatingPanelObstacle } from './FloatingPanel.svelte';
export type { FloatingPanelCorner } from './FloatingPanel.svelte';
export { default as Popout } from './Popout.svelte';
export type { PopoutScope } from './popout.js';

// feedback
export { default as Toaster } from './Toaster.svelte';
export { toasts, createToaster } from './toast.js';
export type { Toast, ToastAction, ToastHandle, ToastInput, ToastOptions, ToastVariant } from './toast.js';

// helpers
export { theme, currentTheme, resolveTheme } from './theme.js';
export type { ThemeMode } from './theme.js';
export { renderMarkdown, markdownToPlainText } from './markdown.js';
export { placeFloating, placeAtPoint, placeOver } from './position.js';
export type { Placement, Rect } from './position.js';
